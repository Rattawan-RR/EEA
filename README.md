# Bubble Rescue (กลุ่ม EEA)
### การออกแบบและประยุกต์ใช้งานระบบจัดการฐานข้อมูล (Database Design and Application)

เว็บแอปพลิเคชันเกมผจญภัย 2 มิติ (Retro Platformer) พร้อมระบบบันทึกคะแนนและจัดอันดับผู้เล่นแบบเรียลไทม์บน **PostgreSQL (Supabase)** โดยมี **โหมดเดโมจำลองฐานข้อมูลในเบราว์เซอร์** เมื่อไม่ได้ตั้งค่าเซิร์ฟเวอร์

---

## โครงสร้างสถาปัตยกรรมระบบ (System Architecture)

```text
[ ผู้เล่น / Web Browser ]
        │
        ├── index.html          (โครงสร้าง HTML)
        ├── css/style.css       (สไตล์และแอนิเมชัน)
        ├── js/
             ├── app.js         (ควบคุมหน้าเว็บ: เล่นเกม, อันดับ, จัดการผู้เล่น CRUD, แชตสด)
             ├── chat.js        (ระบบแชตสด Live Chat แยกห้อง + Supabase Realtime)
             ├── levels.js      (ออกแบบด่าน 1 ทุ่งซากุระ & ด่าน 2 เนินเขายามเย็น + สูตรคะแนน)
             ├── engine.js      (Game Loop, Input, Particles, Canvas Helpers)
             ├── game_bubble.js (ฟิสิกส์ตัวละคร มอนสเตอร์ เส้นชัย และ HUD)
             └── core.js        (ระบบเสียง + Data Access Layer: เลือกระหว่าง 2 Backend)
                    │
                    ├──[มี config.js]──> SupabaseBackend (REST API + Realtime)
                    │                        └── PostgreSQL (Supabase) + Row Level Security
                    │                             ├── Tables: levels, players, scores, chat_messages
                    │                             └── Views : v_leaderboard, v_player_stats
                    │
                    └──[ไม่มี config.js]─> LocalBackend (จำลองตาราง/View/CHECK ใน LocalStorage)
```

---

## โครงสร้างไฟล์ (แยก HTML, CSS, JS, SQL และ Node.js ชัดเจน)

| โฟลเดอร์ / ไฟล์ | หน้าที่ |
| --- | --- |
| `index.html` | โครงสร้างหน้าเว็บหลัก (HTML) |
| `css/style.css` | สไตล์และแอนิเมชันของหน้าเว็บ (CSS) |
| `js/` | โค้ด JavaScript แยกตามโมดูล (`core.js`, `levels.js`, `engine.js`, `game_bubble.js`, `chat.js`, `app.js`, `seed_data.js`) |
| `config.js` | ตั้งค่า `SUPABASE_URL` และ `Publishable key` (`sb_publishable_...`) |
| `database/00_setup_all.sql` | สคริปต์รวมสำหรับติดตั้งฐานข้อมูลทั้งหมดในครั้งเดียว (ไฟล์ `01`–`04` รวมกัน) |
| `database/01_schema.sql` | สร้าง 3 ตาราง: `levels`, `players`, `scores` พร้อม PK, FK (`ON DELETE CASCADE`) และ `CHECK` |
| `database/02_views.sql` | สร้าง View: `v_leaderboard` (JOIN 3 ตาราง + `RANK()`) และ `v_player_stats` (`LEFT JOIN` + `GROUP BY`) |
| `database/03_security.sql` | เปิด Row Level Security (RLS) และกำหนดสิทธิ์ `GRANT` / `POLICY` |
| `database/04_seed.sql` | ข้อมูลตัวอย่างสมมติ (`levels` 3 แถว, `players` 10 แถว, `scores` 42 แถว) |
| `database/05_crud_demo.sql` | ตัวอย่างคำสั่ง SQL CRUD (`INSERT`, `SELECT`, `UPDATE`, `DELETE`) |
| `database/06_test_cases.sql` | ชุดทดสอบ SQL อัตโนมัติ 15 กรณี (Rollback อัตโนมัติเมื่อจบ) |
| `database/07_live_chat.sql` | สร้างตาราง `chat_messages` พร้อม RLS และเปิด Supabase Realtime สำหรับแชตสด |
| `data/` | ข้อมูลตัวอย่าง JSON (`seed.json`) และ Data Dictionary (`dictionary.json`) |
| `tools/` + `package.json` | สคริปต์ Node.js (`dev_server.mjs`, `check_project.mjs`, `build_sql.mjs`) |

---

## ด่านที่มีในเกม

1. **ด่าน 1 · ทุ่งซากุระ (`meadow`)** — ความยาว 250 คอลัมน์, เวลา 180 วินาที, 58 เหรียญ
2. **ด่าน 2 · เนินเขายามเย็น (`sunset`)** — ความยาว 190 คอลัมน์, เวลา 150 วินาที, 47 เหรียญ

---

## วิธีรันและใช้งาน

1. **เปิดใช้งานทันที:** เปิด [index.html](index.html) หรือเข้าผ่านลิงก์ที่ Deploy บน Vercel
2. **รันด้วย Node.js:**
   - `npm run serve` — เปิดเซิร์ฟเวอร์จำลองในเครื่องที่ `http://127.0.0.1:5512/`
   - `npm run check` — ตรวจสอบ Syntax JS, จำนวนเหรียญ และความถูกต้องของโครงสร้างไฟล์
   - `npm run build:sql` — สร้าง `04_seed.sql`, `00_setup_all.sql` และ `js/seed_data.js` ใหม่จาก `data/seed.json`
3. **ติดตั้งฐานข้อมูลบน Supabase ใหม่:**
   - เปิด **SQL Editor** ใน Supabase -> วางเนื้อหาจาก `database/00_setup_all.sql` แล้วกด **Run**
   - ถ้าต้องการเปิดใช้งาน **แชตสด (Live Chat)** บน Supabase ให้รัน `database/07_live_chat.sql` เพิ่มเติมใน **SQL Editor**
   - นำ Project URL และ **Publishable key** มาใส่ใน `config.js`

---

## ความปลอดภัยของข้อมูล

- ผู้เล่นตัวอย่างทั้งหมดใน `database/04_seed.sql` และ `data/seed.json` เป็นข้อมูลสมมติ
- ระบบเปิด RLS ทั้ง 3 ตาราง: อ่าน `levels` ได้อย่างเดียว, เพิ่ม/ดู `scores` ได้แต่แก้/ลบไม่ได้, และจัดการผู้เล่น (CRUD) ได้ในตาราง `players`
- ใช้เฉพาะ Publishable key ในฝั่งหน้าเว็บ (ระบบปฏิเสธ Secret key อัตโนมัติ)
