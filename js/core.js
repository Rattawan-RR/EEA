/* =====================================================================
   Bubble Rescue — js/core.js
   หน้าที่ : ยูทิลิตี้พื้นฐาน, ระบบเสียง (Web Audio), วาดกลีบซากุระ, และตัวเชื่อมต่อฐานข้อมูล
   เชื่อมโยง :
     - รับค่าตั้งค่าจาก config.js (window.EEA_CONFIG) และข้อมูลจำลองจาก js/seed_data.js (window.EEA_SEED)
     - ถูกเรียกใช้งานโดย js/app.js (ผ่าน App.db, $, $$, esc, fmt, store, Sound, Petals, createBackend)
     - ถูกเรียกใช้งานโดย js/engine.js และ js/game_bubble.js (ผ่าน clamp, lerp, Sound)
   ฐานข้อมูล 3 ตาราง: levels · players · scores (+ View: v_leaderboard, v_player_stats)
   ===================================================================== */
'use strict';

// =====================================================================
//  1. ฟังก์ชันช่วยเหลือทั่วไป (ใช้ร่วมกันใน app.js, engine.js, game_bubble.js)
// =====================================================================
const $ = (selector, root = document) => root.querySelector(selector);           // เลือก Element แรกที่ตรงกับ CSS Selector
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]; // เลือก Element ทั้งหมดเป็น Array

function esc(value) {
  // แปลงอักขระพิเศษเป็น HTML Entity เพื่อป้องกัน XSS เวลาแสดงชื่อผู้เล่นที่รับมาจากผู้ใช้
  const escapeMap = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };
  return String(value ?? '').replace(/[&<>"']/g, ch => escapeMap[ch]);
}

const fmt = num => Number(num || 0).toLocaleString('th-TH');             // จัดรูปแบบตัวเลขใส่ลูกน้ำ (เช่น 9,880)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));     // หน่วงเวลาแบบ Promise (ใช้กับ async/await)
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));  // บีบค่าให้อยู่ในช่วง [min, max] (ใช้คุมกล้อง/ฟิสิกส์)
const lerp = (start, end, t) => start + (end - start) * t;               // คำนวณค่าระหว่างจุดเริ่มต้นกับปลายทาง (ใช้เลื่อนกล้องนุ่มๆ)

function timeAgo(timestamp) {
  // แปลงเวลาที่สร้างบัญชีเป็นผู้เล่นเป็นข้อความ "... นาที/ชั่วโมง/วันที่แล้ว" (ใช้ในตารางผู้เล่น app.js)
  const seconds = (Date.now() - new Date(timestamp).getTime()) / 1000;
  if (seconds < 60) return 'เมื่อสักครู่';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' นาทีที่แล้ว';
  if (seconds < 86400) return Math.floor(seconds / 3600) + ' ชั่วโมงที่แล้ว';
  if (seconds < 86400 * 30) return Math.floor(seconds / 86400) + ' วันที่แล้ว';
  return new Date(timestamp).toLocaleDateString('th-TH');
}

function fmtDate(timestamp) {
  // แปลงวันที่และเวลาสำหรับตารางประวัติการเล่นใน openHistory() (app.js)
  if (!timestamp) return '-';
  return new Date(timestamp).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

// ตัวจัดการ localStorage สำหรับจำผู้เล่นปัจจุบันและสถานะปิดเสียงข้ามการรีเฟรช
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
//  3. การตั้งค่าการเชื่อมต่อและแปลงรหัสข้อผิดพลาด PostgreSQL
// =====================================================================
// อ่านค่าเชื่อมต่อจาก config.js (window.EEA_CONFIG) หรือค่าทับชั่วคราวใน localStorage
const CONFIG = (() => {
  const fileConfig = window.EEA_CONFIG || {};
  const override = store.get('eea_server_override', null);
  const url = ((override && override.url) || fileConfig.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = ((override && override.key) || fileConfig.SUPABASE_KEY || '').trim();
  return { url, key, fromOverride: !!(override && override.url) };
})();

// ตรวจสอบชนิดของ API Key เพื่อป้องกันการนำ Secret Key มาวางไว้ฝั่งหน้าเว็บ
function keyKind(key) {
  if (!key) return 'none';
  if (key.startsWith('sb_publishable_')) return 'publishable'; // คีย์แบบใหม่ที่ปลอดภัยสำหรับหน้าเว็บ
  if (key.startsWith('sb_secret_')) return 'secret';           // คีย์ลับฝั่งเซิร์ฟเวอร์ (ห้ามใช้ในเบราว์เซอร์)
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

// ตารางแปลรหัส Error มาตรฐานของ PostgreSQL เป็นข้อความภาษาไทยให้ผู้ใช้เข้าใจง่าย
const DB_ERR = {
  '23505': 'ข้อมูลซ้ำ (UNIQUE) เช่น ชื่อผู้ใช้นี้มีอยู่แล้ว',
  '23514': 'ข้อมูลไม่ผ่านเงื่อนไข (CHECK)',
  '23503': 'อ้างอิงข้อมูลที่ไม่มีอยู่จริง (FOREIGN KEY)',
  '23502': 'กรอกข้อมูลไม่ครบ (NOT NULL)',
  '22001': 'ข้อความยาวเกินกำหนด',
  '42501': 'ไม่มีสิทธิ์ทำรายการนี้',
  'PGRST205': 'ยังไม่ได้สร้างตารางนี้ในฐานข้อมูล Supabase'
};

function dbError(code, message) {
  const prefix = DB_ERR[code] ? DB_ERR[code] + ' — ' : '';
  const err = new Error(prefix + message);
  err.code = code;
  return err;
}

// =====================================================================
//  5. ตัวเชื่อมต่อฐานข้อมูล 1 : SupabaseBackend (PostgreSQL ผ่าน REST API)
//     ถูกเลือกใช้โดย createBackend() -> App.db ใน js/app.js เมื่อมีค่าใน config.js
//     GET = อ่าน | POST = เพิ่ม | PATCH = แก้ไข | DELETE = ลบ
// =====================================================================
const TABLE_ORDER = {
  levels: 'level_no',
  players: 'player_id',
  scores: 'score_id.desc',
  chat_messages: 'message_id.desc',
  v_leaderboard: 'level_no,rank',
  v_player_stats: 'total_score.desc'
};

class SupabaseBackend {
  constructor(url, key) {
    this.mode = 'supabase';
    this.url = url;
    this.key = key;
    this.host = url.replace(/^https?:\/\//, ''); // แสดงบน #connChip มุมขวาบน
    this._rtClient = null;
  }

  getRealtimeClient() {
    if (this._rtClient) return this._rtClient;
    if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
      try {
        this._rtClient = window.supabase.createClient(this.url, this.key, {
          auth: { persistSession: false, autoRefreshToken: false }
        });
      } catch {
        this._rtClient = null;
      }
    }
    return this._rtClient;
  }

  // เมธอดกลางยิง HTTP Request ไปยัง Supabase PostgREST (/rest/v1/<path>)
  async req(method, path, body, prefer) {
    const headers = {
      apikey: this.key,
      'Content-Type': 'application/json'
    };
    if (this.key.startsWith('eyJ')) {
      headers.Authorization = 'Bearer ' + this.key;
    }
    if (prefer) {
      headers.Prefer = prefer; // เช่น return=representation (ขอแถวที่เพิ่งบันทึกกลับมา) หรือ count=exact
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

  // [READ] ดึงรายชื่อด่านทั้งหมด -> ใช้โดย ensureLevels() ใน app.js
  levels() {
    return this.get('levels?select=*&order=level_no');
  }

  // [READ] นับจำนวนแถวของ 3 ตาราง -> แสดงในการ์ดสถิติหน้าแรก loadHome() ใน app.js
  async counts() {
    const out = {};
    const tables = [['levels', 'level_id'], ['players', 'player_id'], ['scores', 'score_id']];
    for (const [table, pk] of tables) {
      const res = await this.req('GET', `${table}?select=${pk}&limit=1`, null, 'count=exact');
      out[table] = Number((res.range || '').split('/')[1]) || 0;
    }
    return out;
  }

  // [READ View] อ่านอันดับคะแนนสูงสุดรายด่านจาก v_leaderboard -> ใช้ในหน้าแรกและแถบข้างตอนเล่น
  leaderboard(slug, limit = 10) {
    return this.get(
      `v_leaderboard?select=*&level_slug=eq.${encodeURIComponent(slug)}&order=rank,player_id&limit=${limit}`
    );
  }

  // [READ View] อ่านสถิติรวมผู้เล่นจาก v_player_stats -> ใช้ในแท็บ "อันดับ" และ "ผู้เล่น"
  playerStats() {
    return this.get('v_player_stats?select=*&order=total_score.desc,player_id');
  }

  // [READ] ดูประวัติการเล่นของ playerId จากตาราง scores -> ใช้ใน openHistory() ของ app.js
  history(playerId, limit = 20) {
    return this.get(`scores?select=*&player_id=eq.${playerId}&order=played_at.desc&limit=${limit}`);
  }

  // [READ] ค้นหาผู้เล่นจาก username -> ใช้เช็กชื่อผู้เล่นเดิมตอนเปิดเว็บ boot()
  findPlayer(username) {
    return this.get(`players?select=*&username=eq.${encodeURIComponent(username)}`);
  }

  // [CREATE] เพิ่มผู้เล่นใหม่ลงตาราง players -> เรียกจากฟอร์มสมัครใน bindCreateForm()
  async createPlayer(fields) {
    const res = await this.req('POST', 'players', fields, 'return=representation');
    return res.data[0];
  }

  // [UPDATE] แก้ไขชื่อที่แสดงตาม player_id -> เรียกจากฟอร์มแก้ไขใน openEdit()
  async updatePlayer(playerId, fields) {
    const res = await this.req('PATCH', `players?player_id=eq.${playerId}`, fields, 'return=representation');
    if (!res.data.length) throw new Error('ไม่พบผู้เล่นนี้');
    return res.data[0];
  }

  // [DELETE] ลบผู้เล่นตาม player_id (ตาราง scores ลบตามอัตโนมัติด้วย ON DELETE CASCADE) -> เรียกจาก openDelete()
  async deletePlayer(playerId) {
    const res = await this.req('DELETE', `players?player_id=eq.${playerId}`, null, 'return=representation');
    if (!res.data.length) throw new Error('ไม่พบผู้เล่นนี้');
    return res.data[0];
  }

  // [CREATE] บันทึกผลการเล่นรอบนั้นลงตาราง scores -> เรียกจาก saveScore() หลังจบเกม
  async addScore(row) {
    const res = await this.req('POST', 'scores', row, 'return=representation');
    return res.data[0];
  }

  async updateLevel(levelId, fields) {
    const res = await this.req('PATCH', `levels?level_id=eq.${levelId}`, fields, 'return=representation');
    return res.data;
  }

  // [READ] ดึงข้อความแชตล่าสุดของห้องจากตาราง chat_messages (เรียงจากเก่า -> ใหม่)
  async chatMessages(room = 'global', limit = 60) {
    const rows = await this.get(
      `chat_messages?select=*&room=eq.${encodeURIComponent(room)}&order=message_id.desc&limit=${limit}`
    );
    return Array.isArray(rows) ? [...rows].reverse() : [];
  }

  // [READ] ดึงข้อความแชตใหม่ต่อจาก afterId สำหรับซิงก์อัตโนมัติ (Incremental Polling)
  chatMessagesSince(room = 'global', afterId = 0, limit = 50) {
    const minId = Number(afterId) || 0;
    return this.get(
      `chat_messages?select=*&room=eq.${encodeURIComponent(room)}&message_id=gt.${minId}&order=message_id.asc&limit=${limit}`
    );
  }

  // [CREATE] ส่งข้อความแชตใหม่ลงตาราง chat_messages
  async sendChatMessage(fields) {
    const payload = {
      player_id: fields.player_id ?? null,
      sender_name: fields.sender_name,
      sender_username: fields.sender_username ?? null,
      room: fields.room || 'global',
      message: fields.message
    };
    const res = await this.req('POST', 'chat_messages', payload, 'return=representation');
    return res.data[0];
  }

  // [REALTIME] รับข้อความใหม่แบบเรียลไทม์ผ่าน Supabase Realtime (Postgres Changes)
  subscribeChat(room, onInsert, onStatus) {
    const client = this.getRealtimeClient();
    if (!client) {
      onStatus?.('UNAVAILABLE');
      return () => { };
    }

    const channel = client
      .channel(`eea-chat-${room}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `room=eq.${room}`
        },
        payload => {
          if (payload && payload.new) {
            onInsert?.(payload.new);
          }
        }
      )
      .subscribe(status => {
        onStatus?.(status);
      });

    return () => {
      try {
        Promise.resolve(client.removeChannel(channel)).catch(() => { });
      } catch { }
    };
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
      this.db.seq = this.db.seq || { levels: 0, players: 0, scores: 0 };
      this.db.seq.chat_messages = this.db.seq.chat_messages || 0;
      if (!Array.isArray(this.db.chat_messages)) {
        this.db.chat_messages = this._defaultChatSeed(this.db);
        this.save();
      }
    } else {
      this.reset();
    }
  }

  _defaultChatSeed(db = this.db) {
    db.seq = db.seq || {};
    db.seq.chat_messages = db.seq.chat_messages || 0;
    const now = Date.now();
    const p1 = (db.players || [])[0] || null;
    const p2 = (db.players || [])[1] || null;
    return [
      {
        message_id: ++db.seq.chat_messages,
        player_id: p1 ? p1.player_id : null,
        sender_name: p1 ? p1.display_name : 'ซากุระเนโกะ',
        sender_username: p1 ? p1.username : null,
        room: 'global',
        message: 'ยินดีต้อนรับสู่ห้องแชตสดของ Bubble Rescue!',
        created_at: new Date(now - 15 * 60 * 1000).toISOString()
      },
      {
        message_id: ++db.seq.chat_messages,
        player_id: p2 ? p2.player_id : null,
        sender_name: p2 ? p2.display_name : 'แพนด้าพิกเซล',
        sender_username: p2 ? p2.username : null,
        room: 'global',
        message: 'ชวนเพื่อนมาเล่นด่าน 1 ทุ่งซากุระแล้วมาแชร์คะแนนกันเถอะ',
        created_at: new Date(now - 5 * 60 * 1000).toISOString()
      }
    ];
  }

  reset() {
    const seed = window.EEA_SEED || { levels: [], players: [], scores: [] };
    const now = Date.now();
    const HOUR_MS = 3600 * 1000;
    const db = {
      v: 4,
      seq: { levels: 0, players: 0, scores: 0, chat_messages: 0 },
      levels: [],
      players: [],
      scores: [],
      chat_messages: []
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

    db.chat_messages = this._defaultChatSeed(db);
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

  _checkChatMessage(row) {
    const failCheck = constraint => {
      throw dbError('23514', `new row for relation "chat_messages" violates check constraint "${constraint}"`);
    };

    if (row.player_id !== null && row.player_id !== undefined) {
      if (!this.db.players.some(p => p.player_id === row.player_id)) {
        throw dbError('23503', 'insert or update on table "chat_messages" violates foreign key constraint "chat_messages_player_id_fkey"');
      }
    }
    if (!String(row.sender_name || '').trim()) {
      failCheck('chat_messages_sender_name_check');
    }
    if ([...String(row.sender_name)].length > 40) {
      throw dbError('22001', 'value too long for type character varying(40)');
    }
    if (row.sender_username !== null && row.sender_username !== undefined) {
      if (!/^[a-z0-9_]{3,20}$/.test(row.sender_username)) {
        failCheck('chat_messages_sender_username_check');
      }
    }
    if (!/^[a-z0-9_-]{1,24}$/.test(row.room || '')) {
      failCheck('chat_messages_room_check');
    }
    if (!String(row.message || '').trim()) {
      failCheck('chat_messages_message_check');
    }
    if ([...String(row.message)].length > 300) {
      throw dbError('22001', 'value too long for type character varying(300)');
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
      if (Array.isArray(this.db.chat_messages)) {
        for (const msg of this.db.chat_messages) {
          if (msg.player_id === playerId) {
            msg.player_id = null; // ON DELETE SET NULL
          }
        }
      }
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

  chatMessages(room = 'global', limit = 60) {
    return this.run(() => {
      const list = (this.db.chat_messages || [])
        .filter(m => m.room === room)
        .sort((a, b) => a.message_id - b.message_id);
      return limit > 0 ? list.slice(-limit) : [];
    });
  }

  chatMessagesSince(room = 'global', afterId = 0, limit = 50) {
    const minId = Number(afterId) || 0;
    return this.run(() =>
      (this.db.chat_messages || [])
        .filter(m => m.room === room && m.message_id > minId)
        .sort((a, b) => a.message_id - b.message_id)
        .slice(0, limit)
    );
  }

  sendChatMessage(fields) {
    return this.run(() => {
      this.db.seq.chat_messages = this.db.seq.chat_messages || 0;
      if (!Array.isArray(this.db.chat_messages)) {
        this.db.chat_messages = [];
      }
      const row = {
        player_id: fields.player_id ?? null,
        sender_name: String(fields.sender_name ?? '').trim(),
        sender_username: fields.sender_username ?? null,
        room: fields.room || 'global',
        message: String(fields.message ?? '').trim()
      };
      this._checkChatMessage(row);

      const savedRow = {
        message_id: ++this.db.seq.chat_messages,
        ...row,
        created_at: new Date().toISOString()
      };
      this.db.chat_messages.push(savedRow);
      if (this.db.chat_messages.length > 200) {
        this.db.chat_messages = this.db.chat_messages.slice(-200);
      }
      this.save();
      return savedRow;
    });
  }

  subscribeChat(room, onInsert, onStatus) {
    onStatus?.('LOCAL');
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return () => { };
    }

    let lastSeenId = (this.db.chat_messages || [])
      .filter(m => m.room === room)
      .reduce((maxId, m) => Math.max(maxId, Number(m.message_id) || 0), 0);

    const onStorage = e => {
      if (e.key !== this.KEY || !e.newValue) return;
      try {
        const nextDb = JSON.parse(e.newValue);
        if (!nextDb || !Array.isArray(nextDb.chat_messages)) return;
        this.db = nextDb;
        const incoming = nextDb.chat_messages
          .filter(m => m.room === room && (Number(m.message_id) || 0) > lastSeenId)
          .sort((a, b) => a.message_id - b.message_id);
        for (const msg of incoming) {
          lastSeenId = Math.max(lastSeenId, Number(msg.message_id) || 0);
          onInsert?.(msg);
        }
      } catch { }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
    };
  }

  table(name, limit = 50) {
    return this.run(() => {
      const getters = {
        levels: () => [...this.db.levels].sort((a, b) => a.level_no - b.level_no),
        players: () => [...this.db.players],
        scores: () => [...this.db.scores].reverse(),
        chat_messages: () => [...(this.db.chat_messages || [])].reverse(),
        v_leaderboard: () => [...this.db.levels]
          .sort((a, b) => a.level_no - b.level_no)
          .flatMap(l => this._leader(l.level_id)),
        v_player_stats: () => this._stats()
      };
      return getters[name]().slice(0, limit);
    });
  }
}

/**
 * เลือกตัวเชื่อมต่อฐานข้อมูล (จุดตัดสินใจระหว่างออนไลน์กับโหมดเดโม)
 * ถูกเรียกโดย boot() ใน js/app.js เมื่อเปิดหน้าเว็บครั้งแรก
 */
function createBackend() {
  if (CONFIG.url && CONFIG.key) {
    if (keyKind(CONFIG.key) === 'secret') {
      return { blocked: 'secret' }; // ป้องกันการใช้ Secret Key บนเว็บ -> boot() จะสลับไป LocalBackend
    }
    return new SupabaseBackend(CONFIG.url, CONFIG.key);
  }
  return new LocalBackend(); // ถ้ายังไม่ตั้งค่า config.js จะใช้ข้อมูลจำลองจาก js/seed_data.js
}
