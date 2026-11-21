-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 01 : สร้างตาราง
--  ฐานข้อมูล 3 ตาราง : levels (ด่าน) · players (ผู้เล่น) · scores (ผลการเล่น)
--  players 1 ── N scores N ── 1 levels
-- =====================================================================

-- ลบของเดิม (ถ้ามี) เพื่อให้รันซ้ำได้
drop view  if exists v_leaderboard, v_player_stats cascade;
drop table if exists scores, players, levels cascade;

-- ---------------------------------------------------------------------
--  ตาราง levels : ด่านของเกม (ผู้ดูแลระบบเป็นผู้เพิ่ม/แก้ไข)
-- ---------------------------------------------------------------------
create table levels (
  level_id        int generated always as identity primary key,
  level_no        smallint    not null unique check (level_no between 1 and 10),
  slug            varchar(20) not null unique,
  name_th         varchar(60) not null,
  difficulty      smallint    not null default 1 check (difficulty between 1 and 5),
  time_limit_sec  smallint    not null default 150 check (time_limit_sec between 30 and 600),
  total_coins     smallint    not null check (total_coins >= 0)
);
comment on table  levels                is 'ด่านของเกม';
comment on column levels.level_id       is 'รหัสด่าน (PK)';
comment on column levels.level_no       is 'ลำดับด่าน 1-10 (ห้ามซ้ำ)';
comment on column levels.slug           is 'รหัสด่านภาษาอังกฤษที่เกมใช้ เช่น meadow';
comment on column levels.name_th        is 'ชื่อด่านภาษาไทย';
comment on column levels.difficulty     is 'ระดับความยาก 1-5';
comment on column levels.time_limit_sec is 'เวลาจำกัดของด่าน (วินาที)';
comment on column levels.total_coins    is 'จำนวนเหรียญทั้งหมดในด่าน';

-- ---------------------------------------------------------------------
--  ตาราง players : ผู้เล่น (ใช้ชื่อผู้เล่นอย่างเดียว ไม่มีรหัสผ่าน)
-- ---------------------------------------------------------------------
create table players (
  player_id     int generated always as identity primary key,
  username      varchar(20) not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name  varchar(40) not null check (length(trim(display_name)) > 0),
  avatar        varchar(8)  not null default '🦊',
  created_at    timestamptz not null default now()
);
comment on table  players              is 'ผู้เล่น';
comment on column players.player_id    is 'รหัสผู้เล่น (PK)';
comment on column players.username     is 'ชื่อผู้ใช้ a-z 0-9 _ ยาว 3-20 ตัว (ห้ามซ้ำ)';
comment on column players.display_name is 'ชื่อที่แสดงในเกม';
comment on column players.avatar       is 'รูปประจำตัว (อีโมจิ)';
comment on column players.created_at   is 'วันเวลาที่เพิ่มผู้เล่น';

-- ---------------------------------------------------------------------
--  ตาราง scores : ผลการเล่นแต่ละรอบ (เชื่อม players กับ levels)
-- ---------------------------------------------------------------------
create table scores (
  score_id       int generated always as identity primary key,
  player_id      int not null references players(player_id) on delete cascade,
  level_id       int not null references levels(level_id),
  score          int not null check (score between 0 and 20000),
  coins          smallint not null default 0 check (coins between 0 and 100),
  hearts_left    smallint not null default 0 check (hearts_left between 0 and 3),
  time_used_sec  numeric(5,1) not null check (time_used_sec > 0 and time_used_sec <= 600),
  is_cleared     boolean not null default false,
  played_at      timestamptz not null default now(),
  constraint chk_cleared_has_heart check (not is_cleared or hearts_left >= 1)
);
create index idx_scores_player on scores(player_id);
create index idx_scores_level  on scores(level_id, score desc);
comment on table  scores               is 'ผลการเล่นแต่ละรอบ';
comment on column scores.score_id      is 'รหัสผลการเล่น (PK)';
comment on column scores.player_id     is 'ผู้เล่น (FK → players) ลบผู้เล่นแล้วลบผลตาม';
comment on column scores.level_id      is 'ด่านที่เล่น (FK → levels)';
comment on column scores.score         is 'คะแนนของรอบนี้ 0-20000';
comment on column scores.coins         is 'จำนวนเหรียญที่เก็บได้';
comment on column scores.hearts_left   is 'หัวใจที่เหลือ 0-3';
comment on column scores.time_used_sec is 'เวลาที่ใช้ (วินาที)';
comment on column scores.is_cleared    is 'ผ่านด่านหรือไม่ (ผ่านด่านต้องมีหัวใจอย่างน้อย 1)';
comment on column scores.played_at     is 'วันเวลาที่เล่น';
