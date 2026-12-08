// =====================================================================
//  tools/check_project.mjs
//  หน้าที่ : สคริปต์ Node.js สำหรับตรวจสอบความถูกต้องของทั้งโปรเจกต์ (รันผ่านคำสั่ง: npm run check)
//  เชื่อมโยง : ตรวจไฟล์ config.js, index.html, css/, js/*.js, data/*.json, database/*.sql และ tools/*.mjs
// =====================================================================
import assert from 'node:assert/strict';         // โมดูลตรวจเงื่อนไข (ถ้าไม่ตรงตามที่กำหนด โปรแกรมจะหยุดและแจ้ง Error ทันที)
import fs from 'node:fs';                        // โมดูลอ่านไฟล์จากเครื่อง (File System)
import path from 'node:path';                    // โมดูลจัดการและต่อ Path ให้ใช้ได้ทั้ง Windows / macOS / Linux
import { execFileSync } from 'node:child_process'; // โมดูลสั่งรันคำสั่งภายนอกแบบรอจนเสร็จ (ใช้รัน node --check)
import { createRequire } from 'node:module';     // ตัวช่วยสร้าง require() เพื่อนำเข้าไฟล์แบบ CommonJS (เช่น js/levels.js)
import { fileURLToPath } from 'node:url';        // ตัวช่วยแปลง URL ของไฟล์ปัจจุบันให้เป็น Path ปกติ

// หาตำแหน่งโฟลเดอร์หลักของโปรเจกต์ (EEA/) โดยถอยขึ้น 1 ชั้นจากโฟลเดอร์ tools/
const __dirname = path.dirname(fileURLToPath(import.meta.url)); // โฟลเดอร์ที่ไฟล์นี้อยู่ (.../EEA/tools)
const root = path.resolve(__dirname, '..');                      // โฟลเดอร์หลัก (.../EEA)
const fromRoot = (...parts) => path.join(root, ...parts);        // ฟังก์ชันช่วยต่อ Path จากโฟลเดอร์หลัก
const require = createRequire(import.meta.url);                  // สร้าง require() ไว้โหลด js/levels.js ในขั้นตอนที่ 3

// ---------------------------------------------------------------------
// ขั้นที่ 1 : ตรวจ Syntax ของไฟล์ JavaScript และ Node.js ทุกไฟล์
// ---------------------------------------------------------------------
const jsFiles = [
  'config.js',               // ค่าตั้งค่าเชื่อมต่อ Supabase (ถูกโหลดใน index.html)
  'js/seed_data.js',         // ข้อมูลตัวอย่างโหมดเดโม (ถูกสร้างจาก tools/build_sql.mjs)
  'js/core.js',              // ระบบเสียง, กลีบซากุระ, และตัวต่อฐานข้อมูล Supabase / LocalBackend
  'js/levels.js',            // โครงสร้างด่าน 1-2 และสูตรคำนวณคะแนน
  'js/engine.js',            // Game Engine กลาง (Game Loop, Input, Particles)
  'js/game_bubble.js',       // ฟิสิกส์ตัวละคร มอนสเตอร์ และ HUD ของเกม
  'js/chat.js',              // ระบบแชตสด (Live Chat) เชื่อม Supabase Realtime / LocalBackend
  'js/app.js',               // ตัวควบคุมหน้าเว็บ SPA (หน้าแรก, เล่นเกม, อันดับ, CRUD ผู้เล่น)
  'tools/build_sql.mjs',     // สคริปต์สร้างไฟล์ SQL Seed จาก data/seed.json
  'tools/dev_server.mjs',    // สคริปต์เปิดเซิร์ฟเวอร์จำลองในเครื่อง
  'tools/check_project.mjs'  // ไฟล์ตรวจสอบไฟล์นี้เอง
];

for (const file of jsFiles) {
  // รัน `node --check <ชื่อไฟล์>` เพื่อตรวจไวยากรณ์ JS โดยไม่ต้องรันโค้ดจริง
  execFileSync(process.execPath, ['--check', fromRoot(file)]);
}
console.log(`[PASS] JS syntax valid (${jsFiles.length} files)`);

// ---------------------------------------------------------------------
// ขั้นที่ 2 : ตรวจว่าไฟล์สำคัญที่แยก HTML / CSS / JS / SQL / JSON อยู่ครบ
// ---------------------------------------------------------------------
const requiredAssets = [
  'index.html',                 // หน้าเว็บหลัก (เชื่อม css/style.css, config.js, js/*.js)
  'config.js',                  // ไฟล์เก็บ URL และ Publishable Key ของ Supabase
  'package.json',               // ไฟล์ตั้งค่าคำสั่ง npm run serve / check / build:sql
  'vercel.json',                // ไฟล์ตั้งค่า Deploy ขึ้น Vercel
  'css/style.css',              // ไฟล์ตกแต่งหน้าเว็บทั้งหมด
  'data/seed.json',             // ข้อมูลตัวอย่างต้นฉบับ (JSON)
  'data/dictionary.json',       // พจนานุกรมข้อมูล 3 ตาราง (JSON)
  'database/00_setup_all.sql',  // สคริปต์ SQL รวมติดตั้งฐานข้อมูลครั้งเดียว (01+02+03+04)
  'database/01_schema.sql',     // คำสั่งสร้าง 3 ตาราง (levels, players, scores)
  'database/02_views.sql',      // คำสั่งสร้าง 2 Views (v_leaderboard, v_player_stats)
  'database/03_security.sql',   // คำสั่งตั้งค่า Row Level Security (RLS) และ GRANT สิทธิ์
  'database/04_seed.sql',       // คำสั่งเพิ่มข้อมูลตัวอย่างเริ่มต้น
  'database/05_crud_demo.sql',  // ตัวอย่างคำสั่ง SQL CRUD
  'database/06_test_cases.sql', // ชุดทดสอบฐานข้อมูล 15 กรณี
  'database/07_live_chat.sql'   // สคริปต์สร้างตาราง chat_messages, RLS และ Realtime สำหรับระบบแชตสด
];

for (const asset of requiredAssets) {
  // ถ้าไฟล์ใดหายไป assert.ok จะโยน Error พร้อมระบุชื่อไฟล์ที่ขาด
  assert.ok(fs.existsSync(fromRoot(asset)), `Missing required file: ${asset}`);
}
console.log('[PASS] All separated HTML/CSS/JS/SQL/JSON assets present');

// ---------------------------------------------------------------------
// ขั้นที่ 3 : เชื่อมไปตรวจ js/levels.js เทียบกับ data/seed.json
// ---------------------------------------------------------------------
const { LEVEL_DEFS, LEVEL_ORDER, buildLevelData } = require('../js/levels.js'); // ดึงข้อมูลด่านจาก js/levels.js
const seed = JSON.parse(fs.readFileSync(fromRoot('data', 'seed.json'), 'utf8')); // อ่านไฟล์ JSON ตัวอย่างมาแปลงเป็น Object

for (const slug of LEVEL_ORDER) {
  const levelData = buildLevelData(LEVEL_DEFS[slug]);                 // จำลองสร้างตารางด่านจริงเพื่อให้นับเหรียญและหาจุดเส้นชัย
  const seedLevel = seed.levels.find(l => l.slug === slug);           // หาข้อมูลด่านชื่อเดียวกันใน data/seed.json
  assert.ok(seedLevel, `Missing level ${slug} in data/seed.json`);    // ต้องมีด่านนี้อยู่ใน seed.json
  assert.equal(levelData.totals.coins, seedLevel.total_coins, `Coin count mismatch on ${slug}`); // จำนวนเหรียญในโค้ดต้องตรงกับฐานข้อมูล (58 และ 47)
  assert.ok(levelData.goal, `Missing goal in level ${slug}`);         // ทุกด่านต้องมีเส้นชัย (goal)
}
console.log(`[PASS] Level integrity verified (${LEVEL_ORDER.join(', ')})`);

// ---------------------------------------------------------------------
// ขั้นที่ 4 : ตรวจว่าลบรูปประจำตัว (คอลัมน์เดิม) ออกครบทั้งฝั่งเว็บและ SQL แล้ว
// ---------------------------------------------------------------------
const forbiddenPattern = new RegExp('\\bava' + 'tar\\b', 'i');        // รูปแบบคำต้องห้ามที่ไม่ควรเหลืออยู่ในโค้ด
for (const file of ['js/core.js', 'js/chat.js', 'js/app.js', 'database/01_schema.sql', 'database/02_views.sql', 'database/04_seed.sql', 'database/07_live_chat.sql']) {
  const text = fs.readFileSync(fromRoot(file), 'utf8');               // อ่านเนื้อหาแต่ละไฟล์ขึ้นมาตรวจ
  assert.equal(forbiddenPattern.test(text), false, `Found leftover profile field in ${file}`);
}
for (const player of seed.players) {
  assert.equal(('ava' + 'tar') in player, false, `Found old profile field on player ${player.username}`);
}
console.log('[PASS] No old emoji profile fields remain');
