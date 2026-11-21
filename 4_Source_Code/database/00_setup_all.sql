-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ติดตั้งฐานข้อมูลทั้งหมดในครั้งเดียว
--  วิธีใช้ : Supabase → SQL Editor → New query → วางไฟล์นี้ทั้งไฟล์ → Run
--  (ไฟล์นี้คือ 01_schema.sql + 02_views.sql + 03_security.sql + 04_seed.sql รวมกัน)
-- =====================================================================

-- ======== 01_schema.sql ========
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


-- ======== 02_views.sql ========
-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 02 : View สำหรับอ่านข้อมูลสรุป
-- =====================================================================

-- อันดับรายด่าน : คะแนนสูงสุดของผู้เล่นแต่ละคนในแต่ละด่าน (JOIN 3 ตาราง + GROUP BY + RANK)
create view v_leaderboard with (security_invoker = true) as
select l.level_id, l.slug as level_slug, l.level_no, l.name_th as level_name,
       p.player_id, p.username, p.display_name, p.avatar,
       max(s.score)          as best_score,
       count(*)              as plays,
       bool_or(s.is_cleared) as cleared,
       rank() over (partition by l.level_id order by max(s.score) desc) as rank
from scores s
join players p on p.player_id = s.player_id
join levels  l on l.level_id  = s.level_id
group by l.level_id, p.player_id;

-- สถิติผู้เล่น : จำนวนรอบ คะแนนรวม คะแนนสูงสุด และจำนวนด่านที่ผ่าน (LEFT JOIN ให้เห็นผู้เล่นที่ยังไม่เคยเล่น)
create view v_player_stats with (security_invoker = true) as
select p.player_id, p.username, p.display_name, p.avatar, p.created_at,
       count(s.score_id)                                    as games_played,
       coalesce(sum(s.score), 0)                            as total_score,
       coalesce(max(s.score), 0)                            as best_score,
       count(distinct s.level_id) filter (where s.is_cleared) as levels_cleared,
       max(s.played_at)                                     as last_played_at
from players p
left join scores s on s.player_id = p.player_id
group by p.player_id;

comment on view v_leaderboard  is 'อันดับคะแนนสูงสุดรายด่าน';
comment on view v_player_stats is 'สถิติสรุปของผู้เล่นแต่ละคน';


-- ======== 03_security.sql ========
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


-- ======== 04_seed.sql ========
-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 04 : ข้อมูลตัวอย่าง
--  ข้อมูลสมมติทั้งหมด (ไม่ใช่ข้อมูลบุคคลจริง)
--  levels 3 แถว · players 10 แถว · scores 42 แถว
--  รวม 55 แถว
-- =====================================================================

insert into levels (level_no, slug, name_th, difficulty, time_limit_sec, total_coins) values
  (1, 'meadow', 'ทุ่งซากุระ', 1, 150, 58),
  (2, 'sunset', 'เนินเขายามเย็น', 2, 150, 47),
  (3, 'night', 'ป่าแสงดาว', 3, 160, 52);

insert into players (username, display_name, avatar, created_at) values
  ('sakura_neko',   'ซากุระเนโกะ',         '🐱', now() - interval '330 hours'),
  ('pixel_panda',   'แพนด้าพิกเซล',        '🐼', now() - interval '320 hours'),
  ('tiger_dash',    'เสือติดสปีด',         '🐯', now() - interval '290 hours'),
  ('moonlight88',   'แสงจันทร์',           '🌙', now() - interval '260 hours'),
  ('jumpy_frog',    'กบกระโดดสูง',         '🐸', now() - interval '180 hours'),
  ('boba_queen',    'ราชินีชานม',          '🧋', now() - interval '240 hours'),
  ('mango_sticky',  'ข้าวเหนียวมะม่วง',    '🥭', now() - interval '300 hours'),
  ('dango_master',  'ดังโงะมาสเตอร์',      '🍡', now() - interval '200 hours'),
  ('rainy_day',     'วันฝนพรำ',            '☔', now() - interval '120 hours'),
  ('tulip_garden',  'สวนทิวลิป',           '🌷', now() - interval '48 hours');

-- ผลการเล่น : ใช้ username และ slug หา player_id / level_id
insert into scores (player_id, level_id, score, coins, hearts_left, time_used_sec, is_cleared, played_at)
select p.player_id, l.level_id, v.score, v.coins, v.hearts, v.sec, v.cleared, now() - make_interval(hours => v.h)
from (values
  ('sakura_neko',   'meadow',  9520, 51, 2, 63.6, true, 323),
  ('pixel_panda',   'meadow',  8890, 47, 2, 72.9, true, 314),
  ('mango_sticky',  'meadow',  8760, 46, 2, 71.6, true, 298),
  ('tiger_dash',    'meadow',  9060, 50, 2, 71.7, true, 288),
  ('pixel_panda',   'meadow',  9760, 52, 3, 66.9, true, 281),
  ('sakura_neko',   'sunset',  9790, 43, 3, 52.3, true, 279),
  ('pixel_panda',   'sunset',  9760, 43, 3, 66.5, true, 273),
  ('pixel_panda',   'night',   10230, 47, 3, 55.6, true, 260),
  ('sakura_neko',   'sunset',  10120, 45, 3, 58.6, true, 258),
  ('moonlight88',   'meadow',  8750, 47, 2, 74.8, true, 256),
  ('sakura_neko',   'sunset',  9850, 43, 3, 49.6, true, 250),
  ('tiger_dash',    'sunset',  8830, 39, 2, 60.1, true, 249),
  ('sakura_neko',   'night',   10770, 48, 3, 48.8, true, 244),
  ('mango_sticky',  'meadow',  8980, 48, 2, 70.1, true, 238),
  ('boba_queen',    'meadow',  8520, 46, 2, 83.5, true, 234),
  ('pixel_panda',   'night',   2400, 33, 0, 60.2, false, 225),
  ('tiger_dash',    'sunset',  9380, 40, 3, 60.5, true, 223),
  ('tiger_dash',    'night',   9090, 43, 2, 72.9, true, 217),
  ('moonlight88',   'meadow',  9580, 52, 2, 50.8, true, 213),
  ('moonlight88',   'sunset',  8900, 40, 2, 59.1, true, 205),
  ('tiger_dash',    'night',   9310, 43, 2, 61.8, true, 204),
  ('mango_sticky',  'sunset',  1750, 24, 0, 69.2, false, 200),
  ('sakura_neko',   'night',   10000, 44, 3, 59.5, true, 198),
  ('pixel_panda',   'night',   9860, 46, 3, 71.8, true, 196),
  ('dango_master',  'meadow',  2250, 34, 0, 68, false, 190),
  ('boba_queen',    'sunset',  8260, 38, 2, 87, true, 187),
  ('mango_sticky',  'sunset',  2000, 27, 0, 75.1, false, 186),
  ('jumpy_frog',    'meadow',  9790, 49, 3, 57.2, true, 174),
  ('dango_master',  'meadow',  8740, 47, 2, 67.1, true, 170),
  ('boba_queen',    'sunset',  8580, 38, 2, 70.2, true, 169),
  ('moonlight88',   'night',   1850, 24, 0, 46, false, 162),
  ('jumpy_frog',    'sunset',  8910, 39, 3, 81.2, true, 161),
  ('jumpy_frog',    'sunset',  9840, 43, 3, 62.1, true, 144),
  ('moonlight88',   'night',   2000, 27, 0, 104.8, false, 143),
  ('jumpy_frog',    'night',   9420, 44, 2, 63.4, true, 137),
  ('boba_queen',    'night',   1950, 26, 0, 69.8, false, 125),
  ('dango_master',  'sunset',  1750, 24, 0, 25.4, false, 122),
  ('rainy_day',     'meadow',  2100, 31, 0, 106.5, false, 112),
  ('rainy_day',     'meadow',  2650, 40, 0, 80.4, false, 94),
  ('rainy_day',     'meadow',  8640, 46, 2, 78, true, 68),
  ('tulip_garden',  'meadow',  1500, 26, 0, 101.3, false, 45),
  ('tulip_garden',  'meadow',  1500, 21, 0, 66.2, false, 31)
) as v(username, slug, score, coins, hearts, sec, cleared, h)
join players p on p.username = v.username
join levels  l on l.slug = v.slug;

-- ตรวจจำนวนแถว
select 'levels' as table_name, count(*) as rows from levels
union all select 'players', count(*) from players
union all select 'scores', count(*) from scores;
