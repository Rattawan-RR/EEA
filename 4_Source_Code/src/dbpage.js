/* =====================================================================
   Bubble Rescue — dbpage.js : หน้า "ฐานข้อมูล" และการเริ่มต้นระบบ
   ===================================================================== */
'use strict';
let dbTab = 'levels';
const shortType = t => t.replace('timestamp with time zone', 'timestamptz').replace('character varying', 'varchar');

// ---------------- ER Diagram 3 ตาราง (สร้างจาก Data Dictionary) ----------------
function erSvg() {
  const by = Object.fromEntries(window.EEA_DD.map(t => [t.table, t]));
  const pos = { levels: [20, 30], scores: [380, 30], players: [740, 30] }, color = { levels: '#f7a738', scores: '#3fb878', players: '#3f9fe6' };
  const W = 260, RH = 22, HH = 36, box = {}; let out = '';
  for (const [t, [x, y]] of Object.entries(pos)) {
    const cols = by[t].columns, h = HH + cols.length * RH + 10; box[t] = { x, y, h };
    out += `<rect x="${x}" y="${y}" width="${W}" height="${h}" rx="12" fill="#fff" stroke="${color[t]}" stroke-width="2.5"/>
      <path d="M${x} ${y + 12}a12 12 0 0 1 12-12h${W - 24}a12 12 0 0 1 12 12v${HH - 12}h-${W}z" fill="${color[t]}"/>
      <text x="${x + 14}" y="${y + 24}" font-size="17" font-weight="700" fill="#fff">${t}</text><text x="${x + W - 12}" y="${y + 24}" font-size="12" fill="#fff" text-anchor="end">${esc(by[t].description)}</text>`;
    cols.forEach((c, i) => {
      const yy = y + HH + 17 + i * RH, k = c.keys.includes('PK') ? '🔑' : c.keys.includes('FK') ? '🔗' : '';
      out += `<text x="${x + 12}" y="${yy}" font-size="14" fill="#2c3548">${k ? `<tspan font-size="12">${k}</tspan> ` : '<tspan dx="20"></tspan>'}<tspan font-weight="${c.keys ? 700 : 400}">${c.name}</tspan></text>
        <text x="${x + W - 12}" y="${yy}" font-size="12.5" fill="#8a94a8" text-anchor="end">${shortType(c.type)}</text>`;
    });
  }
  // levels.level_id (1) ── (N) scores.level_id · players.player_id (1) ── (N) scores.player_id
  const yOf = (t, col) => box[t].y + HH + 12 + by[t].columns.findIndex(c => c.name === col) * RH;
  const a = yOf('levels', 'level_id'), b = yOf('scores', 'level_id'), c = yOf('players', 'player_id'), d = yOf('scores', 'player_id');
  out += `<path d="M${20 + W} ${a} H 320 V ${b} H 380" fill="none" stroke="#56627b" stroke-width="2" marker-start="url(#one)" marker-end="url(#many)"/>
    <path d="M740 ${c} H 690 V ${d} H ${380 + W}" fill="none" stroke="#56627b" stroke-width="2" marker-start="url(#one)" marker-end="url(#many)"/>
    <text x="300" y="${(a + b) / 2 - 30}" font-size="13" font-weight="700" fill="#56627b" text-anchor="middle">1 : N</text>
    <text x="712" y="${(c + d) / 2 - 30}" font-size="13" font-weight="700" fill="#56627b" text-anchor="middle">1 : N</text>`;
  const H = Math.max(...Object.values(box).map(x => x.y + x.h)) + 40;
  return `<svg viewBox="0 0 1020 ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Mali, Tahoma, sans-serif">
    <defs><marker id="many" viewBox="0 0 14 14" refX="13" refY="7" markerWidth="14" markerHeight="14" orient="auto-start-reverse"><path d="M1 7L13 1M1 7L13 7M1 7L13 13" stroke="#56627b" stroke-width="1.6" fill="none"/></marker>
    <marker id="one" viewBox="0 0 14 14" refX="1" refY="7" markerWidth="14" markerHeight="14" orient="auto"><path d="M6 1L6 13M10 1L10 13" stroke="#56627b" stroke-width="1.6"/></marker></defs>
    ${out}<text x="1000" y="${H - 12}" font-size="12.5" fill="#8a94a8" text-anchor="end">🔑 Primary Key · 🔗 Foreign Key · ขีดคู่ = ด้าน 1 · ตีนกา = ด้าน N (หลาย)</text></svg>`;
}
function ddHtml() {
  return window.EEA_DD.map(t => `<div class="dd-table"><h4>📋 ${t.table} <span class="muted small">— ${esc(t.description)}</span></h4><div class="scroll-x"><table class="data"><thead><tr><th>คอลัมน์</th><th>ชนิดข้อมูล</th><th>คีย์</th><th>ว่างได้</th><th>ค่าเริ่มต้น</th><th>เงื่อนไข (CHECK)</th><th>คำอธิบาย</th></tr></thead><tbody>
    ${t.columns.map(c => `<tr><td class="mono"><b>${c.name}</b></td><td class="mono">${shortType(c.type)}</td><td>${esc(c.keys)}</td><td>${c.nullable ? 'ได้' : 'ไม่ได้'}</td><td class="mono">${esc(c.default.replace(/::[a-z ]+/g, ''))}</td><td class="mono">${esc(c.check)}</td><td style="white-space:normal;min-width:180px">${esc(c.description)}</td></tr>`).join('')}</tbody></table></div></div>`).join('');
}

async function loadDatabase() {
  const el = $('#view-database'), db = App.db, local = db.mode === 'local';
  el.innerHTML = loadingHtml();
  let cnt = null, err = null, ms = 0;
  try { const t0 = performance.now(); cnt = await db.counts(); ms = Math.round(performance.now() - t0); } catch (e) { err = e; }
  const kind = keyKind(CONFIG.key), maskKey = CONFIG.key ? CONFIG.key.slice(0, 16) + '…' + CONFIG.key.slice(-4) : '-';
  const total = cnt ? cnt.levels + cnt.players + cnt.scores : 0;
  el.innerHTML = `
  <h2 class="sec" style="margin-top:6px">🗄️ ฐานข้อมูล <small>PostgreSQL · 3 ตาราง · 2 View</small></h2>
  ${App.blocked ? `<div class="notice warn" style="margin-bottom:14px">⛔ <div><b>config.js ใส่ Secret key</b> ระบบจึงไม่ยอมใช้ (ข้อกำหนดข้อ 8) กรุณาเปลี่ยนเป็น <b>Publishable key</b> ตอนนี้ทำงานในโหมดเดโมแทน</div></div>` : ''}
  <div class="grid g2">
    <div class="card"><h3>🔌 การเชื่อมต่อ</h3>
      <table class="data"><tbody>
        <tr><th>โหมด</th><td>${local ? '🟡 โหมดเดโม (จำลองในเบราว์เซอร์นี้)' : '🟢 ออนไลน์ · Supabase (PostgreSQL)'}</td></tr>
        <tr><th>เซิร์ฟเวอร์</th><td class="mono">${esc(db.host)}</td></tr>
        <tr><th>API Key</th><td class="mono">${local ? '-' : `${esc(maskKey)} <span class="badge">${kind === 'publishable' ? '✅ Publishable' : kind === 'anon' ? '✅ anon' : '⚠️ ' + kind}</span>`}</td></tr>
        <tr><th>เวลาตอบสนอง</th><td>${cnt ? ms + ' ms' : '<span style="color:#e5484d">' + esc(err?.message || '') + '</span>'}</td></tr>
      </tbody></table>
      ${local ? `<div class="notice info" style="margin-top:12px">ℹ️ <div>ข้อมูลตอนนี้อยู่ในเครื่องนี้เท่านั้น ใส่ค่า Supabase ใน <b>config.js</b> หรือกรอกด้านล่าง เพื่อให้ทุกเครื่องใช้ข้อมูลชุดเดียวกัน</div></div>` : `<div class="notice ok" style="margin-top:12px">✅ <div>เชื่อมต่อฐานข้อมูลกลางแล้ว ทุกเครื่องเห็นข้อมูลชุดเดียวกัน</div></div>`}
      <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">⚙️ ตั้งค่าเซิร์ฟเวอร์ (เฉพาะเบราว์เซอร์นี้)</summary>
        <div class="field"><label>Project URL</label><input id="cfgUrl" placeholder="https://xxxx.supabase.co" value="${esc(CONFIG.fromOverride ? CONFIG.url : '')}"></div>
        <div class="field"><label>Publishable key</label><input id="cfgKey" placeholder="sb_publishable_..." value="${esc(CONFIG.fromOverride ? CONFIG.key : '')}"><span class="hint">ห้ามใช้ Secret key (sb_secret_…)</span></div>
        <div class="row"><button class="btn sm green" id="cfgSave">เชื่อมต่อ</button>${CONFIG.fromOverride ? '<button class="btn sm ghost" id="cfgClear">ใช้ค่าจาก config.js</button>' : ''}${local ? '<button class="btn sm ghost" id="demoReset">♻️ รีเซ็ตข้อมูลเดโม</button>' : ''}</div>
      </details>
    </div>
    <div class="card"><h3>📊 จำนวนข้อมูล</h3>
      ${cnt ? `<div class="db-tiles" style="grid-template-columns:repeat(3,1fr)">${['levels', 'players', 'scores'].map(t => `<div class="db-tile"><div class="n">${fmt(cnt[t])}</div><div class="t">${t}</div></div>`).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">รวม <b>${fmt(total)}</b> แถว (ข้อกำหนด ≥ 10 แถว) · ผู้เล่นทั้งหมดเป็นข้อมูลสมมติ</p>` : '<div class="notice warn">โหลดไม่สำเร็จ</div>'}
      <div class="row" style="margin-top:14px"><button class="btn sm" id="runTests">🧪 รันทดสอบ CRUD อัตโนมัติ</button><span class="small muted">10 กรณี รวมกรณีข้อมูลผิด</span></div>
      <div id="testOut" style="margin-top:10px"></div>
    </div>
  </div>

  <h2 class="sec">🧩 ER Diagram</h2>
  <div class="er-wrap card" style="padding:10px">${erSvg()}</div>

  <h2 class="sec">📖 Data Dictionary</h2>
  <div class="card"><details><summary style="cursor:pointer;font-weight:700">แสดง/ซ่อน Data Dictionary ทั้ง 3 ตาราง</summary><div style="margin-top:12px">${ddHtml()}</div></details></div>

  <h2 class="sec">🔎 ข้อมูลในตาราง</h2>
  <div class="card"><div class="seg" id="tblSeg">${['levels', 'players', 'scores', 'v_leaderboard', 'v_player_stats'].map(t => `<button data-t="${t}">${t}</button>`).join('')}</div>
    <div id="tblOut" class="scroll-x" style="margin-top:10px;max-height:460px;overflow:auto"></div></div>`;
  $$('#tblSeg button').forEach(b => b.onclick = () => { dbTab = b.dataset.t; showTable(); });
  showTable();
  $('#runTests').onclick = runTests;
  $('#cfgSave').onclick = () => {
    const url = $('#cfgUrl').value.trim().replace(/\/+$/, ''), key = $('#cfgKey').value.trim();
    if (!/^https:\/\/.+/.test(url) || !key) return toast('กรุณากรอก Project URL (https://…) และ Publishable key', 'err');
    if (keyKind(key) === 'secret') return toast('นี่คือ Secret key ห้ามใช้ในหน้าเว็บ ให้ใช้ Publishable key', 'err', '⛔');
    store.set('eea_server_override', { url, key }); location.reload();
  };
  if ($('#cfgClear')) $('#cfgClear').onclick = () => { store.del('eea_server_override'); location.reload(); };
  if ($('#demoReset')) $('#demoReset').onclick = () => { App.db.reset(); setPlayer(null); toast('รีเซ็ตข้อมูลเดโมแล้ว'); loadDatabase(); };
}
async function showTable() {
  $$('#tblSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === dbTab));
  const out = $('#tblOut'); out.innerHTML = '<span class="spinner"></span>';
  try {
    const rows = await App.db.table(dbTab, 60);
    if (!rows.length) { out.innerHTML = '<p class="muted">ไม่มีข้อมูล</p>'; return; }
    const cols = Object.keys(rows[0]);
    out.innerHTML = `<p class="small muted" style="margin:0 0 6px">แสดง ${rows.length} แถว</p><table class="data"><thead><tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => { let v = r[c]; if (v && /_at$/.test(c)) v = fmtDate(v); return `<td>${v === null ? '<span class="muted">null</span>' : esc(v)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  } catch (e) { out.innerHTML = `<div class="notice warn">⚠️ ${esc(e.message)}</div>`; }
}

// ---------------- ทดสอบ CRUD ผ่าน API 10 กรณี ----------------
async function runTests() {
  const out = $('#testOut'), btn = $('#runTests'), db = App.db; btn.disabled = true;
  const rows = [], u = 'test_' + Math.random().toString(36).slice(2, 8); let pid = null;
  const render = () => { out.innerHTML = `<table class="data"><thead><tr><th>#</th><th>กรณีทดสอบ</th><th>ผลที่ได้</th><th>ผล</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td style="white-space:normal">${r.n}</td><td style="white-space:normal;max-width:280px">${esc(r.a)}</td><td class="${r.ok ? 'tc-pass' : 'tc-fail'}">${r.ok === null ? '<span class="spinner"></span>' : r.ok ? 'PASS ✅' : 'FAIL ❌'}</td></tr>`).join('')}</tbody></table>`; };
  const t = async (n, fn, expectFail = false) => {
    const r = { n, a: '…', ok: null }; rows.push(r); render();
    try { r.a = await fn(); r.ok = !expectFail; } catch (e) { r.a = e.message; r.ok = expectFail; }
    render();
  };
  await t('[R] อ่านตาราง levels', async () => { const l = await db.levels(); if (l.length < 3) throw new Error('ด่านไม่ครบ'); return l.length + ' ด่าน'; });
  await t('[C] เพิ่มผู้เล่น (POST players)', async () => { const p = await db.createPlayer({ username: u, display_name: 'ผู้ทดสอบอัตโนมัติ', avatar: '🤖' }); pid = p.player_id; return `@${p.username} player_id = ${p.player_id}`; });
  await t('[R] ค้นหาผู้เล่นที่เพิ่ม (GET players)', async () => { const r = await db.findPlayer(u); if (r.length !== 1) throw new Error('ไม่พบ'); return 'พบ ' + r[0].display_name; });
  await t('[U] แก้ไขชื่อที่แสดง (PATCH players)', async () => { const p = await db.updatePlayer(pid, { display_name: 'ผู้ทดสอบ (แก้ไขแล้ว)' }); if (p.display_name !== 'ผู้ทดสอบ (แก้ไขแล้ว)') throw new Error('ชื่อไม่เปลี่ยน'); return p.display_name; });
  await t('[C] บันทึกผลการเล่น (POST scores)', async () => { const L = (await db.levels())[0]; const s = await db.addScore({ player_id: pid, level_id: L.level_id, score: 9670, coins: 40, hearts_left: 3, time_used_sec: 58.5, is_cleared: true }); return `score_id = ${s.score_id}, score = ${s.score}`; });
  await t('[R] ผู้ทดสอบปรากฏใน v_leaderboard', async () => { const lb = await db.leaderboard(App.levels[0]?.slug || 'meadow', 500), me = lb.find(x => x.player_id === pid); if (!me) throw new Error('ไม่พบในอันดับ'); return `อันดับ #${me.rank} จาก ${lb.length} คน`; });
  await t('ข้อมูลผิด: username ซ้ำ (ต้องถูกปฏิเสธ)', () => db.createPlayer({ username: u, display_name: 'ซ้ำ' }), true);
  await t('ข้อมูลผิด: hearts_left = 5 (ต้องถูกปฏิเสธ)', async () => { const L = (await db.levels())[0]; return db.addScore({ player_id: pid, level_id: L.level_id, score: 100, coins: 1, hearts_left: 5, time_used_sec: 30, is_cleared: false }); }, true);
  await t('สิทธิ์: แก้ไขตาราง levels (ต้องถูกปฏิเสธ)', async () => { const r = await db.updateLevel(App.levels[0]?.level_id || 1, { difficulty: 5 }); if (!r || !r.length) throw new Error('ไม่มีแถวถูกแก้ (ถูกปฏิเสธโดย RLS)'); return 'แก้ไขได้'; }, true);
  await t('[D] ลบผู้เล่น (DELETE players) และผลการเล่นถูกลบตาม', async () => { await db.deletePlayer(pid); const h = await db.history(pid); if (h.length) throw new Error('ผลการเล่นยังเหลือ ' + h.length); return 'ลบแล้ว ผลการเล่นเหลือ 0 แถว'; });
  const pass = rows.filter(r => r.ok).length;
  out.insertAdjacentHTML('beforeend', `<div class="notice ${pass === rows.length ? 'ok' : 'warn'}" style="margin-top:10px">${pass === rows.length ? '🎉' : '⚠️'} <div>ผ่าน <b>${pass}/${rows.length}</b> กรณี · ${new Date().toLocaleString('th-TH')} · ${db.mode === 'supabase' ? 'Supabase ' + esc(db.host) : 'โหมดเดโม'} · ข้อมูลทดสอบถูกลบแล้ว</div></div>`);
  btn.disabled = false;
}

// =====================================================================
//  เริ่มต้นระบบ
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
  $('#connChip').onclick = () => go('database');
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
