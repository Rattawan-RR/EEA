/* =====================================================================
   Bubble Rescue — core.js
   ยูทิลิตี้พื้นฐาน, ระบบเสียง (Web Audio), เอฟเฟกต์ฉากหลัง และตัวเชื่อมต่อฐานข้อมูล
   ฐานข้อมูล 3 ตาราง: levels · players · scores (+ View: v_leaderboard, v_player_stats)
   ===================================================================== */
'use strict';

// =====================================================================
//  1. ฟังก์ชันช่วยเหลือทั่วไป (DOM, Format, LocalStorage)
// =====================================================================
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function esc(value) {
  const escapeMap = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };
  return String(value ?? '').replace(/[&<>"']/g, ch => escapeMap[ch]);
}

const fmt = num => Number(num || 0).toLocaleString('th-TH');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (start, end, t) => start + (end - start) * t;

function timeAgo(timestamp) {
  const seconds = (Date.now() - new Date(timestamp).getTime()) / 1000;
  if (seconds < 60) return 'เมื่อสักครู่';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' นาทีที่แล้ว';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' ชั่วโมงที่แล้ว';
  if (seconds < 86400 * 30) return Math.floor(seconds / 86400) + ' วันที่แล้ว';
  return new Date(timestamp).toLocaleDateString('th-TH');
}

function fmtDate(timestamp) {
  if (!timestamp) return '-';
  return new Date(timestamp).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

const store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch { }
  },
  del(key) {
    try {
      localStorage.removeItem(key);
    } catch { }
  }
};

// =====================================================================
//  2. ระบบเสียงสังเคราะห์ (Web Audio API — ไม่ต้องโหลดไฟล์เสียง)
// =====================================================================
const Sound = {
  ctx: null,
  muted: store.get('eea_muted', false),

  ensure() {
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      } catch { }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  },

  tone(freq, duration, type = 'sine', volume = 0.12, slide = 0, delay = 0) {
    if (this.muted || !this.ctx) return;

    const ctx = this.ctx;
    const startTime = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (slide) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, freq + slide),
        startTime + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain).connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  },

  play(name) {
    switch (name) {
      case 'flap':
        this.tone(520, 0.09, 'triangle', 0.08, 260);
        break;
      case 'jump':
        this.tone(380, 0.16, 'square', 0.05, 420);
        break;
      case 'coin':
        this.tone(988, 0.07, 'square', 0.05);
        this.tone(1319, 0.14, 'square', 0.05, 0, 0.06);
        break;
      case 'gem':
        [1047, 1319, 1568, 2093].forEach((freq, idx) => {
          this.tone(freq, 0.12, 'triangle', 0.07, 0, idx * 0.06);
        });
        break;
      case 'point':
        this.tone(880, 0.08, 'sine', 0.07);
        this.tone(1175, 0.12, 'sine', 0.06, 0, 0.07);
        break;
      case 'stomp':
        this.tone(220, 0.14, 'square', 0.07, -120);
        break;
      case 'spring':
        this.tone(300, 0.3, 'triangle', 0.08, 900);
        break;
      case 'hit':
        this.tone(180, 0.28, 'sawtooth', 0.08, -120);
        break;
      case 'over':
        [523, 392, 330, 262].forEach((freq, idx) => {
          this.tone(freq, 0.2, 'triangle', 0.08, 0, idx * 0.14);
        });
        break;
      case 'win':
        [523, 659, 784, 1047, 784, 1047].forEach((freq, idx) => {
          this.tone(freq, 0.18, 'square', 0.05, 0, idx * 0.11);
        });
        break;
      case 'click':
        this.tone(660, 0.05, 'sine', 0.05);
        break;
      case 'save':
        [784, 988, 1175, 1568].forEach((freq, idx) => {
          this.tone(freq, 0.16, 'sine', 0.07, 0, idx * 0.08);
        });
        break;
    }
  },

  toggle() {
    this.muted = !this.muted;
    store.set('eea_muted', this.muted);
    return this.muted;
  }
};

// =====================================================================
//  3. เอฟเฟกต์กลีบซากุระลอยในฉากหลัง
// =====================================================================
const Petals = {
  init() {
    const canvas = $('#petals');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let width = 0;
    let height = 0;
    const petals = [];

    const resize = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    addEventListener('resize', resize);

    const petalCount = innerWidth < 700 ? 16 : 30;
    for (let i = 0; i < petalCount; i++) {
      petals.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 5 + Math.random() * 7,
        vy: 18 + Math.random() * 28,
        vx: 8 + Math.random() * 18,
        rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 2,
        wave: Math.random() * 6
      });
    }

    let lastTime = performance.now();
    const loop = now => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      ctx.clearRect(0, 0, width, height);

      if (!document.body.classList.contains('playing')) {
        for (const p of petals) {
          p.y += p.vy * dt;
          p.wave += dt * 1.3;
          p.x += (p.vx + Math.sin(p.wave) * 14) * dt;
          p.rot += p.vr * dt;

          if (p.y > height + 20) {
            p.y = -20;
            p.x = Math.random() * width - 100;
          }
          if (p.x > width + 20) {
            p.x = -20;
          }

          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.6 + 0.4 * Math.sin(p.wave * 2));

          ctx.fillStyle = 'rgba(255, 170, 200, 0.75)';
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 220, 232, 0.9)';
          ctx.beginPath();
          ctx.ellipse(-p.size * 0.25, -p.size * 0.1, p.size * 0.45, p.size * 0.25, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
  }
};

// =====================================================================
//  4. การตั้งค่าการเชื่อมต่อและแปลงรหัสข้อผิดพลาด PostgreSQL
// =====================================================================
const CONFIG = (() => {
  const fileConfig = window.EEA_CONFIG || {};
  const override = store.get('eea_server_override', null);
  const url = ((override && override.url) || fileConfig.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = ((override && override.key) || fileConfig.SUPABASE_KEY || '').trim();
  return { url, key, fromOverride: !!(override && override.url) };
})();

function keyKind(key) {
  if (!key) return 'none';
  if (key.startsWith('sb_publishable_')) return 'publishable';
  if (key.startsWith('sb_secret_')) return 'secret';
  if (key.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role === 'anon') return 'anon';
      if (payload.role === 'service_role') return 'secret';
      return 'unknown';
    } catch {
      return 'unknown';
    }
  }
  return 'unknown';
}

const DB_ERR = {
  '23505': 'ข้อมูลซ้ำ (UNIQUE) เช่น ชื่อผู้ใช้นี้มีอยู่แล้ว',
  '23514': 'ข้อมูลไม่ผ่านเงื่อนไข (CHECK)',
  '23503': 'อ้างอิงข้อมูลที่ไม่มีอยู่จริง (FOREIGN KEY)',
  '23502': 'กรอกข้อมูลไม่ครบ (NOT NULL)',
  '22001': 'ข้อความยาวเกินกำหนด',
  '42501': 'ไม่มีสิทธิ์ทำรายการนี้'
};

function dbError(code, message) {
  const prefix = DB_ERR[code] ? DB_ERR[code] + ' — ' : '';
  const err = new Error(prefix + message);
  err.code = code;
  return err;
}

// =====================================================================
//  5. ตัวเชื่อมต่อฐานข้อมูล 1 : SupabaseBackend (PostgreSQL ผ่าน REST API)
//     GET = อ่าน | POST = เพิ่ม | PATCH = แก้ไข | DELETE = ลบ
// =====================================================================
const TABLE_ORDER = {
  levels: 'level_no',
  players: 'player_id',
  scores: 'score_id.desc',
  v_leaderboard: 'level_no,rank',
  v_player_stats: 'total_score.desc'
};

class SupabaseBackend {
  constructor(url, key) {
    this.mode = 'supabase';
    this.url = url;
    this.key = key;
    this.host = url.replace(/^https?:\/\//, '');
  }

  async req(method, path, body, prefer) {
    const headers = {
      apikey: this.key,
      'Content-Type': 'application/json'
    };
    if (this.key.startsWith('eyJ')) {
      headers.Authorization = 'Bearer ' + this.key;
    }
    if (prefer) {
      headers.Prefer = prefer;
    }

    let response;
    try {
      response = await fetch(`${this.url}/rest/v1/${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined
      });
    } catch (err) {
      throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ (' + err.message + ')');
    }

    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }

    if (!response.ok) {
      const msg = (data && (data.message || data.hint)) || ('HTTP ' + response.status);
      throw dbError(data && data.code, msg);
    }
    return { data, range: response.headers.get('content-range') };
  }

  async get(path) {
    const res = await this.req('GET', path);
    return res.data;
  }

  async init() { }

  levels() {
    return this.get('levels?select=*&order=level_no');
  }

  async counts() {
    const out = {};
    const tables = [['levels', 'level_id'], ['players', 'player_id'], ['scores', 'score_id']];
    for (const [table, pk] of tables) {
      const res = await this.req('GET', `${table}?select=${pk}&limit=1`, null, 'count=exact');
      out[table] = Number((res.range || '').split('/')[1]) || 0;
    }
    return out;
  }

  leaderboard(slug, limit = 10) {
    return this.get(
      `v_leaderboard?select=*&level_slug=eq.${encodeURIComponent(slug)}&order=rank,player_id&limit=${limit}`
    );
  }

  playerStats() {
    return this.get('v_player_stats?select=*&order=total_score.desc,player_id');
  }

  history(playerId, limit = 20) {
    return this.get(`scores?select=*&player_id=eq.${playerId}&order=played_at.desc&limit=${limit}`);
  }

  findPlayer(username) {
    return this.get(`players?select=*&username=eq.${encodeURIComponent(username)}`);
  }

  async createPlayer(fields) {
    const res = await this.req('POST', 'players', fields, 'return=representation');
    return res.data[0];
  }

  async updatePlayer(playerId, fields) {
    const res = await this.req('PATCH', `players?player_id=eq.${playerId}`, fields, 'return=representation');
    if (!res.data.length) throw new Error('ไม่พบผู้เล่นนี้');
    return res.data[0];
  }

  async deletePlayer(playerId) {
    const res = await this.req('DELETE', `players?player_id=eq.${playerId}`, null, 'return=representation');
    if (!res.data.length) throw new Error('ไม่พบผู้เล่นนี้');
    return res.data[0];
  }

  async addScore(row) {
    const res = await this.req('POST', 'scores', row, 'return=representation');
    return res.data[0];
  }

  async updateLevel(levelId, fields) {
    const res = await this.req('PATCH', `levels?level_id=eq.${levelId}`, fields, 'return=representation');
    return res.data;
  }

  table(name, limit = 50) {
    return this.get(`${name}?select=*&order=${TABLE_ORDER[name]}&limit=${limit}`);
  }
}

// =====================================================================
//  6. ตัวเชื่อมต่อฐานข้อมูล 2 : LocalBackend (โหมดเดโมในเครื่องเมื่อยังไม่ต่อ Supabase)
//     จำลองตาราง View และเงื่อนไข Constraint เหมือน PostgreSQL จริง
// =====================================================================
class LocalBackend {
  constructor() {
    this.mode = 'local';
    this.host = 'เบราว์เซอร์เครื่องนี้';
    this.KEY = 'eea_bubble_simple_v4';
  }

  async init() {
    const saved = store.get(this.KEY, null);
    if (saved && saved.v === 4) {
      this.db = saved;
    } else {
      this.reset();
    }
  }

  reset() {
    const seed = window.EEA_SEED || { levels: [], players: [], scores: [] };
    const now = Date.now();
    const HOUR_MS = 3600 * 1000;
    const db = {
      v: 4,
      seq: { levels: 0, players: 0, scores: 0 },
      levels: [],
      players: [],
      scores: []
    };

    for (const lvl of seed.levels) {
      db.levels.push({ level_id: ++db.seq.levels, ...lvl });
    }

    for (const player of seed.players) {
      db.players.push({
        player_id: ++db.seq.players,
        username: player.username,
        display_name: player.display_name,
        created_at: new Date(now - player.created_hours_ago * HOUR_MS).toISOString()
      });
    }

    for (const item of seed.scores) {
      const playerObj = db.players.find(p => p.username === item.username);
      const levelObj = db.levels.find(l => l.slug === item.level);
      if (!playerObj || !levelObj) continue;

      db.scores.push({
        score_id: ++db.seq.scores,
        player_id: playerObj.player_id,
        level_id: levelObj.level_id,
        score: item.score,
        coins: item.coins,
        hearts_left: item.hearts_left,
        time_used_sec: item.time_used_sec,
        is_cleared: item.is_cleared,
        played_at: new Date(now - item.hours_ago * HOUR_MS).toISOString()
      });
    }

    this.db = db;
    this.save();
  }

  save() {
    store.set(this.KEY, this.db);
  }

  async run(fn) {
    await sleep(20 + Math.random() * 40);
    return JSON.parse(JSON.stringify(fn()));
  }

  // ---- View จำลอง ----
  _leader(levelId) {
    const db = this.db;
    const level = db.levels.find(l => l.level_id === levelId);
    const bestByPlayer = new Map();

    for (const scoreRow of db.scores.filter(s => s.level_id === levelId)) {
      const prev = bestByPlayer.get(scoreRow.player_id) || { best: -1, plays: 0, cleared: false };
      bestByPlayer.set(scoreRow.player_id, {
        best: Math.max(prev.best, scoreRow.score),
        plays: prev.plays + 1,
        cleared: prev.cleared || scoreRow.is_cleared
      });
    }

    const rows = [...bestByPlayer]
      .map(([playerId, summary]) => {
        const player = db.players.find(p => p.player_id === playerId);
        return {
          level_id: level.level_id,
          level_slug: level.slug,
          level_no: level.level_no,
          level_name: level.name_th,
          player_id: playerId,
          username: player.username,
          display_name: player.display_name,
          best_score: summary.best,
          plays: summary.plays,
          cleared: summary.cleared
        };
      })
      .sort((a, b) => b.best_score - a.best_score || a.player_id - b.player_id);

    rows.forEach((row, idx) => {
      row.rank = (idx > 0 && row.best_score === rows[idx - 1].best_score)
        ? rows[idx - 1].rank
        : idx + 1;
    });
    return rows;
  }

  _stats() {
    const db = this.db;
    return db.players
      .map(player => {
        const playerScores = db.scores.filter(s => s.player_id === player.player_id);
        return {
          player_id: player.player_id,
          username: player.username,
          display_name: player.display_name,
          created_at: player.created_at,
          games_played: playerScores.length,
          total_score: playerScores.reduce((sum, s) => sum + s.score, 0),
          best_score: playerScores.length ? Math.max(...playerScores.map(s => s.score)) : 0,
          levels_cleared: new Set(playerScores.filter(s => s.is_cleared).map(s => s.level_id)).size,
          last_played_at: playerScores.length ? playerScores.map(s => s.played_at).sort().pop() : null
        };
      })
      .sort((a, b) => b.total_score - a.total_score || a.player_id - b.player_id);
  }

  // ---- ตรวจสอบเงื่อนไข CHECK / UNIQUE / FOREIGN KEY ----
  _checkPlayer(player) {
    if (!/^[a-z0-9_]{3,20}$/.test(player.username || '')) {
      throw dbError('23514', 'new row for relation "players" violates check constraint "players_username_check"');
    }
    if (!String(player.display_name || '').trim()) {
      throw dbError('23514', 'new row for relation "players" violates check constraint "players_display_name_check"');
    }
    if ([...String(player.display_name)].length > 40) {
      throw dbError('22001', 'value too long for type character varying(40)');
    }
  }

  _checkScore(scoreRow) {
    const db = this.db;
    const failCheck = constraint => {
      throw dbError('23514', `new row for relation "scores" violates check constraint "${constraint}"`);
    };

    if (!db.players.some(p => p.player_id === scoreRow.player_id)) {
      throw dbError('23503', 'insert or update on table "scores" violates foreign key constraint "scores_player_id_fkey"');
    }
    if (!db.levels.some(l => l.level_id === scoreRow.level_id)) {
      throw dbError('23503', 'insert or update on table "scores" violates foreign key constraint "scores_level_id_fkey"');
    }
    if (!(Number.isInteger(scoreRow.score) && scoreRow.score >= 0 && scoreRow.score <= 20000)) {
      failCheck('scores_score_check');
    }
    if (!(scoreRow.coins >= 0 && scoreRow.coins <= 100)) {
      failCheck('scores_coins_check');
    }
    if (!(scoreRow.hearts_left >= 0 && scoreRow.hearts_left <= 3)) {
      failCheck('scores_hearts_left_check');
    }
    if (!(scoreRow.time_used_sec > 0 && scoreRow.time_used_sec <= 600)) {
      failCheck('scores_time_used_sec_check');
    }
    if (scoreRow.is_cleared && scoreRow.hearts_left < 1) {
      failCheck('chk_cleared_has_heart');
    }
  }

  // ---- API เดียวกันกับ SupabaseBackend ----
  levels() {
    return this.run(() => [...this.db.levels].sort((a, b) => a.level_no - b.level_no));
  }

  counts() {
    return this.run(() => ({
      levels: this.db.levels.length,
      players: this.db.players.length,
      scores: this.db.scores.length
    }));
  }

  leaderboard(slug, limit = 10) {
    return this.run(() => {
      const level = this.db.levels.find(l => l.slug === slug);
      return level ? this._leader(level.level_id).slice(0, limit) : [];
    });
  }

  playerStats() {
    return this.run(() => this._stats());
  }

  history(playerId, limit = 20) {
    return this.run(() =>
      this.db.scores
        .filter(s => s.player_id === playerId)
        .sort((a, b) => b.played_at.localeCompare(a.played_at))
        .slice(0, limit)
    );
  }

  findPlayer(username) {
    return this.run(() => this.db.players.filter(p => p.username === username));
  }

  createPlayer(fields) {
    return this.run(() => {
      const player = {
        username: fields.username,
        display_name: String(fields.display_name ?? '').trim()
      };
      this._checkPlayer(player);
      if (this.db.players.some(p => p.username === player.username)) {
        throw dbError('23505', 'duplicate key value violates unique constraint "players_username_key"');
      }

      const row = {
        player_id: ++this.db.seq.players,
        ...player,
        created_at: new Date().toISOString()
      };
      this.db.players.push(row);
      this.save();
      return row;
    });
  }

  updatePlayer(playerId, fields) {
    return this.run(() => {
      if (Object.keys(fields).some(key => key !== 'display_name')) {
        throw dbError('42501', 'permission denied for table players');
      }
      const player = this.db.players.find(p => p.player_id === playerId);
      if (!player) throw new Error('ไม่พบผู้เล่นนี้');

      const next = { ...player, display_name: String(fields.display_name ?? '').trim() };
      this._checkPlayer(next);
      player.display_name = next.display_name;
      this.save();
      return player;
    });
  }

  deletePlayer(playerId) {
    return this.run(() => {
      const player = this.db.players.find(p => p.player_id === playerId);
      if (!player) throw new Error('ไม่พบผู้เล่นนี้');

      this.db.players = this.db.players.filter(p => p.player_id !== playerId);
      this.db.scores = this.db.scores.filter(s => s.player_id !== playerId); // ON DELETE CASCADE
      this.save();
      return player;
    });
  }

  addScore(row) {
    return this.run(() => {
      const scoreRow = { coins: 0, hearts_left: 0, is_cleared: false, ...row };
      this._checkScore(scoreRow);

      const savedRow = {
        score_id: ++this.db.seq.scores,
        ...scoreRow,
        played_at: new Date().toISOString()
      };
      this.db.scores.push(savedRow);
      this.save();
      return savedRow;
    });
  }

  updateLevel() {
    return this.run(() => {
      throw dbError('42501', 'permission denied for table levels');
    });
  }

  table(name, limit = 50) {
    return this.run(() => {
      const getters = {
        levels: () => [...this.db.levels].sort((a, b) => a.level_no - b.level_no),
        players: () => [...this.db.players],
        scores: () => [...this.db.scores].reverse(),
        v_leaderboard: () => [...this.db.levels]
          .sort((a, b) => a.level_no - b.level_no)
          .flatMap(l => this._leader(l.level_id)),
        v_player_stats: () => this._stats()
      };
      return getters[name]().slice(0, limit);
    });
  }
}

/** เลือกตัวเชื่อมต่อฐานข้อมูล (Supabase หรือโหมดเดโม) */
function createBackend() {
  if (CONFIG.url && CONFIG.key) {
    if (keyKind(CONFIG.key) === 'secret') {
      return { blocked: 'secret' };
    }
    return new SupabaseBackend(CONFIG.url, CONFIG.key);
  }
  return new LocalBackend();
}
