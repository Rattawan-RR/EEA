/* =====================================================================
   Bubble Rescue — core.js : ยูทิลิตี้ เสียง พื้นหลัง และการเชื่อมต่อฐานข้อมูล
   ฐานข้อมูล 3 ตาราง: levels · players · scores (+ View v_leaderboard, v_player_stats)
   ===================================================================== */
'use strict';

// ---------- ยูทิลิตี้ ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n || 0).toLocaleString('th-TH');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function timeAgo(ts) {
  const d = (Date.now() - new Date(ts).getTime()) / 1000;
  if (d < 60) return 'เมื่อสักครู่';
  if (d < 3600) return Math.floor(d / 60) + ' นาทีที่แล้ว';
  if (d < 86400) return Math.floor(d / 3600) + ' ชั่วโมงที่แล้ว';
  if (d < 86400 * 30) return Math.floor(d / 86400) + ' วันที่แล้ว';
  return new Date(ts).toLocaleDateString('th-TH');
}
const fmtDate = ts => ts ? new Date(ts).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};

// ---------- เสียง (สังเคราะห์ด้วย Web Audio ไม่ใช้ไฟล์) ----------
const Sound = {
  ctx: null, muted: store.get('eea_muted', false),
  ensure() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
  tone(freq, dur, type = 'sine', vol = .12, slide = 0, delay = 0) {
    if (this.muted || !this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02);
  },
  play(name) {
    switch (name) {
      case 'flap': this.tone(520, .09, 'triangle', .08, 260); break;
      case 'jump': this.tone(380, .16, 'square', .05, 420); break;
      case 'coin': this.tone(988, .07, 'square', .05); this.tone(1319, .14, 'square', .05, 0, .06); break;
      case 'gem': [1047, 1319, 1568, 2093].forEach((f, i) => this.tone(f, .12, 'triangle', .07, 0, i * .06)); break;
      case 'point': this.tone(880, .08, 'sine', .07); this.tone(1175, .12, 'sine', .06, 0, .07); break;
      case 'stomp': this.tone(220, .14, 'square', .07, -120); break;
      case 'spring': this.tone(300, .3, 'triangle', .08, 900); break;
      case 'hit': this.tone(180, .28, 'sawtooth', .08, -120); break;
      case 'over': [523, 392, 330, 262].forEach((f, i) => this.tone(f, .2, 'triangle', .08, 0, i * .14)); break;
      case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, .18, 'square', .05, 0, i * .11)); break;
      case 'click': this.tone(660, .05, 'sine', .05); break;
      case 'save': [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .16, 'sine', .07, 0, i * .08)); break;
    }
  },
  toggle() { this.muted = !this.muted; store.set('eea_muted', this.muted); return this.muted; }
};

// ---------- กลีบซากุระลอยในพื้นหลัง ----------
const Petals = {
  init() {
    const cv = $('#petals'); if (!cv) return; const ctx = cv.getContext('2d');
    let W, H, dpr; const ps = [];
    const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    resize(); addEventListener('resize', resize);
    const N = innerWidth < 700 ? 16 : 30;
    for (let i = 0; i < N; i++) ps.push({ x: Math.random() * W, y: Math.random() * H, s: 5 + Math.random() * 7, vy: 18 + Math.random() * 28, vx: 8 + Math.random() * 18, r: Math.random() * 6, vr: (Math.random() - .5) * 2, w: Math.random() * 6 });
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, W, H);
      if (!document.body.classList.contains('playing')) for (const p of ps) {
        p.y += p.vy * dt; p.x += (p.vx + Math.sin(p.w += dt * 1.3) * 14) * dt; p.r += p.vr * dt;
        if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W - 100; } if (p.x > W + 20) p.x = -20;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, .6 + .4 * Math.sin(p.w * 2));
        ctx.fillStyle = 'rgba(255,170,200,.75)'; ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * .62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,232,.9)'; ctx.beginPath(); ctx.ellipse(-p.s * .25, -p.s * .1, p.s * .45, p.s * .25, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
};


// ---------- การตั้งค่าเซิร์ฟเวอร์ (config.js หรือกรอกในหน้า "ฐานข้อมูล") ----------
const CONFIG = (() => {
  const file = window.EEA_CONFIG || {};
  const over = store.get('eea_server_override', null);
  const url = ((over && over.url) || file.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = ((over && over.key) || file.SUPABASE_KEY || '').trim();
  return { url, key, fromOverride: !!(over && over.url) };
})();
function keyKind(key) {
  if (!key) return 'none';
  if (key.startsWith('sb_publishable_')) return 'publishable';
  if (key.startsWith('sb_secret_')) return 'secret';
  if (key.startsWith('eyJ')) {
    try { const p = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return p.role === 'anon' ? 'anon' : p.role === 'service_role' ? 'secret' : 'unknown'; } catch { return 'unknown'; }
  }
  return 'unknown';
}

// ---------- แปลงข้อผิดพลาดของ PostgreSQL เป็นข้อความภาษาไทย ----------
const DB_ERR = {
  '23505': 'ข้อมูลซ้ำ (UNIQUE) เช่น ชื่อผู้ใช้นี้มีอยู่แล้ว',
  '23514': 'ข้อมูลไม่ผ่านเงื่อนไข (CHECK)',
  '23503': 'อ้างอิงข้อมูลที่ไม่มีอยู่จริง (FOREIGN KEY)',
  '23502': 'กรอกข้อมูลไม่ครบ (NOT NULL)',
  '22001': 'ข้อความยาวเกินกำหนด',
  '42501': 'ไม่มีสิทธิ์ทำรายการนี้',
};
function dbError(code, message) {
  const e = new Error((DB_ERR[code] ? DB_ERR[code] + ' — ' : '') + message);
  e.code = code; return e;
}

// =====================================================================
//  ตัวเชื่อมต่อ 1 : Supabase (PostgreSQL) ผ่าน REST API — ใช้ fetch ธรรมดา
//  GET = อ่าน · POST = เพิ่ม · PATCH = แก้ไข · DELETE = ลบ
// =====================================================================
const TABLE_ORDER = { levels: 'level_no', players: 'player_id', scores: 'score_id.desc', v_leaderboard: 'level_no,rank', v_player_stats: 'total_score.desc' };
class SupabaseBackend {
  constructor(url, key) { this.mode = 'supabase'; this.url = url; this.key = key; this.host = url.replace(/^https?:\/\//, ''); }
  async req(method, path, body, prefer) {
    const headers = { apikey: this.key, 'Content-Type': 'application/json' };
    if (this.key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + this.key; // anon key แบบเก่า
    if (prefer) headers.Prefer = prefer;
    let res;
    try { res = await fetch(`${this.url}/rest/v1/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }); }
    catch (e) { throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (' + e.message + ')'); }
    const txt = await res.text(); let data = null; try { data = txt ? JSON.parse(txt) : null; } catch { data = txt; }
    if (!res.ok) throw dbError(data && data.code, (data && (data.message || data.hint)) || 'HTTP ' + res.status);
    return { data, range: res.headers.get('content-range') };
  }
  async get(path) { return (await this.req('GET', path)).data; }
  async init() { }

  levels() { return this.get('levels?select=*&order=level_no'); }
  async counts() {
    const out = {};
    for (const [t, pk] of [['levels', 'level_id'], ['players', 'player_id'], ['scores', 'score_id']]) {
      const r = await this.req('GET', `${t}?select=${pk}&limit=1`, null, 'count=exact');
      out[t] = Number((r.range || '').split('/')[1]) || 0;
    }
    return out;
  }
  leaderboard(slug, n = 10) { return this.get(`v_leaderboard?select=*&level_slug=eq.${encodeURIComponent(slug)}&order=rank,player_id&limit=${n}`); }
  playerStats() { return this.get('v_player_stats?select=*&order=total_score.desc,player_id'); }
  history(pid, n = 20) { return this.get(`scores?select=*&player_id=eq.${pid}&order=played_at.desc&limit=${n}`); }
  findPlayer(username) { return this.get(`players?select=*&username=eq.${encodeURIComponent(username)}`); }
  async createPlayer(f) { return (await this.req('POST', 'players', f, 'return=representation')).data[0]; }
  async updatePlayer(id, f) { const r = (await this.req('PATCH', `players?player_id=eq.${id}`, f, 'return=representation')).data; if (!r.length) throw new Error('ไม่พบผู้เล่นนี้'); return r[0]; }
  async deletePlayer(id) { const r = (await this.req('DELETE', `players?player_id=eq.${id}`, null, 'return=representation')).data; if (!r.length) throw new Error('ไม่พบผู้เล่นนี้'); return r[0]; }
  async addScore(row) { return (await this.req('POST', 'scores', row, 'return=representation')).data[0]; }
  async updateLevel(id, f) { return (await this.req('PATCH', `levels?level_id=eq.${id}`, f, 'return=representation')).data; }
  table(name, n = 50) { return this.get(`${name}?select=*&order=${TABLE_ORDER[name]}&limit=${n}`); }
}

// =====================================================================
//  ตัวเชื่อมต่อ 2 : โหมดเดโม — จำลองตารางเดียวกันในเบราว์เซอร์ (ยังไม่ได้ตั้งค่า Supabase)
//  ตรวจเงื่อนไขเหมือนในฐานข้อมูล แต่ข้อมูลอยู่ในเครื่องนี้เท่านั้น
// =====================================================================
class LocalBackend {
  constructor() { this.mode = 'local'; this.host = 'เบราว์เซอร์เครื่องนี้'; this.KEY = 'eea_bubble_simple_v3'; }
  async init() { const s = store.get(this.KEY, null); if (s && s.v === 3) this.db = s; else this.reset(); }
  reset() {
    const S = window.EEA_SEED, now = Date.now(), H = 3600e3;
    const db = { v: 3, seq: { levels: 0, players: 0, scores: 0 }, levels: [], players: [], scores: [] };
    for (const l of S.levels) db.levels.push({ level_id: ++db.seq.levels, ...l });
    for (const p of S.players) db.players.push({ player_id: ++db.seq.players, username: p.username, display_name: p.display_name, avatar: p.avatar, created_at: new Date(now - p.created_hours_ago * H).toISOString() });
    for (const s of S.scores) db.scores.push({ score_id: ++db.seq.scores, player_id: db.players.find(p => p.username === s.username).player_id, level_id: db.levels.find(l => l.slug === s.level).level_id,
      score: s.score, coins: s.coins, hearts_left: s.hearts_left, time_used_sec: s.time_used_sec, is_cleared: s.is_cleared, played_at: new Date(now - s.hours_ago * H).toISOString() });
    this.db = db; this.save();
  }
  save() { store.set(this.KEY, this.db); }
  async run(fn) { await sleep(20 + Math.random() * 40); return JSON.parse(JSON.stringify(fn())); }
  // ---- View ----
  _leader(levelId) {
    const d = this.db, L = d.levels.find(l => l.level_id === levelId), by = new Map();
    for (const s of d.scores.filter(s => s.level_id === levelId)) {
      const b = by.get(s.player_id) || { best: -1, plays: 0, cleared: false };
      by.set(s.player_id, { best: Math.max(b.best, s.score), plays: b.plays + 1, cleared: b.cleared || s.is_cleared });
    }
    const rows = [...by].map(([pid, b]) => { const p = d.players.find(x => x.player_id === pid); return { level_id: L.level_id, level_slug: L.slug, level_no: L.level_no, level_name: L.name_th, player_id: pid, username: p.username, display_name: p.display_name, avatar: p.avatar, best_score: b.best, plays: b.plays, cleared: b.cleared }; })
      .sort((a, b) => b.best_score - a.best_score || a.player_id - b.player_id);
    rows.forEach((r, i) => r.rank = i && r.best_score === rows[i - 1].best_score ? rows[i - 1].rank : i + 1);
    return rows;
  }
  _stats() {
    const d = this.db;
    return d.players.map(p => {
      const sc = d.scores.filter(s => s.player_id === p.player_id);
      return { player_id: p.player_id, username: p.username, display_name: p.display_name, avatar: p.avatar, created_at: p.created_at, games_played: sc.length,
        total_score: sc.reduce((a, s) => a + s.score, 0), best_score: sc.length ? Math.max(...sc.map(s => s.score)) : 0,
        levels_cleared: new Set(sc.filter(s => s.is_cleared).map(s => s.level_id)).size, last_played_at: sc.length ? sc.map(s => s.played_at).sort().pop() : null };
    }).sort((a, b) => b.total_score - a.total_score || a.player_id - b.player_id);
  }
  // ---- ตรวจเงื่อนไขเหมือน CHECK / UNIQUE / FOREIGN KEY ในฐานข้อมูล ----
  _checkPlayer(p) {
    if (!/^[a-z0-9_]{3,20}$/.test(p.username || '')) throw dbError('23514', 'new row for relation "players" violates check constraint "players_username_check"');
    if (!String(p.display_name || '').trim()) throw dbError('23514', 'new row for relation "players" violates check constraint "players_display_name_check"');
    if ([...String(p.display_name)].length > 40) throw dbError('22001', 'value too long for type character varying(40)');
  }
  _checkScore(s) {
    const d = this.db, bad = c => { throw dbError('23514', `new row for relation "scores" violates check constraint "${c}"`); };
    if (!d.players.some(p => p.player_id === s.player_id)) throw dbError('23503', 'insert or update on table "scores" violates foreign key constraint "scores_player_id_fkey"');
    if (!d.levels.some(l => l.level_id === s.level_id)) throw dbError('23503', 'insert or update on table "scores" violates foreign key constraint "scores_level_id_fkey"');
    if (!(Number.isInteger(s.score) && s.score >= 0 && s.score <= 20000)) bad('scores_score_check');
    if (!(s.coins >= 0 && s.coins <= 100)) bad('scores_coins_check');
    if (!(s.hearts_left >= 0 && s.hearts_left <= 3)) bad('scores_hearts_left_check');
    if (!(s.time_used_sec > 0 && s.time_used_sec <= 600)) bad('scores_time_used_sec_check');
    if (s.is_cleared && s.hearts_left < 1) bad('chk_cleared_has_heart');
  }
  // ---- API (ชื่อเดียวกับ SupabaseBackend) ----
  levels() { return this.run(() => [...this.db.levels].sort((a, b) => a.level_no - b.level_no)); }
  counts() { return this.run(() => ({ levels: this.db.levels.length, players: this.db.players.length, scores: this.db.scores.length })); }
  leaderboard(slug, n = 10) { return this.run(() => { const L = this.db.levels.find(l => l.slug === slug); return L ? this._leader(L.level_id).slice(0, n) : []; }); }
  playerStats() { return this.run(() => this._stats()); }
  history(pid, n = 20) { return this.run(() => this.db.scores.filter(s => s.player_id === pid).sort((a, b) => b.played_at.localeCompare(a.played_at)).slice(0, n)); }
  findPlayer(username) { return this.run(() => this.db.players.filter(p => p.username === username)); }
  createPlayer(f) {
    return this.run(() => {
      const p = { username: f.username, display_name: String(f.display_name ?? '').trim(), avatar: f.avatar || '🦊' };
      this._checkPlayer(p);
      if (this.db.players.some(x => x.username === p.username)) throw dbError('23505', 'duplicate key value violates unique constraint "players_username_key"');
      const row = { player_id: ++this.db.seq.players, ...p, created_at: new Date().toISOString() };
      this.db.players.push(row); this.save(); return row;
    });
  }
  updatePlayer(id, f) {
    return this.run(() => {
      if (Object.keys(f).some(k => !['display_name', 'avatar'].includes(k))) throw dbError('42501', 'permission denied for table players');
      const p = this.db.players.find(x => x.player_id === id); if (!p) throw new Error('ไม่พบผู้เล่นนี้');
      const next = { ...p, ...f }; this._checkPlayer(next); Object.assign(p, f); this.save(); return p;
    });
  }
  deletePlayer(id) {
    return this.run(() => {
      const p = this.db.players.find(x => x.player_id === id); if (!p) throw new Error('ไม่พบผู้เล่นนี้');
      this.db.players = this.db.players.filter(x => x.player_id !== id);
      this.db.scores = this.db.scores.filter(s => s.player_id !== id); // ON DELETE CASCADE
      this.save(); return p;
    });
  }
  addScore(row) {
    return this.run(() => {
      const s = { coins: 0, hearts_left: 0, is_cleared: false, ...row }; this._checkScore(s);
      const r = { score_id: ++this.db.seq.scores, ...s, played_at: new Date().toISOString() };
      this.db.scores.push(r); this.save(); return r;
    });
  }
  updateLevel() { return this.run(() => { throw dbError('42501', 'permission denied for table levels'); }); }
  table(name, n = 50) {
    return this.run(() => ({
      levels: () => [...this.db.levels].sort((a, b) => a.level_no - b.level_no),
      players: () => [...this.db.players],
      scores: () => [...this.db.scores].reverse(),
      v_leaderboard: () => [...this.db.levels].sort((a, b) => a.level_no - b.level_no).flatMap(l => this._leader(l.level_id)),
      v_player_stats: () => this._stats(),
    })[name]().slice(0, n));
  }
}

function createBackend() {
  if (CONFIG.url && CONFIG.key) {
    if (keyKind(CONFIG.key) === 'secret') return { blocked: 'secret' };
    return new SupabaseBackend(CONFIG.url, CONFIG.key);
  }
  return new LocalBackend();
}
