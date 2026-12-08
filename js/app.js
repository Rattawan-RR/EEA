/* =====================================================================
   Bubble Rescue — js/app.js
   หน้าที่ : ตัวควบคุมหลักของหน้าเว็บ SPA (สลับหน้า, หน้าแรก, เล่นเกม, ตารางอันดับ, CRUD ผู้เล่น)
   เชื่อมโยง :
     - ถูกโหลดเป็นไฟล์สุดท้ายใน index.html และเริ่มทำงานที่ boot() เมื่อ DOM พร้อม
     - เรียก createBackend(), Sound, Petals, store, $, $$ จาก js/core.js
     - เรียก LEVEL_DEFS, LEVEL_ORDER จาก js/levels.js
     - สร้าง BubbleGame จาก js/game_bubble.js (ซึ่งสืบทอด GameBase ใน js/engine.js)
   ===================================================================== */
'use strict';

// ปุ่มคีย์บอร์ดที่แสดงใต้จอเกม
const KEYS_HTML = '<kbd>←</kbd> <kbd>→</kbd> เดิน · <kbd>Space</kbd> / <kbd>↑</kbd> กระโดด · <kbd>P</kbd> พัก';

// ไอคอน SVG ลำโพงสำหรับปุ่ม #muteBtn ใน index.html
const SOUND_ICON_ON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.5 8.5a5 5 0 0 1 0 7" />
    <path d="M19 5a10 10 0 0 1 0 14" />
  </svg>`;

const SOUND_ICON_OFF = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="23" y1="9" x2="17" y2="15" />
    <line x1="17" y1="9" x2="23" y2="15" />
  </svg>`;

// ตัวแปรสถานะกลางของทั้งเว็บ (App.db เก็บ SupabaseBackend หรือ LocalBackend จาก core.js)
const App = {
  db: null,
  player: null,
  levels: [],
  view: 'home',
  game: null,
  slug: null,
  previews: [],
  lastOver: null,
  blocked: null
};

const lvLabel = level => `ด่าน ${level.level_no} · ${level.name_th}`;
const medal = rank => rank <= 3
  ? `<span class="rank-badge rank-${rank}">${rank}</span>`
  : `<span class="rank-badge">${rank}</span>`;

// โหลดรายชื่อด่านจากฐานข้อมูล (App.db.levels) แล้วกรองเฉพาะด่านที่เปิดเล่นใน LEVEL_ORDER (js/levels.js)
async function ensureLevels() {
  if (!App.levels.length) {
    const allLevels = await App.db.levels();
    App.levels = allLevels.filter(level => LEVEL_ORDER.includes(level.slug));
    if (!App.levels.length && allLevels.length) {
      App.levels = [allLevels[0]];
    }
  }
  return App.levels;
}

// =====================================================================
//  1. หน้าต่างแจ้งเตือน (Modal) และข้อความสถานะ (Toast / Loading / Error)
// =====================================================================
function openModal(html, cls = '') {
  closeModal();
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-bg';
  backdrop.id = 'modal';
  backdrop.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;

  backdrop.addEventListener('mousedown', e => {
    if (e.target === backdrop && !backdrop.dataset.lock) {
      closeModal();
    }
  });

  document.body.appendChild(backdrop);
  const firstInput = backdrop.querySelector('input:not([readonly])');
  if (firstInput) {
    setTimeout(() => firstInput.focus(), 60);
  }
  return backdrop.firstElementChild;
}

function closeModal() {
  const modal = $('#modal');
  if (modal) modal.remove();
}

function toast(message, type = 'ok') {
  const item = document.createElement('div');
  item.className = 'toast ' + type;
  item.innerHTML = `<span class="i">${type === 'err' ? '✕' : '✓'}</span><div>${message}</div>`;
  $('#toasts').appendChild(item);

  setTimeout(() => {
    item.style.transition = '0.4s';
    item.style.opacity = 0;
  }, 4200);
  setTimeout(() => item.remove(), 4700);
}

const loadingHtml = (text = 'กำลังโหลดข้อมูลจากฐานข้อมูล…') =>
  `<div class="card" style="text-align:center;padding:40px"><span class="spinner"></span> &nbsp;${text}</div>`;

const inlineLoading = () =>
  `<div style="text-align:center;padding:24px"><span class="spinner"></span></div>`;

function errorHtml(err, retryFn) {
  const isSupabasePaused = App.db && App.db.mode === 'supabase' && /เชื่อมต่อ|Failed|fetch/i.test(err.message);
  const hint = isSupabasePaused
    ? '<br>โปรเจกต์ Supabase แบบฟรีจะพักอัตโนมัติถ้าไม่มีการใช้งาน 7 วัน ให้เข้า Supabase Dashboard แล้วกด <b>Restore project</b>'
    : '';
  return `
    <div class="card">
      <div class="notice warn"><div><b>โหลดข้อมูลไม่สำเร็จ:</b> ${esc(err.message)}${hint}</div></div>
      <button type="button" class="btn sm blue" style="margin-top:12px" onclick="${retryFn}">ลองใหม่</button>
    </div>`;
}

// =====================================================================
//  2. ตัวเปลี่ยนหน้า (Router) และแถบสถานะด้านบน
//     เชื่อมต่อปุ่มเมนูบน index.html -> สลับ <section class="view"> และเรียกฟังก์ชันโหลดข้อมูลแต่ละหน้า
// =====================================================================
function go(view, pushHistory = true) {
  if (view.startsWith('play-')) {          // เช่น "play-meadow" -> เปิดหน้าเล่นเกม openGame('meadow')
    return openGame(view.slice(5), pushHistory);
  }
  if (!['home', 'ranking', 'players'].includes(view)) {
    view = 'home';
  }

  stopGame();
  if (view !== 'home') {
    stopPreviews();
  }

  App.view = view;
  $$('.view').forEach(section => section.classList.toggle('on', section.id === 'view-' + view));
  $$('nav.tabs button').forEach(btn => btn.classList.toggle('on', btn.dataset.view === view));

  if (pushHistory && location.hash !== '#' + view) {
    history.replaceState(null, '', '#' + view); // อัปเดต URL Hash (#home, #ranking, #players)
  }
  scrollTo({ top: 0 });

  // จับคู่ชื่อหน้ากับฟังก์ชันสร้างเนื้อหาของหน้านั้นๆ
  const handlers = {
    home: loadHome,
    ranking: loadRanking,
    players: loadPlayers
  };
  handlers[view]();
}

function stopPreviews() {
  App.previews.forEach(preview => preview.destroy());
  App.previews = [];
}

function stopGame() {
  if (App.game) {
    App.game.destroy();
    App.game = null;
  }
  document.body.classList.remove('playing');
}

function renderTop() {
  const chip = $('#connChip');
  const db = App.db;

  if (App.blocked) {
    chip.className = 'chip err';
    chip.innerHTML = '<span class="dot"></span><span class="lbl">ใช้ Secret key ไม่ได้</span>';
  } else if (db.mode === 'supabase') {
    chip.className = 'chip ok';
    chip.innerHTML = '<span class="dot"></span><span class="lbl">ออนไลน์ · Supabase</span>';
    chip.title = db.host;
  } else {
    chip.className = 'chip demo';
    chip.innerHTML = '<span class="dot"></span><span class="lbl">โหมดเดโม (ในเครื่อง)</span>';
  }

  const player = App.player;
  $('#userBtn').innerHTML = player
    ? `<span class="nm">ผู้เล่น: ${esc(player.display_name)}</span>`
    : '<span class="nm">เลือกผู้เล่น</span>';

  $('#muteBtn').innerHTML = Sound.muted ? SOUND_ICON_OFF : SOUND_ICON_ON;
}

const playerStorageKey = () =>
  'eea_current_player_' + (App.db.mode === 'local' ? 'local' : App.db.host);

function setPlayer(player) {
  App.player = player
    ? {
        player_id: player.player_id,
        username: player.username,
        display_name: player.display_name
      }
    : null;

  if (App.player) {
    store.set(playerStorageKey(), App.player);
  } else {
    store.del(playerStorageKey());
  }
  renderTop();
}

// หน้าต่างเลือกผู้เล่น (อ่านจาก v_player_stats)
async function openPicker(afterPick = null) {
  const modal = openModal(`
    <div class="row" style="justify-content:space-between">
      <h3>เลือกผู้เล่น</h3>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="ปิด">✕</button>
    </div>
    <p class="small muted" style="margin:0 0 8px">ผลการเล่นจะบันทึกลงตาราง scores ในชื่อผู้เล่นที่เลือก</p>
    <div id="pickList">${inlineLoading()}</div>
    <button type="button" class="btn green sm" style="margin-top:12px" id="pickNew">เพิ่มผู้เล่นใหม่</button>
  `);

  $('#pickNew', modal).onclick = () => openCreate(afterPick);

  try {
    const rows = await App.db.playerStats();
    $('#pickList', modal).innerHTML = `
      <ul class="feed" style="max-height:340px;overflow:auto">
        ${rows.map(row => `
          <li class="pick" data-id="${row.player_id}" style="cursor:pointer">
            <div>
              <div class="who">${esc(row.display_name)}</div>
              <div class="what">@${esc(row.username)} · เล่น ${row.games_played} รอบ</div>
            </div>
            <div class="pts">${App.player && App.player.player_id === row.player_id ? '✓' : ''}</div>
          </li>
        `).join('')}
      </ul>`;

    $$('.pick', modal).forEach(li => {
      li.onclick = () => {
        const chosen = rows.find(row => row.player_id === +li.dataset.id);
        setPlayer(chosen);
        closeModal();
        toast(`เลือกผู้เล่น ${esc(App.player.display_name)} แล้ว`, 'ok');
        if (afterPick) afterPick();
        else if (App.view !== 'play') go(App.view, false);
      };
    });
  } catch (err) {
    $('#pickList', modal).innerHTML = `<div class="notice warn">${esc(err.message)}</div>`;
  }
}

// =====================================================================
//  3. หน้าแรก : เลือกด่านผจญภัย
// =====================================================================
function renderLevelCard(level, topPlayers) {
  const def = LEVEL_DEFS[level.slug] || {};
  const stars = '★'.repeat(level.difficulty) + '☆'.repeat(5 - level.difficulty);
  const timeSec = def.time || level.time_limit_sec;

  const topListHtml = topPlayers.length
    ? topPlayers.map(row => `
        <li>
          ${medal(row.rank)}
          <span>${esc(row.display_name)}</span>
          <b>${fmt(row.best_score)}</b>
        </li>`).join('')
    : '<li class="muted">ยังไม่มีคนเล่น</li>';

  return `
    <article class="card game-card" style="box-shadow:0 8px 24px rgba(0,0,0,0.08)">
      <div class="thumb" style="height:220px;cursor:pointer" onclick="go('play-${level.slug}')">
        <canvas data-prev="${level.slug}"></canvas>
        <span class="badge ribbon" style="color:${def.color || '#ff8fb8'};font-size:16px">
          ด่าน ${level.level_no} · ${esc(level.name_th)}
        </span>
      </div>
      <div class="body" style="padding:22px">
        <div class="row" style="justify-content:space-between;align-items:center">
          <div class="ttl" style="font-size:22px">${esc(level.name_th)}</div>
          <div class="stars" style="font-size:18px" title="ความยาก ${level.difficulty}/5">${stars}</div>
        </div>
        <div class="desc" style="font-size:15px;margin:8px 0 14px">${esc(def.description || '')}</div>
        <div class="mini-stats" style="font-size:14px;margin-bottom:16px">
          <span>เวลาจำกัด ${timeSec} วินาที</span>
          <span>${level.total_coins} เหรียญ</span>
        </div>
        <ul class="top3" style="margin-bottom:18px">${topListHtml}</ul>
        <button type="button" class="btn green" style="font-size:18px;padding:12px 24px;width:100%" onclick="go('play-${level.slug}')">
          เริ่มเล่นเกม (${esc(level.name_th)})
        </button>
      </div>
    </article>`;
}

async function loadHome() {
  const container = $('#view-home');
  if (!container.dataset.ready) {
    container.innerHTML = loadingHtml();
  }

  try {
    await ensureLevels();
    const levels = App.levels.length ? App.levels : [
      { slug: 'meadow', level_no: 1, name_th: 'ทุ่งซากุระ', difficulty: 1, time_limit_sec: 180, total_coins: 58 },
      { slug: 'sunset', level_no: 2, name_th: 'เนินเขายามเย็น', difficulty: 2, time_limit_sec: 150, total_coins: 47 }
    ];

    const [counts, topLists] = await Promise.all([
      App.db.counts(),
      Promise.all(levels.map(level => App.db.leaderboard(level.slug, 3)))
    ]);

    if (App.view !== 'home') return;
    stopPreviews();
    container.dataset.ready = 1;

    const player = App.player;
    const playerControlHtml = player
      ? `<span class="badge" style="font-size:15px">ผู้เล่น: ${esc(player.display_name)}</span>
         <button type="button" class="btn ghost sm" onclick="openPicker()">เปลี่ยนผู้เล่น</button>`
      : `<button type="button" class="btn green" onclick="openPicker()">เลือกหรือเพิ่มผู้เล่น</button>
         <span class="small muted">ยังไม่เลือกผู้เล่น (เล่นได้ แต่ไม่บันทึกผล)</span>`;

    const levelCardsHtml = levels.map((lvl, idx) => renderLevelCard(lvl, topLists[idx] || [])).join('');

    container.innerHTML = `
      <section class="hero">
        <div class="card hero-main">
          <h1 class="title-eea">กลุ่ม EEA</h1>
          <div class="subtitle-eea">BUBBLE RESCUE · RETRO PLATFORMER</div>
          <p class="lead">พานักผจญภัยวิ่ง กระโดด เก็บเหรียญ หลบมอนสเตอร์ เพื่อไปช่วยเพื่อนในฟองสบู่ ทุกรอบที่เล่นจะถูกบันทึกลงฐานข้อมูลและจัดอันดับผู้เล่น</p>
          <div class="row">${playerControlHtml}</div>
        </div>
        <div class="stat-tiles" style="grid-template-columns:1fr">
          <div class="tile t1"><div class="k">ด่าน (ตาราง levels)</div><div class="v">${levels.length} ด่าน</div></div>
          <div class="tile t2"><div class="k">ผู้เล่น (ตาราง players)</div><div class="v">${fmt(counts.players)}</div></div>
          <div class="tile t3"><div class="k">ผลการเล่น (ตาราง scores)</div><div class="v">${fmt(counts.scores)}</div></div>
        </div>
      </section>
      <h2 class="sec" id="levels">ด่านผจญภัย</h2>
      <div class="grid g2">${levelCardsHtml}</div>`;

    // วาดภาพตัวอย่างด่านแบบนิ่ง (demo: true -> เรียก GameBase.renderStatic() ใน engine.js)
    $$('canvas[data-prev]', container).forEach(canvas => {
      App.previews.push(new BubbleGame(canvas, { demo: true, level: canvas.dataset.prev }));
    });
  } catch (err) {
    container.innerHTML = errorHtml(err, "go('home')");
  }
}

// =====================================================================
//  4. หน้าเล่นเกม : สร้าง BubbleGame, ผูกปุ่มควบคุม, บันทึกคะแนนลง scores และอัปเดตอันดับข้างจอ
// =====================================================================
async function openGame(slug, pushHistory = true) {
  if (!LEVEL_DEFS[slug]) return go('home');

  stopPreviews();
  stopGame();
  closeModal();

  App.view = 'play';
  App.slug = slug;
  $$('.view').forEach(section => section.classList.toggle('on', section.id === 'view-play'));
  $$('nav.tabs button').forEach(btn => btn.classList.remove('on'));

  if (pushHistory) {
    history.replaceState(null, '', '#play-' + slug);
  }
  scrollTo({ top: 0 });

  try {
    await ensureLevels();
  } catch { }

  const def = LEVEL_DEFS[slug];
  const level = App.levels.find(l => l.slug === slug) || {
    level_no: def.no,
    name_th: def.name_th,
    time_limit_sec: def.time
  };
  const player = App.player;

  $('#view-play').innerHTML = `
    <div class="play-head">
      <button type="button" class="btn ghost sm" onclick="go('home')">← กลับ</button>
      <h2>${esc(lvLabel(level))}</h2>
      <span class="spacer"></span>
      ${player
        ? `<span class="badge">${esc(player.display_name)}</span>`
        : `<button type="button" class="btn sm green" onclick="openPicker()">เลือกผู้เล่นเพื่อบันทึกผล</button>`}
    </div>
    <div class="grid g-side">
      <div class="card stage-wrap">
        <div class="stage-box">
          <div class="stage" id="stage"><canvas id="gameCanvas"></canvas></div>
          <div class="touch-ctl">
            <div class="grp">
              <button type="button" class="tbtn" data-a="left">◀</button>
              <button type="button" class="tbtn" data-a="right">▶</button>
            </div>
            <div class="grp">
              <button type="button" class="tbtn" data-a="jump">⤒</button>
            </div>
          </div>
        </div>
        <div class="notice info rotate-hint"><div>หมุนจอเป็นแนวนอน หรือกดเต็มจอ เพื่อเล่นได้ถนัดขึ้น</div></div>
        <div class="play-tools">
          <span class="keys">${KEYS_HTML}</span>
          <span class="spacer"></span>
          <button type="button" class="btn ghost sm" id="pauseBtn">พัก</button>
          <button type="button" class="btn ghost sm" id="fsBtn">เต็มจอ</button>
        </div>
      </div>
      <aside class="card" style="align-self:start">
        <h3>อันดับด่านนี้</h3>
        <div id="sideBoard">${inlineLoading()}</div>
      </aside>
    </div>`;

  // สร้างตัวเกมจริง (demo: false) และส่ง callback showGameOver() ไว้รับผลเมื่อจบด่าน
  App.game = new BubbleGame($('#gameCanvas'), {
    level: slug,
    onOver: result => showGameOver(slug, result)
  });
  document.body.classList.add('playing'); // ซ่อนกลีบซากุระพื้นหลังผ่าน CSS (css/style.css)

  setupPlayControls(); // ผูกปุ่มสัมผัสและปุ่มพัก/เต็มจอ
  refreshSide(slug);   // โหลดอันดับ Top 10 ของด่านนี้จาก v_leaderboard มาแสดงข้างจอ
}

function setupPlayControls() {
  $('#gameCanvas').addEventListener('pointerdown', e => {
    e.preventDefault();
    if (App.game) App.game.press('start');
  });

  $$('.tbtn', $('#view-play')).forEach(btn => {
    const action = btn.dataset.a;
    const onDown = e => {
      e.preventDefault();
      btn.setPointerCapture?.(e.pointerId);
      btn.classList.add('on');
      if (App.game) App.game.press(action);
    };
    const onUp = () => {
      btn.classList.remove('on');
      if (App.game) App.game.release(action);
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
    btn.addEventListener('lostpointercapture', onUp);
  });

  $('#pauseBtn').onclick = () => {
    const game = App.game;
    if (!game) return;
    if (game.state === 'playing') game.pause();
    else if (game.state === 'paused') game.press('start');
  };

  $('#fsBtn').onclick = () => {
    const stageBox = $('.stage-box');
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        (stageBox.requestFullscreen || stageBox.webkitRequestFullscreen).call(stageBox);
      }
    } catch {
      toast('เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ', 'err');
    }
  };
}

async function refreshSide(slug) {
  try {
    const rows = await App.db.leaderboard(slug, 10);
    const me = App.player;
    if (App.slug !== slug || !$('#sideBoard')) return;

    const myRow = me && rows.find(row => row.player_id === me.player_id);
    if (App.game && myRow) {
      App.game.best = myRow.best_score;
    }

    const bodyHtml = rows.length
      ? rows.map(row => `
          <tr class="${me && row.player_id === me.player_id ? 'me' : ''}">
            <td class="rank">${medal(row.rank)}</td>
            <td>${esc(row.display_name)}${row.cleared ? ' (ผ่าน)' : ''}</td>
            <td style="text-align:right"><b>${fmt(row.best_score)}</b></td>
          </tr>`).join('')
      : '<tr><td class="muted">ยังไม่มีคะแนน</td></tr>';

    $('#sideBoard').innerHTML = `<table class="tbl"><tbody>${bodyHtml}</tbody></table>`;
  } catch (err) {
    if ($('#sideBoard')) {
      $('#sideBoard').innerHTML = `<div class="notice warn">${esc(err.message)}</div>`;
    }
  }
}

function showGameOver(slug, result) {
  App.lastOver = { slug, r: result, saved: false };
  const def = LEVEL_DEFS[slug];
  const levelIndex = LEVEL_ORDER.indexOf(slug);
  const nextSlug = LEVEL_ORDER[levelIndex + 1];
  const statTile = (label, value) => `<div class="ostat"><div class="v">${value}</div><div class="t">${label}</div></div>`;

  const modal = openModal(`
    <div style="text-align:center">
      <div style="font-size:15px;font-weight:700;color:var(--muted)">ด่าน ${def.no} · ${esc(def.name_th)}</div>
      <h3 style="font-size:28px;margin:4px 0">${result.cleared ? 'ช่วยลูกเจี๊ยบสำเร็จ!' : 'จบเกม!'}</h3>
      <div class="over-score">${fmt(result.score)}</div>
      <div class="muted small">คะแนน</div>
    </div>
    <div class="ostats">
      ${statTile('เหรียญ', result.coins)}
      ${statTile('เพชร', result.gems)}
      ${statTile('สไลม์', result.enemies)}
      ${statTile('หัวใจเหลือ', result.hearts)}
      ${statTile('เวลา (วิ)', result.time)}
    </div>
    <div class="save-box" id="saveBox"></div>
    <div class="row" style="justify-content:center;margin-top:6px">
      <button type="button" class="btn" id="againBtn">เล่นอีกครั้ง</button>
      ${result.cleared && nextSlug ? `<button type="button" class="btn green" onclick="go('play-${nextSlug}')">ด่านถัดไป →</button>` : ''}
      <button type="button" class="btn ghost" onclick="go('ranking')">อันดับ</button>
    </div>`, 'wide');

  modal.parentElement.dataset.lock = 1;
  $('#againBtn').onclick = () => {
    closeModal();
    if (App.game) App.game.restart();
  };

  if (App.player) saveScore();
  else renderGuestSave();
}

function renderGuestSave() {
  const box = $('#saveBox');
  if (!box) return;
  box.innerHTML = `
    ยังไม่ได้เลือกผู้เล่น ผลรอบนี้จึงยังไม่ถูกบันทึก
    <div style="margin-top:10px">
      <button type="button" class="btn sm green" id="gPick">เลือกผู้เล่นแล้วบันทึก</button>
    </div>`;

  $('#gPick').onclick = () => openPicker(() => {
    const last = App.lastOver;
    showGameOver(last.slug, last.r);
  });
}

// บันทึกคะแนนจบรอบลงตาราง scores (POST /rest/v1/scores ผ่าน App.db.addScore ใน core.js)
async function saveScore() {
  const last = App.lastOver;
  if (!last || last.saved) return;

  const level = App.levels.find(l => l.slug === last.slug);
  $('#saveBox').innerHTML = '<span class="spinner"></span> กำลังบันทึกลงตาราง scores…';

  try {
    const savedRow = await App.db.addScore({
      player_id: App.player.player_id,
      level_id: level.level_id,
      score: last.r.score,
      coins: last.r.coins,
      hearts_left: last.r.hearts,
      time_used_sec: Math.max(0.1, Math.round(last.r.time * 10) / 10),
      is_cleared: !!last.r.cleared
    });

    last.saved = true;
    const leaderboard = await App.db.leaderboard(last.slug, 500); // เช็กอันดับล่าสุดหลังบันทึก
    const myRank = leaderboard.find(x => x.player_id === App.player.player_id);
    if (!$('#saveBox')) return;

    Sound.play('save');
    const rankText = myRank
      ? `<span>อันดับ <b>#${myRank.rank}</b> จาก ${leaderboard.length} คน · สถิติสูงสุดของคุณ ${fmt(myRank.best_score)}</span>`
      : '';

    $('#saveBox').innerHTML = `
      <div class="row">
        <b>บันทึกแล้ว</b>
        <span class="mono muted">score_id #${savedRow.score_id}</span>
        <span class="spacer"></span>
        ${rankText}
      </div>`;

    refreshSide(last.slug); // รีเฟรชตารางอันดับข้างจอให้เห็นคะแนนใหม่ทันที
  } catch (err) {
    if ($('#saveBox')) {
      $('#saveBox').innerHTML = `
        <div class="notice warn">บันทึกไม่สำเร็จ: ${esc(err.message)}</div>
        <button type="button" class="btn sm blue" style="margin-top:8px" onclick="App.lastOver.saved=false;saveScore()">ลองอีกครั้ง</button>`;
    }
  }
}

// =====================================================================
//  5. หน้าอันดับ : แสดงสถิติผู้เล่นทั้งหมดจาก View v_player_stats (ผ่าน App.db.playerStats ใน core.js)
// =====================================================================
async function loadRanking() {
  const container = $('#view-ranking');
  container.innerHTML = `
    <h2 class="sec" style="margin-top:6px">ตารางอันดับ</h2>
    <div class="card" id="rankBody" style="margin-top:14px">${inlineLoading()}</div>`;
  renderRank();
}

async function renderRank() {
  const box = $('#rankBody');
  const me = App.player;
  box.innerHTML = inlineLoading();

  try {
    const rows = (await App.db.playerStats()).filter(row => row.games_played > 0);
    const bodyHtml = rows.length
      ? rows.map((row, idx) => `
          <tr class="${me && row.player_id === me.player_id ? 'me' : ''}">
            <td class="rank">${medal(idx + 1)}</td>
            <td><b>${esc(row.display_name)}</b> <span class="muted small">@${esc(row.username)}</span></td>
            <td style="text-align:right"><b>${fmt(row.total_score)}</b></td>
            <td style="text-align:right">${fmt(row.best_score)}</td>
            <td style="text-align:right">${row.levels_cleared > 0 ? 'ผ่านแล้ว' : 'ยังไม่ผ่าน'}</td>
            <td style="text-align:right">${row.games_played} รอบ</td>
          </tr>`).join('')
      : '<tr><td colspan="6" class="muted">ยังไม่มีคะแนน</td></tr>';

    box.innerHTML = `
      <p class="small muted" style="margin:0 0 8px">ข้อมูลจาก View <b>v_player_stats</b> (LEFT JOIN players กับ scores แล้ว GROUP BY)</p>
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th>อันดับ</th>
              <th>ผู้เล่น</th>
              <th style="text-align:right">คะแนนรวม</th>
              <th style="text-align:right">สูงสุด</th>
              <th style="text-align:right">สถานะ</th>
              <th style="text-align:right">เล่น</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>`;
  } catch (err) {
    box.innerHTML = `<div class="notice warn">${esc(err.message)}</div>`;
  }
}

// =====================================================================
//  6. หน้าจัดการผู้เล่น : CRUD กับตาราง players
// =====================================================================
const createFormHtml = () => `
  <form class="createForm" autocomplete="off">
    <div class="field">
      <label>ชื่อผู้ใช้ (username)</label>
      <input name="u" maxlength="20" placeholder="เช่น happy_fox" autocapitalize="none" spellcheck="false" required>
      <span class="hint">a-z, 0-9 หรือ _ ยาว 3-20 ตัว และห้ามซ้ำ</span>
    </div>
    <div class="field">
      <label>ชื่อที่แสดงในเกม</label>
      <input name="n" maxlength="40" placeholder="เช่น จิ้งจอกใจดี" required>
    </div>
    <div class="err-box"></div>
    <button class="btn green" style="width:100%" type="submit">บันทึกผู้เล่นใหม่</button>
  </form>`;

async function loadPlayers() {
  const container = $('#view-players');
  container.innerHTML = `
    <h2 class="sec" style="margin-top:6px">จัดการผู้เล่น <small>เพิ่ม · ค้นหา · แก้ไข · ลบ (CRUD ตาราง players)</small></h2>
    <div class="grid g-players">
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <h3 style="margin:0">รายชื่อผู้เล่น <span class="small muted">(Read)</span></h3>
          <input id="pSearch" placeholder="ค้นหาชื่อ…" style="max-width:220px">
        </div>
        <div id="pList" class="scroll-x" style="margin-top:10px">${inlineLoading()}</div>
      </div>
      <div class="card" style="align-self:start">
        <h3>เพิ่มผู้เล่น <span class="small muted">(Create)</span></h3>
        ${createFormHtml()}
      </div>
    </div>`;

  bindCreateForm(container, created => renderPlayerList(created.player_id));
  $('#pSearch').oninput = () => renderPlayerList(null, false);
  renderPlayerList();
}

let cachedPlayers = [];

async function renderPlayerList(highlightId = null, reload = true) {
  const box = $('#pList');
  if (!box) return;

  try {
    if (reload || !cachedPlayers.length) {
      cachedPlayers = await App.db.playerStats();
    }

    const query = ($('#pSearch')?.value || '').trim().toLowerCase();
    const filtered = cachedPlayers.filter(
      row => !query || row.username.includes(query) || row.display_name.toLowerCase().includes(query)
    );

    const rowsHtml = filtered.length
      ? filtered.map(row => {
          const isCurrent = App.player && App.player.player_id === row.player_id;
          return `
            <tr class="${highlightId === row.player_id ? 'me' : ''}" data-id="${row.player_id}">
              <td>
                <b>${esc(row.display_name)}</b>
                <span class="muted small">@${esc(row.username)}</span>
                ${isCurrent ? ' <span class="badge">กำลังเล่น</span>' : ''}
              </td>
              <td style="text-align:right">${row.games_played}</td>
              <td style="text-align:right">${fmt(row.total_score)}</td>
              <td class="small muted hide-sm">${timeAgo(row.created_at)}</td>
              <td style="text-align:right;white-space:nowrap">
                <button type="button" class="btn ghost sm" data-act="use" title="เลือกใช้เล่น">เลือก</button>
                <button type="button" class="btn ghost sm" data-act="hist" title="ประวัติการเล่น">ประวัติ</button>
                <button type="button" class="btn blue sm" data-act="edit" title="แก้ไข">แก้ไข</button>
                <button type="button" class="btn red sm" data-act="del" title="ลบ">ลบ</button>
              </td>
            </tr>`;
        }).join('')
      : '<tr><td colspan="5" class="muted">ไม่พบผู้เล่น</td></tr>';

    box.innerHTML = `
      <table class="tbl">
        <thead>
          <tr>
            <th>ผู้เล่น</th>
            <th style="text-align:right">เล่น</th>
            <th style="text-align:right">คะแนนรวม</th>
            <th class="hide-sm">เพิ่มเมื่อ</th>
            <th style="text-align:right">จัดการ</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <p class="small muted" style="margin:8px 0 0">ทั้งหมด ${cachedPlayers.length} คน · ข้อมูลจาก View v_player_stats</p>`;

    $$('button[data-act]', box).forEach(btn => {
      btn.onclick = () => {
        const player = cachedPlayers.find(x => x.player_id === +btn.closest('tr').dataset.id);
        const actions = {
          use: () => {
            setPlayer(player);
            toast(`เลือกผู้เล่น ${esc(player.display_name)} แล้ว`, 'ok');
            renderPlayerList(null, false);
          },
          hist: () => openHistory(player),
          edit: () => openEdit(player),
          del: () => openDelete(player)
        };
        actions[btn.dataset.act]();
      };
    });
  } catch (err) {
    box.innerHTML = `<div class="notice warn">${esc(err.message)}</div>`;
  }
}

function bindCreateForm(root, onCreated) {
  const form = $('.createForm', root);
  form.onsubmit = async e => {
    e.preventDefault();
    const submitBtn = form.querySelector('[type=submit]');
    const errBox = $('.err-box', form);
    errBox.classList.remove('on');
    submitBtn.disabled = true;

    try {
      const created = await App.db.createPlayer({
        username: form.u.value.trim().toLowerCase(),
        display_name: form.n.value.trim()
      });
      form.reset();
      toast(`เพิ่มผู้เล่น ${esc(created.display_name)} แล้ว (INSERT players · player_id ${created.player_id})`, 'ok');
      if (!App.player) setPlayer(created);
      onCreated(created);
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.add('on');
    }
    submitBtn.disabled = false;
  };
}

function openCreate(afterCreate) {
  const modal = openModal(`
    <div class="row" style="justify-content:space-between">
      <h3>เพิ่มผู้เล่นใหม่</h3>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="ปิด">✕</button>
    </div>
    ${createFormHtml()}`);

  bindCreateForm(modal, created => {
    setPlayer(created);
    closeModal();
    if (afterCreate) afterCreate();
    else if (App.view !== 'play') go(App.view, false);
  });
}

function openEdit(player) {
  const modal = openModal(`
    <div class="row" style="justify-content:space-between">
      <h3>แก้ไขผู้เล่น <span class="small muted">(UPDATE players)</span></h3>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="ปิด">✕</button>
    </div>
    <form id="editForm">
      <div class="field"><label>ชื่อผู้ใช้ (แก้ไขไม่ได้)</label><input value="${esc(player.username)}" readonly></div>
      <div class="field"><label>ชื่อที่แสดง</label><input name="n" maxlength="40" value="${esc(player.display_name)}" required></div>
      <div class="err-box" id="editErr"></div>
      <button class="btn blue" style="width:100%" type="submit">บันทึกการแก้ไข</button>
    </form>`);

  $('#editForm', modal).onsubmit = async e => {
    e.preventDefault();
    const submitBtn = e.target.querySelector('[type=submit]');
    submitBtn.disabled = true;

    try {
      const updated = await App.db.updatePlayer(player.player_id, {
        display_name: e.target.n.value.trim()
      });
      if (App.player && App.player.player_id === updated.player_id) {
        setPlayer(updated);
      }
      closeModal();
      toast('แก้ไขข้อมูลผู้เล่นแล้ว (UPDATE players)', 'ok');
      renderPlayerList(updated.player_id);
    } catch (err) {
      $('#editErr').textContent = err.message;
      $('#editErr').classList.add('on');
      submitBtn.disabled = false;
    }
  };
}

function openDelete(player) {
  const modal = openModal(`
    <h3>ลบผู้เล่น <span class="small muted">(DELETE players)</span></h3>
    <div class="notice warn" style="margin:10px 0">
      <div>ลบ <b>${esc(player.display_name)}</b> (@${esc(player.username)}) และ<b>ผลการเล่น ${player.games_played} รอบ</b>ของผู้เล่นนี้ด้วย (ON DELETE CASCADE) ย้อนกลับไม่ได้</div>
    </div>
    <div class="err-box" id="delErr"></div>
    <div class="row">
      <button type="button" class="btn red" id="delOk">ยืนยันการลบ</button>
      <button type="button" class="btn ghost" onclick="closeModal()">ยกเลิก</button>
    </div>`);

  $('#delOk', modal).onclick = async () => {
    $('#delOk').disabled = true;
    try {
      await App.db.deletePlayer(player.player_id);
      if (App.player && App.player.player_id === player.player_id) {
        setPlayer(null);
      }
      closeModal();
      toast(`ลบ @${esc(player.username)} และผลการเล่น ${player.games_played} รอบแล้ว (DELETE players)`, 'ok');
      renderPlayerList();
    } catch (err) {
      $('#delErr').textContent = err.message;
      $('#delErr').classList.add('on');
      $('#delOk').disabled = false;
    }
  };
}

async function openHistory(player) {
  const modal = openModal(`
    <div class="row" style="justify-content:space-between">
      <h3>ประวัติการเล่นของ ${esc(player.display_name)}</h3>
      <button type="button" class="icon-btn" onclick="closeModal()" aria-label="ปิด">✕</button>
    </div>
    <div id="histBox">${inlineLoading()}</div>`, 'wide');

  try {
    await ensureLevels();
    const rows = await App.db.history(player.player_id, 30);
    const findLevel = id => App.levels.find(l => l.level_id === id);

    const bodyHtml = rows.length
      ? rows.map(score => `
          <tr>
            <td class="mono muted">${score.score_id}</td>
            <td>${esc(findLevel(score.level_id)?.name_th)}</td>
            <td style="text-align:right"><b>${fmt(score.score)}</b></td>
            <td style="text-align:right">${score.coins}</td>
            <td style="text-align:right">${score.hearts_left}</td>
            <td style="text-align:right">${score.time_used_sec}</td>
            <td>${score.is_cleared ? 'ผ่าน' : '—'}</td>
            <td class="small muted">${fmtDate(score.played_at)}</td>
          </tr>`).join('')
      : '<tr><td colspan="8" class="muted">ยังไม่มีประวัติ</td></tr>';

    $('#histBox', modal).innerHTML = `
      <div class="scroll-x">
        <table class="tbl">
          <thead>
            <tr>
              <th>score_id</th>
              <th>ด่าน</th>
              <th style="text-align:right">คะแนน</th>
              <th style="text-align:right">เหรียญ</th>
              <th style="text-align:right">หัวใจ</th>
              <th style="text-align:right">เวลา</th>
              <th>ผล</th>
              <th>เมื่อ</th>
            </tr>
          </thead>
          <tbody>${bodyHtml}</tbody>
        </table>
      </div>
      <p class="small muted" style="margin:8px 0 0">SELECT * FROM scores WHERE player_id = ${player.player_id} ORDER BY played_at DESC</p>`;
  } catch (err) {
    $('#histBox', modal).innerHTML = `<div class="notice warn">${esc(err.message)}</div>`;
  }
}

// =====================================================================
//  7. เริ่มต้นระบบ (จุดเริ่มต้นการทำงานเมื่อเปิด index.html เสร็จ -> boot())
// =====================================================================
const KEYMAP = {
  ' ': 'jump',
  Space: 'jump',
  ArrowUp: 'jump',
  w: 'jump',
  W: 'jump',
  ArrowDown: 'down',
  s: 'down',
  S: 'down',
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  Enter: 'start'
};

// ผูกปุ่มคีย์บอร์ดเข้ากับ App.game.press() / App.game.release() ใน js/engine.js
function bindKeys() {
  addEventListener('keydown', e => {
    if (App.view !== 'play' || !App.game || $('#modal') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
      return;
    }
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (App.game.state === 'playing') App.game.pause();
      else if (App.game.state === 'paused') App.game.press('start');
      return;
    }
    const action = KEYMAP[e.key] || KEYMAP[e.code];
    if (!action) return;
    e.preventDefault();
    if (!e.repeat) App.game.press(action);
  });

  addEventListener('keyup', e => {
    if (!App.game) return;
    const action = KEYMAP[e.key] || KEYMAP[e.code];
    if (action) App.game.release(action);
  });

  // พักเกมอัตโนมัติเมื่อผู้ใช้สลับแท็บหรือคลิกออกนอกหน้าต่าง
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && App.game) App.game.pause();
  });

  addEventListener('blur', () => {
    if (App.game) App.game.pause();
  });
}

// ฟังก์ชันแรกสุดที่รันตอนเปิดเว็บ (DOMContentLoaded)
async function boot() {
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
    document.body.classList.add('touch');
  }

  Petals.init(); // วาดกลีบซากุระภาพนิ่ง (js/core.js)
  bindKeys();    // เปิดรับปุ่มคีย์บอร์ดสำหรับเล่นเกม

  // ผูกปุ่มเมนูบนแถบนำทางด้านบน (index.html)
  $$('nav.tabs button').forEach(btn => {
    btn.onclick = () => {
      Sound.ensure();
      Sound.play('click');
      go(btn.dataset.view);
    };
  });

  $('.brand').onclick = () => go('home');
  $('#userBtn').onclick = () => openPicker();
  $('#muteBtn').onclick = () => {
    Sound.toggle();
    renderTop();
  };

  // เลือกตัวเชื่อมต่อฐานข้อมูลจาก js/core.js (SupabaseBackend หรือ LocalBackend)
  let backend = createBackend();
  if (backend.blocked) {
    App.blocked = backend.blocked;
    backend = new LocalBackend();
  }
  App.db = backend;

  try {
    await backend.init();
  } catch (err) {
    toast('เริ่มระบบไม่สำเร็จ: ' + esc(err.message), 'err');
  }

  // โหลดผู้เล่นที่เคยเลือกค้างไว้ใน localStorage แล้วตรวจซ้ำกับฐานข้อมูล
  App.player = store.get(playerStorageKey(), null);
  renderTop();

  if (App.player) {
    App.db.findPlayer(App.player.username)
      .then(rows => setPlayer(rows[0] || null))
      .catch(() => { });
  }

  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([document.fonts.ready, sleep(1500)]);
    } catch { }
  }

  // เปิดหน้าที่ระบุใน URL Hash (ค่าเริ่มต้นคือ #home) และคอยฟังการกดปุ่ม Back/Forward
  go((location.hash || '#home').slice(1), false);
  addEventListener('hashchange', () => {
    const hashView = location.hash.slice(1);
    if (hashView && hashView !== App.view && hashView !== 'play-' + App.slug) {
      go(hashView, false);
    }
  });
}

// เริ่มเรียก boot() ทันทีที่ HTML โหลดโครงสร้างเสร็จ
document.addEventListener('DOMContentLoaded', boot);
