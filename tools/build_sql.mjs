// =====================================================================
//  tools/build_sql.mjs
//  หน้าที่ : แปลงข้อมูลจาก data/seed.json ไปสร้างไฟล์ฐานข้อมูลและข้อมูลเดโมให้อัตโนมัติ (npm run build:sql)
//  เชื่อมโยง : data/seed.json -> database/04_seed.sql + database/00_setup_all.sql + js/seed_data.js
// =====================================================================
import fs from 'node:fs';                 // โมดูลอ่าน/เขียนไฟล์
import path from 'node:path';             // โมดูลจัดการ Path
import { fileURLToPath } from 'node:url'; // แปลง URL เป็น Path ปกติ

const __dirname = path.dirname(fileURLToPath(import.meta.url)); // โฟลเดอร์ tools/
const root = path.resolve(__dirname, '..');                      // โฟลเดอร์หลัก EEA/
const fromRoot = (...parts) => path.join(root, ...parts);        // ตัวช่วยต่อ Path

// 1) อ่านข้อมูลตัวอย่างต้นฉบับจาก data/seed.json
const seed = JSON.parse(fs.readFileSync(fromRoot('data', 'seed.json'), 'utf8'));

// ตัวช่วยแปลงค่า JS เป็นรูปแบบ SQL (ใส่เครื่องหมาย '...' และป้องกัน single quote)
const q = v => (v === null || v === undefined ? 'null' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const pad = (s, n) => s + ' '.repeat(Math.max(0, n - [...s].length)); // จัดคอลัมน์ในไฟล์ SQL ให้เรียงตรงกันสวยงาม

// 2) ประกอบข้อความคำสั่ง SQL INSERT สำหรับตาราง levels, players, scores
const seedSql = `-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 04 : ข้อมูลตัวอย่าง
--  ${seed.note}
--  levels ${seed.levels.length} แถว · players ${seed.players.length} แถว · scores ${seed.scores.length} แถว
--  รวม ${seed.levels.length + seed.players.length + seed.scores.length} แถว
-- =====================================================================

insert into levels (level_no, slug, name_th, difficulty, time_limit_sec, total_coins) values
${seed.levels.map(l => `  (${[l.level_no, l.slug, l.name_th, l.difficulty, l.time_limit_sec, l.total_coins].map(q).join(', ')})`).join(',\n')};

insert into players (username, display_name, created_at) values
${seed.players.map(p => `  (${pad(q(p.username) + ',', 16)} ${pad(q(p.display_name) + ',', 22)} now() - interval '${p.created_hours_ago} hours')`).join(',\n')};

-- ผลการเล่น : ใช้ username และ slug หา player_id / level_id
insert into scores (player_id, level_id, score, coins, hearts_left, time_used_sec, is_cleared, played_at)
select p.player_id, l.level_id, v.score, v.coins, v.hearts, v.sec, v.cleared, now() - make_interval(hours => v.h)
from (values
${seed.scores.map(s => `  (${pad(q(s.username) + ',', 16)} ${pad(q(s.level) + ',', 10)} ${[s.score, s.coins, s.hearts_left, s.time_used_sec, s.is_cleared, s.hours_ago].join(', ')})`).join(',\n')}
) as v(username, slug, score, coins, hearts, sec, cleared, h)
join players p on p.username = v.username
join levels  l on l.slug = v.slug;

-- ตรวจจำนวนแถว
select 'levels' as table_name, count(*) as rows from levels
union all select 'players', count(*) from players
union all select 'scores', count(*) from scores;
`;

// เขียนลง database/04_seed.sql
fs.writeFileSync(fromRoot('database', '04_seed.sql'), seedSql);

// 3) รวมไฟล์ SQL 01 + 02 + 03 + 04 เป็นไฟล์เดียว database/00_setup_all.sql เพื่อวางรันใน Supabase ครั้งเดียว
const files = ['01_schema.sql', '02_views.sql', '03_security.sql', '04_seed.sql'];
const allSql = `-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ติดตั้งฐานข้อมูลทั้งหมดในครั้งเดียว
--  วิธีใช้ : Supabase -> SQL Editor -> New query -> วางไฟล์นี้ทั้งไฟล์ -> Run
--  (ไฟล์นี้คือ ${files.join(' + ')} รวมกัน)
-- =====================================================================

` + files.map(f => `-- ======== ${f} ========\n` + fs.readFileSync(fromRoot('database', f), 'utf8')).join('\n\n');

fs.writeFileSync(fromRoot('database', '00_setup_all.sql'), allSql);

// 4) สร้างไฟล์ js/seed_data.js สำหรับโหมดเดโม (js/core.js LocalBackend จะอ่านจาก window.EEA_SEED)
const seedJs = `/* ข้อมูลตัวอย่างสำหรับโหมดเดโม (สร้างอัตโนมัติจาก data/seed.json) */\nwindow.EEA_SEED = ${JSON.stringify(seed, null, 2)};\n`;
fs.writeFileSync(fromRoot('js', 'seed_data.js'), seedJs);

console.log('Generated database/04_seed.sql, database/00_setup_all.sql, and js/seed_data.js');
