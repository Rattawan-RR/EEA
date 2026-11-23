// รวมไฟล์ทั้งหมดเป็น dist/EEA-Game-Platform/index.html และ 3_Game_Database/EEA-Game-Platform/index.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const R = p => fs.readFileSync(path.join(root, p), 'utf8');

const targets = [
  path.join(root, 'dist/EEA-Game-Platform'),
  path.resolve(root, '../3_Game_Database/EEA-Game-Platform')
];

const seed = JSON.parse(R('data/seed.json')), dd = JSON.parse(R('data/dictionary.json'));
const js = ['src/core.js', 'src/levels.js', 'src/engine.js', 'src/game_bubble.js', 'src/app.js'].map(R).join('\n\n');
const html = R('src/index.template.html')
  .replace('/*__STYLE__*/', () => R('src/style.css'))
  .replace('/*__SEED__*/ null', () => JSON.stringify(seed))
  .replace('/*__DD__*/ null', () => JSON.stringify(dd))
  .replace('/*__JS__*/', () => js);

for (const out of targets) {
  fs.mkdirSync(path.join(out, 'database'), { recursive: true });
  fs.writeFileSync(path.join(out, 'index.html'), html);
  if (!fs.existsSync(path.join(out, 'config.js')) || process.argv.includes('--reset-config')) {
    fs.writeFileSync(path.join(out, 'config.js'), `// =====================================================================
//  ตั้งค่าเซิร์ฟเวอร์ฐานข้อมูลกลาง (Supabase)
//  1) Supabase Dashboard → Project Settings → API Keys
//  2) คัดลอก Project URL และ Publishable key (ขึ้นต้น sb_publishable_) มาใส่ด้านล่าง
//  ⚠ ห้ามใส่ Secret key (sb_secret_...) เด็ดขาด — ระบบจะปฏิเสธเพื่อความปลอดภัย
//  ถ้าปล่อยว่างไว้ เว็บจะทำงานใน "โหมดเดโม" (ข้อมูลอยู่ในเครื่องนี้เท่านั้น)
// =====================================================================
window.EEA_CONFIG = {
  SUPABASE_URL: "",   // เช่น "https://abcdefghijklmnop.supabase.co"
  SUPABASE_KEY: ""    // เช่น "sb_publishable_xxxxxxxxxxxxxxxxxxxx"
};
`);
  }
  for (const f of fs.readdirSync(path.join(root, 'database'))) {
    fs.copyFileSync(path.join(root, 'database', f), path.join(out, 'database', f));
  }
}
fs.writeFileSync(path.resolve(root, '../index.html'), html);
console.log('Built index.html successfully:', (html.length / 1024).toFixed(1), 'KB');
