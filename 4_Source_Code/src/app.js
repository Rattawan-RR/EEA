/* =====================================================================
   Bubble Rescue — app.js : หน้าเล่นเกม · อันดับ · ผู้เล่น (CRUD)
   ===================================================================== */
'use strict';
const KEYS_HTML = '<kbd>←</kbd> <kbd>→</kbd> เดิน · <kbd>Space</kbd> / <kbd>↑</kbd> กระโดด · <kbd>P</kbd> พัก';
const AVATARS = ['🦊', '🐱', '🐼', '🐸', '🐯', '🐰', '🐻', '🐨', '🦄', '🐙', '🐝', '🌸', '⭐', '🧋', '🍡', '🥭'];
const App = { db: null, player: null, levels: [], view: 'home', game: null, slug: null, previews: [], lastOver: null, blocked: null };
const lvIcon = slug => (LEVEL_DEFS[slug] || {}).icon || '🫧';
const lvLabel = l => `ด่าน ${l.level_no} · ${l.name_th}`;
const medal = r => ['🥇', '🥈', '🥉'][r - 1] || r;
async function ensureLevels() {
  if (!App.levels.length) {
    const all = await App.db.levels();
    App.levels = all.filter(l => l.slug === 'meadow');
    if (!App.levels.length && all.length) App.levels = [all[0]];
  }
  return App.levels;
}

// ---------------- หน้าต่าง (modal) และข้อความแจ้ง ----------------
function openModal(html, cls = '') {
  closeModal();
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal';
  bg.innerHTML = `<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('mousedown', e => { if (e.target === bg && !bg.dataset.lock) closeModal(); });
  document.body.appendChild(bg); const f = bg.querySelector('input:not([readonly])'); if (f) setTimeout(() => f.focus(), 60);
  return bg.firstElementChild;
}
function closeModal() { const m = $('#modal'); if (m) m.remove(); }
function toast(msg, type = 'ok', icon = '') {
  const t = document.createElement('div'); t.className = 'toast ' + type;
  t.innerHTML = `<span class="i">${icon || (type === 'err' ? '⚠️' : '✅')}</span><div>${msg}</div>`;
  $('#toasts').appendChild(t); setTimeout(() => { t.style.transition = '.4s'; t.style.opacity = 0; }, 4200); setTimeout(() => t.remove(), 4700);
}
const loadingHtml = (t = 'กำลังโหลดข้อมูลจากฐานข้อมูล…') => `<div class="card" style="text-align:center;padding:40px"><span class="spinner"></span> &nbsp;${t}</div>`;
const inlineLoading = () => `<div style="text-align:center;padding:24px"><span class="spinner"></span></div>`;
function errorHtml(e, retry) {
  const paused = App.db && App.db.mode === 'supabase' && /เชื่อมต่อ|Failed|fetch/i.test(e.message);
  return `<div class="card"><div class="notice warn">⚠️ <div><b>โหลดข้อมูลไม่สำเร็จ:</b> ${esc(e.message)}${paused ? '<br>โปรเจกต์ Supabase แบบฟรีจะพักอัตโนมัติถ้าไม่มีการใช้งาน 7 วัน ให้เข้า Supabase Dashboard แล้วกด <b>Restore project</b>' : ''}</div></div>
  <button class="btn sm blue" style="margin-top:12px" onclick="${retry}">ลองใหม่</button></div>`;
}
const avPicker = cur => `<div class="av-pick">${AVATARS.map(a => `<button type="button" data-a="${a}" class="${a === cur ? 'on' : ''}">${a}</button>`).join('')}</div>`;
function bindAvPicker(m, set) { $$('.av-pick button', m).forEach(b => b.onclick = () => { set(b.dataset.a); $$('.av-pick button', m).forEach(x => x.classList.toggle('on', x === b)); }); }

// ---------------- เปลี่ยนหน้า ----------------
function go(view, push = true) {
  if (view.startsWith('play-')) return openGame(view.slice(5), push);
  if (!['home', 'ranking', 'players'].includes(view)) view = 'home';
  stopGame(); if (view !== 'home') stopPreviews();
  App.view = view; $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + view));
  $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (push && location.hash !== '#' + view) history.replaceState(null, '', '#' + view);
  scrollTo({ top: 0 });
  ({ home: loadHome, ranking: loadRanking, players: loadPlayers })[view]();
}
function stopPreviews() { App.previews.forEach(p => p.destroy()); App.previews = []; }
function stopGame() { if (App.game) { App.game.destroy(); App.game = null; } document.body.classList.remove('playing'); }

// ---------------- แถบด้านบน + ผู้เล่นปัจจุบัน ----------------
function renderTop() {
  const chip = $('#connChip'), db = App.db;
  if (App.blocked) { chip.className = 'chip err'; chip.innerHTML = '<span class="dot"></span><span class="lbl">ใช้ Secret key ไม่ได้</span>'; }
  else if (db.mode === 'supabase') { chip.className = 'chip ok'; chip.innerHTML = '<span class="dot"></span><span class="lbl">ออนไลน์ · Supabase</span>'; chip.title = db.host; }
  else { chip.className = 'chip demo'; chip.innerHTML = '<span class="dot"></span><span class="lbl">โหมดเดโม (ในเครื่อง)</span>'; }
  const p = App.player;
  $('#userBtn').innerHTML = p ? `<span class="av">${esc(p.avatar)}</span><span class="nm">${esc(p.display_name)}</span>` : `<span class="av">👤</span><span class="nm">เลือกผู้เล่น</span>`;
  $('#muteBtn').textContent = Sound.muted ? '🔇' : '🔊';
}
const playerKey = () => 'eea_current_player_' + (App.db.mode === 'local' ? 'local' : App.db.host);
function setPlayer(p) { App.player = p ? { player_id: p.player_id, username: p.username, display_name: p.display_name, avatar: p.avatar } : null; if (p) store.set(playerKey(), App.player); else store.del(playerKey()); renderTop(); }

// เลือกผู้เล่นที่จะใช้เล่น (อ่านรายชื่อจาก v_player_stats)
async function openPicker(after = null) {
  const m = openModal(`<div class="row" style="justify-content:space-between"><h3>👤 เลือกผู้เล่น</h3><button class="icon-btn" onclick="closeModal()">✕</button></div>
    <p class="small muted" style="margin:0 0 8px">ผลการเล่นจะบันทึกลงตาราง scores ในชื่อผู้เล่นที่เลือก</p><div id="pickList">${inlineLoading()}</div>
    <button class="btn green sm" style="margin-top:12px" id="pickNew">➕ เพิ่มผู้เล่นใหม่</button>`);
  $('#pickNew', m).onclick = () => openCreate(after);
  try {
    const rows = await App.db.playerStats();
    $('#pickList', m).innerHTML = `<ul class="feed" style="max-height:340px;overflow:auto">${rows.map(r => `<li class="pick" data-id="${r.player_id}" style="cursor:pointer"><span class="av-c">${esc(r.avatar)}</span><div><div class="who">${esc(r.display_name)}</div><div class="what">@${esc(r.username)} · เล่น ${r.games_played} รอบ</div></div><div class="pts">${App.player && App.player.player_id === r.player_id ? '✓' : ''}</div></li>`).join('')}</ul>`;
    $$('.pick', m).forEach(li => li.onclick = () => { setPlayer(rows.find(r => r.player_id === +li.dataset.id)); closeModal(); toast(`เลือกผู้เล่น ${esc(App.player.display_name)} แล้ว`, 'ok', App.player.avatar); if (after) after(); else if (App.view !== 'play') go(App.view, false); });
  } catch (e) { $('#pickList', m).innerHTML = `<div class="notice warn">${esc(e.message)}</div>`; }
}

// =====================================================================
//  หน้าเล่นเกม (เลือกด่าน)
// =====================================================================
async function loadHome() {
  const el = $('#view-home');
  if (!el.dataset.ready) el.innerHTML = loadingHtml();
  try {
    await ensureLevels();
    const [levels, cnt] = await Promise.all([Promise.resolve(App.levels), App.db.counts()]);
    const l = levels[0] || { slug: 'meadow', level_no: 1, name_th: 'ทุ่งซากุระ', difficulty: 1, time_limit_sec: 150, total_coins: 58 };
    const tops = await App.db.leaderboard(l.slug, 3);
    if (App.view !== 'home') return;
    stopPreviews(); el.dataset.ready = 1;
    const p = App.player;
    const d = LEVEL_DEFS[l.slug] || {};
    el.innerHTML = `
    <section class="hero">
      <div class="card hero-main">
        <h1 class="title-eea">กลุ่ม EEA</h1>
        <div class="subtitle-eea">BUBBLE RESCUE · RETRO PLATFORMER</div>
        <p class="lead">พานักผจญภัยวิ่ง กระโดด เก็บเหรียญ หลบมอนสเตอร์ เพื่อไปช่วยเพื่อนในฟองสบู่ ทุกรอบที่เล่นจะถูกบันทึกลงฐานข้อมูลและจัดอันดับผู้เล่น</p>
        <div class="row">${p ? `<span class="badge" style="font-size:15px">${esc(p.avatar)} ผู้เล่น: ${esc(p.display_name)}</span><button class="btn ghost sm" onclick="openPicker()">เปลี่ยนผู้เล่น</button>`
          : `<button class="btn green" onclick="openPicker()">👤 เลือกหรือเพิ่มผู้เล่น</button><span class="small muted">ยังไม่เลือกผู้เล่น (เล่นได้ แต่ไม่บันทึกผล)</span>`}</div>
      </div>
      <div class="stat-tiles" style="grid-template-columns:1fr">
        <div class="tile t1"><span class="ic">🗺️</span><div class="k">ด่าน (ตาราง levels)</div><div class="v">1 ด่าน</div></div>
        <div class="tile t2"><span class="ic">👥</span><div class="k">ผู้เล่น (ตาราง players)</div><div class="v">${fmt(cnt.players)}</div></div>
        <div class="tile t3"><span class="ic">🕹️</span><div class="k">ผลการเล่น (ตาราง scores)</div><div class="v">${fmt(cnt.scores)}</div></div>
      </div>
    </section>
    <h2 class="sec" id="levels">🗺️ ด่านผจญภัย</h2>
    <div style="max-width:680px;margin:0 auto">
      <article class="card game-card" style="box-shadow:0 8px 24px rgba(0,0,0,0.08)">
        <div class="thumb" style="height:220px;cursor:pointer" onclick="go('play-${l.slug}')">
          <canvas data-prev="${l.slug}"></canvas>
          <span class="badge ribbon" style="color:${d.color || '#ff8fb8'};font-size:16px">${lvIcon(l.slug)} ด่าน ${l.level_no} · ${esc(l.name_th)}</span>
        </div>
        <div class="body" style="padding:22px">
          <div class="row" style="justify-content:space-between;align-items:center">
            <div class="ttl" style="font-size:22px">${esc(l.name_th)}</div>
            <div class="stars" style="font-size:18px" title="ความยาก ${l.difficulty}/5">${'★'.repeat(l.difficulty)}${'☆'.repeat(5 - l.difficulty)}</div>
          </div>
          <div class="desc" style="font-size:15px;margin:8px 0 14px">${esc(d.description || '')}</div>
          <div class="mini-stats" style="font-size:14px;margin-bottom:16px"><span>⏱️ เวลาจำกัด ${l.time_limit_sec} วินาที</span><span>🪙 ${l.total_coins} เหรียญ</span></div>
          <ul class="top3" style="margin-bottom:18px">${tops.map(r => `<li>${medal(r.rank)}<span>${esc(r.avatar)} ${esc(r.display_name)}</span><b>${fmt(r.best_score)}</b></li>`).join('') || '<li class="muted">ยังไม่มีคนเล่น</li>'}</ul>
          <button class="btn green" style="font-size:18px;padding:12px 24px;width:100%" onclick="go('play-${l.slug}')">▶ เริ่มเล่นเกม (${esc(l.name_th)})</button>
        </div>
      </article>
    </div>`;
    $$('canvas[data-prev]', el).forEach(cv => App.previews.push(new BubbleGame(cv, { demo: true, level: cv.dataset.prev })));
  } catch (e) { el.innerHTML = errorHtml(e, "go('home')"); }
}

// =====================================================================
//  หน้าเล่นเกม
// =====================================================================
async function openGame(slug, push = true) {
  if (!LEVEL_DEFS[slug]) return go('home');
  stopPreviews(); stopGame(); closeModal();
  App.view = 'play'; App.slug = slug;
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-play')); $$('nav.tabs button').forEach(b => b.classList.remove('on'));
  if (push) history.replaceState(null, '', '#play-' + slug);
  scrollTo({ top: 0 });
  try { await ensureLevels(); } catch { }
  const d = LEVEL_DEFS[slug], l = App.levels.find(x => x.slug === slug) || { level_no: d.no, name_th: d.name_th, time_limit_sec: d.time };
  const p = App.player;
  $('#view-play').innerHTML = `
    <div class="play-head"><button class="btn ghost sm" onclick="go('home')">← กลับ</button>
      <h2>${d.icon} ${esc(lvLabel(l))}</h2><span class="spacer"></span>
      ${p ? `<span class="badge">${esc(p.avatar)} ${esc(p.display_name)}</span>` : `<button class="btn sm green" onclick="openPicker()">👤 เลือกผู้เล่นเพื่อบันทึกผล</button>`}</div>
    <div class="grid g-side">
      <div class="card stage-wrap"><div class="stage-box"><div class="stage" id="stage"><canvas id="gameCanvas"></canvas></div>
          <div class="touch-ctl"><div class="grp"><button class="tbtn" data-a="left">◀</button><button class="tbtn" data-a="right">▶</button></div><div class="grp"><button class="tbtn" data-a="jump">⤒</button></div></div></div>
        <div class="notice info rotate-hint">📱 <div>หมุนจอเป็นแนวนอน หรือกด ⛶ เต็มจอ เพื่อเล่นได้ถนัดขึ้น</div></div>
        <div class="play-tools"><span class="keys">${KEYS_HTML}</span><span class="spacer"></span>
          <button class="btn ghost sm" id="pauseBtn">⏸ พัก</button><button class="btn ghost sm" id="fsBtn">⛶ เต็มจอ</button></div></div>
      <aside class="card" style="align-self:start"><h3>🏆 อันดับด่านนี้</h3><div id="sideBoard">${inlineLoading()}</div></aside>
    </div>`;
  App.game = new BubbleGame($('#gameCanvas'), { level: slug, onOver: r => showGameOver(slug, r) });
  document.body.classList.add('playing');
  $('#gameCanvas').addEventListener('pointerdown', e => { e.preventDefault(); App.game && App.game.press('start'); });
  $$('.tbtn', $('#view-play')).forEach(b => {
    const a = b.dataset.a, dn = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); b.classList.add('on'); App.game && App.game.press(a); };
    const up = () => { b.classList.remove('on'); App.game && App.game.release(a); };
    b.addEventListener('pointerdown', dn); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  });
  $('#pauseBtn').onclick = () => { const G = App.game; if (!G) return; if (G.state === 'playing') G.pause(); else if (G.state === 'paused') G.press('start'); };
  $('#fsBtn').onclick = () => { const s = $('.stage-box'); try { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else (s.requestFullscreen || s.webkitRequestFullscreen).call(s); } catch { toast('เบราว์เซอร์นี้ไม่รองรับโหมดเต็มจอ', 'err'); } };
  refreshSide(slug);
}
async function refreshSide(slug) {
  try {
    const rows = await App.db.leaderboard(slug, 10), me = App.player;
    if (App.slug !== slug || !$('#sideBoard')) return;
    const mine = me && rows.find(r => r.player_id === me.player_id); if (App.game && mine) App.game.best = mine.best_score;
    $('#sideBoard').innerHTML = `<table class="tbl"><tbody>${rows.map(r => `<tr class="${me && r.player_id === me.player_id ? 'me' : ''}"><td class="rank">${medal(r.rank)}</td><td>${esc(r.avatar)} ${esc(r.display_name)} ${r.cleared ? '🫧' : ''}</td><td style="text-align:right"><b>${fmt(r.best_score)}</b></td></tr>`).join('') || '<tr><td class="muted">ยังไม่มีคะแนน</td></tr>'}</tbody></table>`;
  } catch (e) { if ($('#sideBoard')) $('#sideBoard').innerHTML = `<div class="notice warn">⚠️ ${esc(e.message)}</div>`; }
}
function showGameOver(slug, r) {
  App.lastOver = { slug, r, saved: false };
  const d = LEVEL_DEFS[slug], idx = LEVEL_ORDER.indexOf(slug), next = LEVEL_ORDER[idx + 1];
  const stat = (ic, v, t) => `<div class="ostat"><div class="i">${ic}</div><div class="v">${v}</div><div class="t">${t}</div></div>`;
  const m = openModal(`
    <div style="text-align:center"><div style="font-size:15px;font-weight:700;color:var(--muted)">${d.icon} ด่าน ${d.no} · ${esc(d.name_th)}</div>
      <h3 style="font-size:28px;margin:4px 0">${r.cleared ? 'ช่วยลูกเจี๊ยบสำเร็จ! 🎉' : 'จบเกม!'}</h3>
      <div class="over-score">${fmt(r.score)}</div><div class="muted small">คะแนน</div></div>
    <div class="ostats">${stat('🪙', r.coins, 'เหรียญ')}${stat('💎', r.gems, 'เพชร')}${stat('🟢', r.enemies, 'สไลม์')}${stat('❤️', r.hearts, 'หัวใจเหลือ')}${stat('⏱️', r.time, 'วินาที')}</div>
    <div class="save-box" id="saveBox"></div>
    <div class="row" style="justify-content:center;margin-top:6px">
      <button class="btn" id="againBtn">🔄 เล่นอีกครั้ง</button>${r.cleared && next ? `<button class="btn green" onclick="go('play-${next}')">ด่านถัดไป ${LEVEL_DEFS[next].icon} →</button>` : ''}<button class="btn ghost" onclick="go('ranking')">🏆 อันดับ</button></div>`, 'wide');
  m.parentElement.dataset.lock = 1;
  $('#againBtn').onclick = () => { closeModal(); App.game && App.game.restart(); };
  if (App.player) saveScore(); else renderGuestSave();
}
function renderGuestSave() {
  const box = $('#saveBox'); if (!box) return;
  box.innerHTML = `👀 ยังไม่ได้เลือกผู้เล่น ผลรอบนี้จึงยังไม่ถูกบันทึก
    <div style="margin-top:10px"><button class="btn sm green" id="gPick">👤 เลือกผู้เล่นแล้วบันทึก</button></div>`;
  $('#gPick').onclick = () => openPicker(() => { const o = App.lastOver; showGameOver(o.slug, o.r); });
}
async function saveScore() {
  const o = App.lastOver; if (!o || o.saved) return;
  const L = App.levels.find(l => l.slug === o.slug);
  $('#saveBox').innerHTML = `<span class="spinner"></span> กำลังบันทึกลงตาราง scores…`;
  try {
    const row = await App.db.addScore({ player_id: App.player.player_id, level_id: L.level_id, score: o.r.score, coins: o.r.coins, hearts_left: o.r.hearts, time_used_sec: Math.max(0.1, Math.round(o.r.time * 10) / 10), is_cleared: !!o.r.cleared });
    o.saved = true;
    const lb = await App.db.leaderboard(o.slug, 500), me = lb.find(x => x.player_id === App.player.player_id);
    if (!$('#saveBox')) return;
    Sound.play('save');
    $('#saveBox').innerHTML = `<div class="row"><b>✅ บันทึกแล้ว</b><span class="mono muted">score_id #${row.score_id}</span><span class="spacer"></span>
      ${me ? `<span>อันดับ <b>#${me.rank}</b> จาก ${lb.length} คน · สถิติสูงสุดของคุณ ${fmt(me.best_score)}</span>` : ''}</div>`;
    refreshSide(o.slug);
  } catch (e) {
    if ($('#saveBox')) $('#saveBox').innerHTML = `<div class="notice warn">⚠️ บันทึกไม่สำเร็จ: ${esc(e.message)}</div><button class="btn sm blue" style="margin-top:8px" onclick="App.lastOver.saved=false;saveScore()">ลองอีกครั้ง</button>`;
  }
}

// =====================================================================
//  หน้าอันดับ (อ่านจาก View)
// =====================================================================
let rankTab = 'meadow';
async function loadRanking() {
  const el = $('#view-ranking');
  try { await ensureLevels(); } catch (e) { el.innerHTML = errorHtml(e, "go('ranking')"); return; }
  el.innerHTML = `<h2 class="sec" style="margin-top:6px">🏆 ตารางอันดับ</h2>
    <div class="seg" id="rankSeg">
      <button data-t="meadow" class="on">🌸 อันดับคะแนนสูงสุด (ทุ่งซากุระ)</button>
      <button data-t="overall">🌟 สถิติผู้เล่นทั้งหมด</button>
    </div>
    <div class="card" id="rankBody" style="margin-top:14px">${inlineLoading()}</div>`;
  $$('#rankSeg button').forEach(b => b.onclick = () => { rankTab = b.dataset.t; renderRank(); });
  renderRank();
}
async function renderRank() {
  $$('#rankSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === rankTab));
  const box = $('#rankBody'), me = App.player; box.innerHTML = inlineLoading();
  const name = r => `<span style="font-size:20px">${esc(r.avatar)}</span> <b>${esc(r.display_name)}</b> <span class="muted small">@${esc(r.username)}</span>`;
  try {
    if (rankTab === 'overall') {
      const rows = (await App.db.playerStats()).filter(r => r.games_played > 0);
      box.innerHTML = `<p class="small muted" style="margin:0 0 8px">ข้อมูลจาก View <b>v_player_stats</b> (LEFT JOIN players กับ scores แล้ว GROUP BY)</p>
      <div class="scroll-x"><table class="tbl"><thead><tr><th>อันดับ</th><th>ผู้เล่น</th><th style="text-align:right">คะแนนรวม</th><th style="text-align:right">สูงสุด</th><th style="text-align:right">สถานะ</th><th style="text-align:right">เล่น</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr class="${me && r.player_id === me.player_id ? 'me' : ''}"><td class="rank">${medal(i + 1)}</td><td>${name(r)}</td><td style="text-align:right"><b>${fmt(r.total_score)}</b></td><td style="text-align:right">${fmt(r.best_score)}</td><td style="text-align:right">${r.levels_cleared > 0 ? 'ผ่านแล้ว' : 'ยังไม่ผ่าน'}</td><td style="text-align:right">${r.games_played} รอบ</td></tr>`).join('')}
      </tbody></table></div>`;
    } else {
      const rows = await App.db.leaderboard(rankTab, 50);
      box.innerHTML = `<p class="small muted" style="margin:0 0 8px">ข้อมูลจาก View <b>v_leaderboard</b> (JOIN 3 ตาราง แล้วใช้ RANK() จัดอันดับคะแนนสูงสุด)</p>
      <div class="scroll-x"><table class="tbl"><thead><tr><th>อันดับ</th><th>ผู้เล่น</th><th style="text-align:right">คะแนนสูงสุด</th><th>ผ่านด่าน</th><th style="text-align:right">เล่น</th></tr></thead><tbody>
        ${rows.map(r => `<tr class="${me && r.player_id === me.player_id ? 'me' : ''}"><td class="rank">${medal(r.rank)}</td><td>${name(r)}</td><td style="text-align:right"><b>${fmt(r.best_score)}</b></td><td>${r.cleared ? '🫧 ผ่าน' : '—'}</td><td style="text-align:right">${r.plays} รอบ</td></tr>`).join('') || '<tr><td colspan="5" class="muted">ยังไม่มีคะแนน</td></tr>'}
      </tbody></table></div><button class="btn sm" style="margin-top:10px" onclick="go('play-${rankTab}')">▶ เริ่มเล่นเกม</button>`;
    }
  } catch (e) { box.innerHTML = `<div class="notice warn">⚠️ ${esc(e.message)}</div>`; }
}

// =====================================================================
//  หน้าผู้เล่น : CRUD กับตาราง players
// =====================================================================
async function loadPlayers() {
  const el = $('#view-players');
  el.innerHTML = `<h2 class="sec" style="margin-top:6px">👤 จัดการผู้เล่น <small>เพิ่ม · ค้นหา · แก้ไข · ลบ (CRUD ตาราง players)</small></h2>
    <div class="grid g-players">
      <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">📋 รายชื่อผู้เล่น <span class="small muted">(Read)</span></h3>
        <input id="pSearch" placeholder="🔎 ค้นหาชื่อ…" style="max-width:220px"></div>
        <div id="pList" class="scroll-x" style="margin-top:10px">${inlineLoading()}</div></div>
      <div class="card" style="align-self:start"><h3>➕ เพิ่มผู้เล่น <span class="small muted">(Create)</span></h3>${createFormHtml()}</div>
    </div>`;
  bindCreateForm($('#view-players'), p => { renderPlayerList(p.player_id); });
  $('#pSearch').oninput = () => renderPlayerList(null, false);
  renderPlayerList();
}
let playerRows = [];
async function renderPlayerList(highlight = null, reload = true) {
  const box = $('#pList'); if (!box) return;
  try {
    if (reload || !playerRows.length) playerRows = await App.db.playerStats();
    const q = ($('#pSearch')?.value || '').trim().toLowerCase();
    const rows = playerRows.filter(r => !q || r.username.includes(q) || r.display_name.toLowerCase().includes(q));
    box.innerHTML = `<table class="tbl"><thead><tr><th>ผู้เล่น</th><th style="text-align:right">เล่น</th><th style="text-align:right">คะแนนรวม</th><th class="hide-sm">เพิ่มเมื่อ</th><th style="text-align:right">จัดการ</th></tr></thead><tbody>
      ${rows.map(r => `<tr class="${highlight === r.player_id ? 'me' : ''}" data-id="${r.player_id}"><td><span style="font-size:20px">${esc(r.avatar)}</span> <b>${esc(r.display_name)}</b> <span class="muted small">@${esc(r.username)}</span>${App.player && App.player.player_id === r.player_id ? ' <span class="badge">กำลังเล่น</span>' : ''}</td>
        <td style="text-align:right">${r.games_played}</td><td style="text-align:right">${fmt(r.total_score)}</td><td class="small muted hide-sm">${timeAgo(r.created_at)}</td>
        <td style="text-align:right;white-space:nowrap"><button class="btn ghost sm" data-act="use" title="เลือกใช้เล่น">▶</button> <button class="btn ghost sm" data-act="hist" title="ประวัติการเล่น">📜</button> <button class="btn blue sm" data-act="edit" title="แก้ไข">✏️</button> <button class="btn red sm" data-act="del" title="ลบ">🗑️</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">ไม่พบผู้เล่น</td></tr>'}
    </tbody></table><p class="small muted" style="margin:8px 0 0">ทั้งหมด ${playerRows.length} คน · ข้อมูลจาก View v_player_stats</p>`;
    $$('button[data-act]', box).forEach(b => b.onclick = () => {
      const r = playerRows.find(x => x.player_id === +b.closest('tr').dataset.id);
      ({ use: () => { setPlayer(r); toast(`เลือกผู้เล่น ${esc(r.display_name)} แล้ว`, 'ok', r.avatar); renderPlayerList(null, false); }, hist: () => openHistory(r), edit: () => openEdit(r), del: () => openDelete(r) })[b.dataset.act]();
    });
  } catch (e) { box.innerHTML = `<div class="notice warn">⚠️ ${esc(e.message)}</div>`; }
}
const createFormHtml = () => `<form class="createForm" autocomplete="off">
  <div class="field"><label>ชื่อผู้ใช้ (username)</label><input name="u" maxlength="20" placeholder="เช่น happy_fox" autocapitalize="none" spellcheck="false" required><span class="hint">a-z, 0-9 หรือ _ ยาว 3-20 ตัว และห้ามซ้ำ</span></div>
  <div class="field"><label>ชื่อที่แสดงในเกม</label><input name="n" maxlength="40" placeholder="เช่น จิ้งจอกใจดี" required></div>
  <div class="field"><label>รูปประจำตัว</label>${avPicker(AVATARS[0])}</div>
  <div class="err-box"></div>
  <button class="btn green" style="width:100%" type="submit">บันทึกผู้เล่นใหม่</button></form>`;
function bindCreateForm(root, done) {
  let av = AVATARS[0]; bindAvPicker(root, a => av = a);
  const f = $('.createForm', root);
  f.onsubmit = async e => {
    e.preventDefault(); const btn = f.querySelector('[type=submit]'), err = $('.err-box', f); err.classList.remove('on'); btn.disabled = true;
    try {
      const p = await App.db.createPlayer({ username: f.u.value.trim().toLowerCase(), display_name: f.n.value.trim(), avatar: av });
      f.reset(); toast(`เพิ่มผู้เล่น ${esc(p.display_name)} แล้ว (INSERT players · player_id ${p.player_id})`, 'ok', p.avatar);
      if (!App.player) setPlayer(p); done(p);
    } catch (ex) { err.textContent = ex.message; err.classList.add('on'); }
    btn.disabled = false;
  };
}
function openCreate(after) {
  const m = openModal(`<div class="row" style="justify-content:space-between"><h3>➕ เพิ่มผู้เล่นใหม่</h3><button class="icon-btn" onclick="closeModal()">✕</button></div>${createFormHtml()}`);
  bindCreateForm(m, p => { setPlayer(p); closeModal(); if (after) after(); else if (App.view !== 'play') go(App.view, false); });
}
function openEdit(r) {
  let av = r.avatar;
  const m = openModal(`<div class="row" style="justify-content:space-between"><h3>✏️ แก้ไขผู้เล่น <span class="small muted">(UPDATE players)</span></h3><button class="icon-btn" onclick="closeModal()">✕</button></div>
    <form id="editForm">
      <div class="field"><label>ชื่อผู้ใช้ (แก้ไขไม่ได้)</label><input value="${esc(r.username)}" readonly></div>
      <div class="field"><label>ชื่อที่แสดง</label><input name="n" maxlength="40" value="${esc(r.display_name)}" required></div>
      <div class="field"><label>รูปประจำตัว</label>${avPicker(av)}</div>
      <div class="err-box" id="editErr"></div>
      <button class="btn blue" style="width:100%" type="submit">💾 บันทึกการแก้ไข</button></form>`);
  bindAvPicker(m, a => av = a);
  $('#editForm', m).onsubmit = async e => {
    e.preventDefault(); const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
    try {
      const p = await App.db.updatePlayer(r.player_id, { display_name: e.target.n.value.trim(), avatar: av });
      if (App.player && App.player.player_id === p.player_id) setPlayer(p);
      closeModal(); toast('แก้ไขข้อมูลผู้เล่นแล้ว (UPDATE players)', 'ok', p.avatar); renderPlayerList(p.player_id);
    } catch (ex) { $('#editErr').textContent = ex.message; $('#editErr').classList.add('on'); btn.disabled = false; }
  };
}
function openDelete(r) {
  const m = openModal(`<h3>🗑️ ลบผู้เล่น <span class="small muted">(DELETE players)</span></h3>
    <div class="notice warn" style="margin:10px 0">⚠️ <div>ลบ <b>${esc(r.avatar)} ${esc(r.display_name)}</b> (@${esc(r.username)}) และ<b>ผลการเล่น ${r.games_played} รอบ</b>ของผู้เล่นนี้ด้วย (ON DELETE CASCADE) ย้อนกลับไม่ได้</div></div>
    <div class="err-box" id="delErr"></div>
    <div class="row"><button class="btn red" id="delOk">ยืนยันการลบ</button><button class="btn ghost" onclick="closeModal()">ยกเลิก</button></div>`);
  $('#delOk', m).onclick = async () => {
    $('#delOk').disabled = true;
    try {
      await App.db.deletePlayer(r.player_id);
      if (App.player && App.player.player_id === r.player_id) setPlayer(null);
      closeModal(); toast(`ลบ @${esc(r.username)} และผลการเล่น ${r.games_played} รอบแล้ว (DELETE players)`, 'ok', '🗑️'); renderPlayerList();
    } catch (ex) { $('#delErr').textContent = ex.message; $('#delErr').classList.add('on'); $('#delOk').disabled = false; }
  };
}
async function openHistory(r) {
  const m = openModal(`<div class="row" style="justify-content:space-between"><h3>📜 ประวัติการเล่นของ ${esc(r.avatar)} ${esc(r.display_name)}</h3><button class="icon-btn" onclick="closeModal()">✕</button></div><div id="histBox">${inlineLoading()}</div>`, 'wide');
  try {
    await ensureLevels();
    const rows = await App.db.history(r.player_id, 30), lv = id => App.levels.find(l => l.level_id === id);
    $('#histBox', m).innerHTML = `<div class="scroll-x"><table class="tbl"><thead><tr><th>score_id</th><th>ด่าน</th><th style="text-align:right">คะแนน</th><th style="text-align:right">🪙</th><th style="text-align:right">❤️</th><th style="text-align:right">เวลา</th><th>ผล</th><th>เมื่อ</th></tr></thead><tbody>
      ${rows.map(s => `<tr><td class="mono muted">${s.score_id}</td><td>${lvIcon(lv(s.level_id)?.slug)} ${esc(lv(s.level_id)?.name_th)}</td><td style="text-align:right"><b>${fmt(s.score)}</b></td><td style="text-align:right">${s.coins}</td><td style="text-align:right">${s.hearts_left}</td><td style="text-align:right">${s.time_used_sec}</td><td>${s.is_cleared ? '🫧 ผ่าน' : '—'}</td><td class="small muted">${fmtDate(s.played_at)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">ยังไม่มีประวัติ</td></tr>'}
    </tbody></table></div><p class="small muted" style="margin:8px 0 0">SELECT * FROM scores WHERE player_id = ${r.player_id} ORDER BY played_at DESC</p>`;
  } catch (e) { $('#histBox', m).innerHTML = `<div class="notice warn">${esc(e.message)}</div>`; }
}

// =====================================================================
//  เริ่มต้นระบบ (Boot & Keybindings)
// =====================================================================
const KEYMAP = { ' ': 'jump', Space: 'jump', ArrowUp: 'jump', w: 'jump', W: 'jump', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', Enter: 'start' };
function bindKeys() {
  addEventListener('keydown', e => {
    if (App.view !== 'play' || !App.game || $('#modal') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { App.game.state === 'playing' ? App.game.pause() : App.game.state === 'paused' && App.game.press('start'); return; }
    const a = KEYMAP[e.key] || KEYMAP[e.code]; if (!a) return;
    e.preventDefault(); if (!e.repeat) App.game.press(a);
  });
  addEventListener('keyup', e => { if (!App.game) return; const a = KEYMAP[e.key] || KEYMAP[e.code]; if (a) App.game.release(a); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && App.game) App.game.pause(); });
  addEventListener('blur', () => App.game && App.game.pause());
}
async function boot() {
  if ('ontouchstart' in window || navigator.maxTouchPoints > 0) document.body.classList.add('touch');
  Petals.init(); bindKeys();
  $$('nav.tabs button').forEach(b => b.onclick = () => { Sound.ensure(); Sound.play('click'); go(b.dataset.view); });
  $('.brand').onclick = () => go('home');
  $('#userBtn').onclick = () => openPicker();
  $('#muteBtn').onclick = () => { Sound.toggle(); renderTop(); };
  let be = createBackend();
  if (be.blocked) { App.blocked = be.blocked; be = new LocalBackend(); }
  App.db = be;
  try { await be.init(); } catch (e) { toast('เริ่มระบบไม่สำเร็จ: ' + esc(e.message), 'err'); }
  App.player = store.get(playerKey(), null);
  renderTop();
  if (App.player) App.db.findPlayer(App.player.username).then(r => setPlayer(r[0] || null)).catch(() => { });
  if (document.fonts && document.fonts.ready) { try { await Promise.race([document.fonts.ready, sleep(1500)]); } catch { } }
  go((location.hash || '#home').slice(1), false);
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== App.view && h !== 'play-' + App.slug) go(h, false); });
}
document.addEventListener('DOMContentLoaded', boot);
