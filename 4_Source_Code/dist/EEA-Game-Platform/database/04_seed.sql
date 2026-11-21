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
