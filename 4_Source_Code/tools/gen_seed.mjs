// สร้างข้อมูลตัวอย่าง (ข้อมูลสมมติทั้งหมด) → data/seed.json
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { LEVEL_DEFS, LEVEL_ORDER, buildLevelData, calcScore } = require('../src/levels.js');

let s = 20261119;
const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));

const levels = LEVEL_ORDER.map(k => {
  const d = LEVEL_DEFS[k], t = buildLevelData(d).totals;
  return { level_no: d.no, slug: d.slug, name_th: d.name_th, difficulty: d.difficulty, time_limit_sec: d.time, total_coins: t.coins, _gems: t.gems, _enemies: t.enemies, _min: d.minClear };
});

// ผู้เล่นสมมติ 10 คน : username, ชื่อที่แสดง, อวตาร, สมัครเมื่อกี่ชั่วโมงก่อน, ฝีมือ, จำนวนรอบ
const base = [
  ['sakura_neko',  'ซากุระเนโกะ',      '🐱', 330, .95, 6],
  ['pixel_panda',  'แพนด้าพิกเซล',     '🐼', 320, .9, 6],
  ['tiger_dash',   'เสือติดสปีด',       '🐯', 290, .85, 5],
  ['moonlight88',  'แสงจันทร์',         '🌙', 260, .8, 5],
  ['jumpy_frog',   'กบกระโดดสูง',       '🐸', 180, .88, 4],
  ['boba_queen',   'ราชินีชานม',        '🧋', 240, .75, 4],
  ['mango_sticky', 'ข้าวเหนียวมะม่วง',  '🥭', 300, .7, 4],
  ['dango_master', 'ดังโงะมาสเตอร์',    '🍡', 200, .6, 3],
  ['rainy_day',    'วันฝนพรำ',          '☔', 120, .55, 3],
  ['tulip_garden', 'สวนทิวลิป',         '🌷', 48,  .35, 2],
];
const lv = Object.fromEntries(levels.map(l => [l.slug, l]));
const players = [], scores = [];
for (const [username, display_name, avatar, created, skill, plays] of base) {
  players.push({ username, display_name, avatar, created_hours_ago: created });
  let t = created - ri(2, 10), unlocked = 0;
  for (let i = 0; i < plays; i++) {
    const idx = Math.min(unlocked, 2, Math.floor(i / 2 + rnd() * 1.2)), L = lv[LEVEL_ORDER[idx]];
    const sk = skill * (0.75 + rnd() * 0.4) - L.difficulty * 0.08, cleared = sk > 0.5;
    const prog = cleared ? 1 : Math.min(0.95, 0.3 + sk * 0.9 + rnd() * 0.15);
    const coins = Math.min(L.total_coins, Math.round(L.total_coins * prog * (0.55 + sk * 0.45)));
    const enemies = Math.min(L._enemies, Math.round(L._enemies * prog * (0.3 + sk * 0.6)));
    const gems = Math.min(L._gems, Math.max(0, Math.round(prog * L._gems * (sk + rnd() * 0.3 - 0.15))));
    const hearts = cleared ? Math.max(1, Math.min(3, Math.round(1 + sk * 2.2 + rnd() * 0.6 - 0.3))) : 0;
    const time = cleared ? +(Math.max(L._min + 8, 30 + (1 - sk) * 80 + rnd() * 25)).toFixed(1) : +(25 + rnd() * 90).toFixed(1);
    const score = calcScore({ coins, enemies, gems, cleared, time, hearts }, L.time_limit_sec);
    scores.push({ username, level: L.slug, score, coins, hearts_left: hearts, time_used_sec: time, is_cleared: cleared, hours_ago: Math.max(1, t) });
    if (cleared) unlocked = Math.max(unlocked, idx + 1);
    t -= ri(4, Math.max(5, Math.floor(created / (plays + 1)))); if (t < 2) t = ri(1, 3);
  }
}
scores.sort((a, b) => b.hours_ago - a.hours_ago || a.username.localeCompare(b.username));
const seed = { note: 'ข้อมูลสมมติทั้งหมด (ไม่ใช่ข้อมูลบุคคลจริง)', levels: levels.map(({ _gems, _enemies, _min, ...l }) => l), players, scores };
fs.writeFileSync(new URL('../data/seed.json', import.meta.url), JSON.stringify(seed, null, 1));
console.log('levels', levels.length, 'players', players.length, 'scores', scores.length, 'total', levels.length + players.length + scores.length);
for (const L of levels) { const ss = scores.filter(x => x.level === L.slug); console.log(L.slug, ss.length, 'clears', ss.filter(x => x.is_cleared).length, 'max', Math.max(...ss.map(x => x.score))); }
