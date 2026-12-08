-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 07 : ระบบแชตสด (Live Chat)
--  วิธีใช้ : Supabase -> SQL Editor -> New query -> วางไฟล์นี้ทั้งไฟล์ -> Run
--  หมายเหตุ : ออกแบบให้รันซ้ำได้อย่างปลอดภัย (idempotent) และไม่กระทบตารางเดิม
-- =====================================================================

-- ---------------------------------------------------------------------
--  1) สร้างตาราง chat_messages
-- ---------------------------------------------------------------------
create table if not exists chat_messages (
  message_id       bigint generated always as identity primary key,
  player_id        int references players(player_id) on delete set null,
  sender_name      varchar(40)  not null check (length(trim(sender_name)) > 0),
  sender_username  varchar(20)  check (sender_username is null or sender_username ~ '^[a-z0-9_]{3,20}$'),
  room             varchar(24)  not null default 'global' check (room ~ '^[a-z0-9_-]{1,24}$'),
  message          varchar(300) not null check (length(trim(message)) > 0),
  created_at       timestamptz  not null default now()
);

create index if not exists idx_chat_messages_room_created
  on chat_messages (room, created_at desc, message_id desc);

comment on table  chat_messages                  is 'ข้อความแชตสดของผู้เล่น';
comment on column chat_messages.message_id       is 'รหัสข้อความ (PK)';
comment on column chat_messages.player_id        is 'ผู้เล่นที่ส่งข้อความ (FK → players, ถ้าลบผู้เล่นให้คงข้อความไว้เป็น null)';
comment on column chat_messages.sender_name      is 'ชื่อที่แสดงของผู้ส่งข้อความ';
comment on column chat_messages.sender_username  is 'ชื่อผู้ใช้ของผู้ส่ง (ถ้าเลือกจากตาราง players)';
comment on column chat_messages.room             is 'ห้องแชต เช่น global, meadow, sunset';
comment on column chat_messages.message          is 'ข้อความแชต (1-300 ตัวอักษร)';
comment on column chat_messages.created_at       is 'วันเวลาที่ส่งข้อความ';

-- ---------------------------------------------------------------------
--  2) เปิด Row Level Security และกำหนดสิทธิ์ให้หน้าเว็บ (anon / authenticated)
--     อ่านและส่งข้อความได้ แต่แก้ไขหรือลบข้อความไม่ได้
-- ---------------------------------------------------------------------
alter table chat_messages enable row level security;

revoke all on chat_messages from anon, authenticated;
grant select, insert on chat_messages to anon, authenticated;

drop policy if exists chat_messages_select on chat_messages;
create policy chat_messages_select on chat_messages
  for select to anon, authenticated using (true);

drop policy if exists chat_messages_insert on chat_messages;
create policy chat_messages_insert on chat_messages
  for insert to anon, authenticated with check (true);

-- ---------------------------------------------------------------------
--  3) เปิด Supabase Realtime สำหรับตาราง chat_messages (ถ้ายังไม่ได้เพิ่ม)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'chat_messages'
     ) then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

-- ให้ Data API (PostgREST) โหลดโครงสร้างใหม่ทันที
notify pgrst, 'reload schema';
