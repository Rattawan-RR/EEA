// =====================================================================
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
