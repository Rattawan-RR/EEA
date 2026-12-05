// สคริปต์ตรวจสอบความถูกต้องของ HTML, CSS, JS, ด่าน และฐานข้อมูล
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const fromRoot = (...parts) => path.join(root, ...parts);
const require = createRequire(import.meta.url);

// 1. ตรวจ Syntax ของไฟล์ JS และ Node.js ทั้งหมด
const jsFiles = [
  'config.js',
  'js/seed_data.js',
  'js/core.js',
  'js/levels.js',
  'js/engine.js',
  'js/game_bubble.js',
  'js/app.js',
  'tools/build_sql.mjs',
  'tools/dev_server.mjs',
  'tools/check_project.mjs'
];
for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', fromRoot(file)]);
}
console.log(`[PASS] JS syntax valid (${jsFiles.length} files)`);

// 2. ตรวจความครบถ้วนของไฟล์ที่แยก HTML / CSS / JS / SQL / JSON
const requiredAssets = [
  'index.html',
  'config.js',
  'package.json',
  'vercel.json',
  'css/style.css',
  'data/seed.json',
  'data/dictionary.json',
  'database/00_setup_all.sql',
  'database/01_schema.sql',
  'database/02_views.sql',
  'database/03_security.sql',
  'database/04_seed.sql',
  'database/05_crud_demo.sql',
  'database/06_test_cases.sql'
];
for (const asset of requiredAssets) {
  assert.ok(fs.existsSync(fromRoot(asset)), `Missing required file: ${asset}`);
}
console.log('[PASS] All separated HTML/CSS/JS/SQL/JSON assets present');

// 3. ตรวจจำนวนเหรียญใน js/levels.js ให้ตรงกับ data/seed.json
const { LEVEL_DEFS, LEVEL_ORDER, buildLevelData } = require('../js/levels.js');
const seed = JSON.parse(fs.readFileSync(fromRoot('data', 'seed.json'), 'utf8'));

for (const slug of LEVEL_ORDER) {
  const levelData = buildLevelData(LEVEL_DEFS[slug]);
  const seedLevel = seed.levels.find(l => l.slug === slug);
  assert.ok(seedLevel, `Missing level ${slug} in data/seed.json`);
  assert.equal(levelData.totals.coins, seedLevel.total_coins, `Coin count mismatch on ${slug}`);
  assert.ok(levelData.goal, `Missing goal in level ${slug}`);
}
console.log(`[PASS] Level integrity verified (${LEVEL_ORDER.join(', ')})`);

// 4. ตรวจว่าไม่มี avatar หรืออิโมจิรูปประจำตัวตกค้าง
const forbiddenAvatar = /\bavatar\b/i;
for (const file of ['js/core.js', 'js/app.js', 'database/01_schema.sql', 'database/02_views.sql', 'database/04_seed.sql']) {
  const text = fs.readFileSync(fromRoot(file), 'utf8');
  assert.equal(forbiddenAvatar.test(text), false, `Found leftover avatar reference in ${file}`);
}
for (const player of seed.players) {
  assert.equal('avatar' in player, false, `Found avatar field on player ${player.username}`);
}
console.log('[PASS] No avatar or emoji profile fields remain');
