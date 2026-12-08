// =====================================================================
//  tools/dev_server.mjs
//  หน้าที่ : เปิดเว็บเซิร์ฟเวอร์จำลองในเครื่องด้วย Node.js (รันผ่าน: npm run serve)
//  เชื่อมโยง : อ่านไฟล์จากโฟลเดอร์หลัก (index.html, css/, js/, config.js) ส่งให้เบราว์เซอร์ทาง http://127.0.0.1:5512/
// =====================================================================
import http from 'node:http';             // โมดูลสร้าง Web Server ของ Node.js
import fs from 'node:fs';                 // โมดูลอ่านไฟล์จากดิสก์ส่งกลับให้เบราว์เซอร์
import path from 'node:path';             // โมดูลจัดการ Path ของไฟล์
import { fileURLToPath } from 'node:url'; // แปลง URL ไฟล์นี้เป็น Path จริง

const __dirname = path.dirname(fileURLToPath(import.meta.url)); // โฟลเดอร์ tools/
const repoRoot = path.resolve(__dirname, '..');                  // โฟลเดอร์หลัก EEA/ ที่เก็บ index.html
const PORT = Number(process.env.PORT || 5512);                   // พอร์ตที่เปิดให้บริการ (ค่าเริ่มต้น 5512)

// ตารางจับคู่นามสกุลไฟล์ -> ชนิดข้อมูล (Content-Type) เพื่อให้เบราว์เซอร์แปลผลถูกต้อง
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.sql': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg'
};

// สร้าง HTTP Server คอยรับคำขอ (req) จากเบราว์เซอร์แล้วตอบกลับ (res)
const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];                          // ตัด Query String (?...) ออก เอาเฉพาะ Path
  const relPath = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, ''); // ถ้าเข้า "/" ให้ส่ง index.html
  const fullPath = path.resolve(repoRoot, decodeURIComponent(relPath));     // แปลงเป็น Path จริงในเครื่อง

  // ป้องกันการเข้าถึงไฟล์นอกโฟลเดอร์โปรเจกต์ (Path Traversal)
  if (!fullPath.startsWith(repoRoot)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  // อ่านไฟล์ตามที่เบราว์เซอร์ขอ แล้วส่งกลับพร้อม Content-Type ที่ตรงกับนามสกุลไฟล์
  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

// เริ่มรับการเชื่อมต่อบนเครื่องตัวเอง (127.0.0.1) ที่พอร์ต 5512
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Bubble Rescue dev server running at http://127.0.0.1:${PORT}/`);
});
