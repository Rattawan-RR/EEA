-- =====================================================================
--  Bubble Rescue (กลุ่ม EEA) : ไฟล์ 06 : ชุดทดสอบอัตโนมัติ
--  วิธีใช้ : วางทั้งไฟล์ใน SQL Editor แล้วกด Run → ได้ตารางผล PASS/FAIL
--  ข้อมูลที่สร้างระหว่างทดสอบจะถูกยกเลิก (rollback) ทั้งหมด
-- =====================================================================

create temp table if not exists eea_test_results (no int, test_case text, expected text, actual text, result text);
truncate eea_test_results;

do $$
declare
  res  jsonb := '[]'::jsonb;   -- ผลการทดสอบ (ตัวแปรไม่ถูก rollback)
  n    int := 0;
  pid  int;
  v    bigint;
  ok   boolean;
  msg  text;
begin
  begin  -- ทุกอย่างในช่วงนี้จะถูก rollback ตอนท้าย

    -- TC01 โครงสร้าง : มี 3 ตาราง และ Foreign Key 2 รายการ
    select count(*) into v from information_schema.table_constraints
     where table_schema = 'public' and constraint_type = 'FOREIGN KEY';
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'โครงสร้าง: ตาราง levels, players, scores และ Foreign Key',
      'exp', 'FK 2 รายการ', 'act', 'FK ' || v || ' รายการ', 'ok', v = 2);

    -- TC02 ข้อมูลตัวอย่าง ≥ 10 แถว
    select (select count(*) from levels) + (select count(*) from players) + (select count(*) from scores) into v;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลตัวอย่างรวม 3 ตาราง',
      'exp', '≥ 10 แถว', 'act', v || ' แถว', 'ok', v >= 10);

    -- TC03 [C] เพิ่มผู้เล่น
    insert into players (username, display_name, avatar) values ('tc_tester', 'ผู้ทดสอบ', '🤖') returning player_id into pid;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', '[C] INSERT ผู้เล่นใหม่',
      'exp', 'ได้ player_id', 'act', 'player_id = ' || pid, 'ok', pid is not null);

    -- TC04 [R] ค้นหาผู้เล่นที่เพิ่ม
    select count(*) into v from players where username = 'tc_tester';
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', '[R] SELECT ผู้เล่นตาม username',
      'exp', 'พบ 1 แถว', 'act', 'พบ ' || v || ' แถว', 'ok', v = 1);

    -- TC05 [U] แก้ชื่อที่แสดง
    update players set display_name = 'ผู้ทดสอบ (แก้ไขแล้ว)' where player_id = pid;
    select display_name into msg from players where player_id = pid;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', '[U] UPDATE ชื่อที่แสดง',
      'exp', 'ชื่อเปลี่ยน', 'act', msg, 'ok', msg = 'ผู้ทดสอบ (แก้ไขแล้ว)');

    -- TC06 [C] บันทึกผลการเล่น แล้วปรากฏในอันดับ
    insert into scores (player_id, level_id, score, coins, hearts_left, time_used_sec, is_cleared)
    values (pid, (select level_id from levels where slug = 'meadow'), 9670, 40, 3, 58.5, true);
    select rank into v from v_leaderboard where player_id = pid and level_slug = 'meadow';
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', '[C] INSERT ผลการเล่น และอ่านจาก v_leaderboard',
      'exp', 'มีอันดับ', 'act', 'อันดับที่ ' || v, 'ok', v is not null);

    -- TC07–TC12 ข้อมูลไม่ถูกต้อง : ต้องถูกฐานข้อมูลปฏิเสธ
    begin insert into players (username, display_name) values ('tc_tester', 'ซ้ำ'); ok := false; msg := 'บันทึกได้';
    exception when unique_violation then ok := true; msg := 'unique_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: username ซ้ำ', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    begin insert into players (username, display_name) values ('Bad Name!', 'ทดสอบ'); ok := false; msg := 'บันทึกได้';
    exception when check_violation then ok := true; msg := 'check_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: username มีตัวพิมพ์ใหญ่และช่องว่าง', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    begin insert into scores (player_id, level_id, score, hearts_left, time_used_sec) values (pid, 1, 500, 5, 30); ok := false; msg := 'บันทึกได้';
    exception when check_violation then ok := true; msg := 'check_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: hearts_left = 5 (เกิน 0-3)', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    begin insert into scores (player_id, level_id, score, hearts_left, time_used_sec, is_cleared) values (pid, 1, 500, 0, 30, true); ok := false; msg := 'บันทึกได้';
    exception when check_violation then ok := true; msg := 'check_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: ผ่านด่านแต่หัวใจเหลือ 0', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    begin insert into scores (player_id, level_id, score, time_used_sec) values (pid, 1, -10, 30); ok := false; msg := 'บันทึกได้';
    exception when check_violation then ok := true; msg := 'check_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: คะแนนติดลบ', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    begin insert into scores (player_id, level_id, score, time_used_sec) values (999999, 1, 100, 30); ok := false; msg := 'บันทึกได้';
    exception when foreign_key_violation then ok := true; msg := 'foreign_key_violation'; end;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ข้อมูลผิด: player_id ที่ไม่มีอยู่จริง', 'exp', 'ถูกปฏิเสธ', 'act', msg, 'ok', ok);

    -- TC13–TC14 สิทธิ์ของหน้าเว็บ (บทบาท anon)
    ok := not has_table_privilege('anon', 'levels', 'INSERT') and not has_table_privilege('anon', 'levels', 'UPDATE')
      and not has_table_privilege('anon', 'levels', 'DELETE') and not has_table_privilege('anon', 'scores', 'UPDATE')
      and not has_table_privilege('anon', 'scores', 'DELETE');
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'สิทธิ์: หน้าเว็บแก้ไข levels และแก้/ลบ scores ไม่ได้',
      'exp', 'ไม่มีสิทธิ์', 'act', case when ok then 'ไม่มีสิทธิ์' else 'มีสิทธิ์' end, 'ok', ok);

    select count(*) into v from pg_class where relname in ('levels', 'players', 'scores') and relrowsecurity;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'สิทธิ์: เปิด Row Level Security',
      'exp', '3 ตาราง', 'act', v || ' ตาราง', 'ok', v = 3);

    -- TC15 [D] ลบผู้เล่น แล้วผลการเล่นถูกลบตาม (CASCADE)
    delete from players where player_id = pid;
    select count(*) into v from scores where player_id = pid;
    n := n + 1; res := res || jsonb_build_object('no', n, 'tc', '[D] DELETE ผู้เล่น และผลการเล่นถูกลบตาม',
      'exp', 'ผลการเล่นเหลือ 0', 'act', 'เหลือ ' || v || ' แถว', 'ok', v = 0 and not exists (select 1 from players where player_id = pid));

    raise exception 'EEA_ROLLBACK_TESTS';
  exception when others then
    if sqlerrm <> 'EEA_ROLLBACK_TESTS' then
      n := n + 1; res := res || jsonb_build_object('no', n, 'tc', 'ERROR ระหว่างทดสอบ', 'exp', '-', 'act', sqlerrm, 'ok', false);
    end if;
  end;

  insert into eea_test_results
  select (x->>'no')::int, x->>'tc', x->>'exp', x->>'act', case when (x->>'ok')::boolean then 'PASS ✅' else 'FAIL ❌' end
  from jsonb_array_elements(res) x;
end $$;

select no as "ลำดับ", test_case as "กรณีทดสอบ", expected as "ผลที่คาดหวัง", actual as "ผลที่ได้จริง", result as "ผล"
from eea_test_results order by no;
