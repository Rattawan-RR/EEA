-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 03 : สิทธิ์และความปลอดภัย
--  หน้าเว็บเชื่อมต่อด้วย Publishable key = บทบาท anon
--  • levels  : อ่านได้อย่างเดียว
--  • players : เพิ่ม อ่าน แก้ไข (เฉพาะชื่อที่แสดงและรูป) และลบ ได้ (สาธิต CRUD)
--  • scores  : อ่านและเพิ่มได้ แต่แก้ไขหรือลบไม่ได้
-- =====================================================================

-- 1) เปิด Row Level Security ทุกตาราง (ถ้าไม่มี Policy จะเข้าถึงไม่ได้เลย)
alter table levels  enable row level security;
alter table players enable row level security;
alter table scores  enable row level security;

-- 2) ล้างสิทธิ์เดิม แล้วให้สิทธิ์ทีละอย่าง (GRANT)
revoke all on levels, players, scores, v_leaderboard, v_player_stats from anon, authenticated;
grant select                 on levels  to anon, authenticated;
grant select, insert, delete on players to anon, authenticated;
grant update (display_name, avatar) on players to anon, authenticated;
grant select, insert         on scores  to anon, authenticated;
grant select on v_leaderboard, v_player_stats to anon, authenticated;

-- 3) Policy ของ Row Level Security
create policy levels_select  on levels  for select to anon, authenticated using (true);
create policy players_select on players for select to anon, authenticated using (true);
create policy players_insert on players for insert to anon, authenticated with check (true);
create policy players_update on players for update to anon, authenticated using (true) with check (true);
create policy players_delete on players for delete to anon, authenticated using (true);
create policy scores_select  on scores  for select to anon, authenticated using (true);
create policy scores_insert  on scores  for insert to anon, authenticated with check (true);

-- ให้ Data API (PostgREST) โหลดโครงสร้างใหม่
notify pgrst, 'reload schema';
