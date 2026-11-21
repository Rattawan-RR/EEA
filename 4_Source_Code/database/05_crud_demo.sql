-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 05 : ตัวอย่างคำสั่ง CRUD และการค้นหา
--  รันทีละช่วงใน SQL Editor เพื่อดูผล (ข้อมูลทดสอบจะถูกลบในขั้น DELETE)
-- =====================================================================

-- [C] Create : เพิ่มผู้เล่นใหม่
insert into players (username, display_name, avatar)
values ('happy_fox', 'จิ้งจอกใจดี', '🦊')
returning player_id, username, display_name, created_at;

-- [C] Create : บันทึกผลการเล่น 1 รอบของผู้เล่นใหม่ (ด่าน 1)
insert into scores (player_id, level_id, score, coins, hearts_left, time_used_sec, is_cleared)
values ((select player_id from players where username = 'happy_fox'),
        (select level_id from levels where slug = 'meadow'),
        9670, 40, 3, 58.5, true)
returning score_id, score, played_at;

-- [R] Read : ค้นหาผู้เล่นและผลการเล่น (JOIN 3 ตาราง)
select p.username, p.display_name, l.name_th as level, s.score, s.coins, s.is_cleared, s.played_at
from scores s
join players p on p.player_id = s.player_id
join levels  l on l.level_id  = s.level_id
where p.username = 'happy_fox';

-- [U] Update : แก้ชื่อที่แสดงและรูปประจำตัว
update players
set display_name = 'จิ้งจอกใจดี (แก้ไขแล้ว)', avatar = '🐯'
where username = 'happy_fox'
returning player_id, username, display_name, avatar;

-- [D] Delete : ลบผู้เล่น → ผลการเล่นถูกลบตามอัตโนมัติ (ON DELETE CASCADE)
delete from players where username = 'happy_fox'
returning player_id, username;

select count(*) as scores_left_of_happy_fox
from scores s join players p on p.player_id = s.player_id
where p.username = 'happy_fox';   -- ได้ 0

-- ---------------------------------------------------------------------
--  ตัวอย่างการค้นหาข้อมูลสรุป
-- ---------------------------------------------------------------------
-- 3 อันดับแรกของแต่ละด่าน (View v_leaderboard)
select level_no, level_name, rank, display_name, best_score
from v_leaderboard
where rank <= 3
order by level_no, rank;

-- สถิติรายด่าน (GROUP BY)
select l.level_no, l.name_th,
       count(s.score_id)                        as plays,
       count(*) filter (where s.is_cleared)     as clears,
       round(avg(s.score))                      as avg_score,
       max(s.score)                             as top_score
from levels l
left join scores s on s.level_id = l.level_id
group by l.level_id
order by l.level_no;

-- ผู้เล่นที่มีคะแนนรวมสูงสุด 5 คน (View v_player_stats)
select display_name, games_played, total_score, levels_cleared
from v_player_stats
order by total_score desc
limit 5;
