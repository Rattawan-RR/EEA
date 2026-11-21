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
