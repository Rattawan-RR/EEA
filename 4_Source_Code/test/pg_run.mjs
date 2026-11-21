// รัน SQL จริงบน PostgreSQL (PGlite = PostgreSQL แบบ WASM) เพื่อตรวจสคริปต์
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
export async function freshDb() {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin;`);
  await db.exec(fs.readFileSync(root + 'database/00_setup_all.sql', 'utf8'));
  return db;
}
if (process.argv[2] === 'smoke') {
  const db = await freshDb();
  console.log((await db.query(`select version()`)).rows[0].version);
  for (const t of ['levels', 'players', 'scores']) console.log(t, (await db.query(`select count(*)::int c from ${t}`)).rows[0].c);
  console.log((await db.query(`select level_slug, rank::int, display_name, best_score from v_leaderboard where rank <= 2 order by level_no, rank`)).rows);
  // ทดสอบสิทธิ์ของ anon (เหมือนหน้าเว็บ)
  await db.exec('set role anon');
  const ins = await db.query(`insert into players (username, display_name, avatar) values ('anon_test','ทดสอบ','🤖') returning player_id`);
  const pid = ins.rows[0].player_id; console.log('anon insert player ok', pid);
  await db.query(`insert into scores (player_id, level_id, score, coins, hearts_left, time_used_sec, is_cleared) values ($1, 1, 9000, 40, 2, 60, true)`, [pid]);
  console.log('anon insert score ok');
  console.log('anon update display_name', (await db.query(`update players set display_name = 'แก้แล้ว' where player_id = $1 returning display_name`, [pid])).rows);
  for (const [label, sql] of [['update username', `update players set username = 'zzz' where player_id = ${pid}`], ['update levels', `update levels set difficulty = 5`], ['insert levels', `insert into levels (level_no, slug, name_th, total_coins) values (9,'x','x',1)`], ['delete scores', `delete from scores`], ['update scores', `update scores set score = 1`]]) {
    try { await db.query(sql); console.log('FAIL anon could', label); } catch (e) { console.log('OK denied', label, '-', e.message); }
  }
  const del = await db.query(`delete from players where player_id = $1 returning username`, [pid]); console.log('anon delete', del.rows);
  console.log('scores left', (await db.query(`select count(*)::int c from scores where player_id = $1`, [pid])).rows[0]);
  console.log('anon view', (await db.query(`select count(*)::int c from v_player_stats`)).rows[0]);
  await db.exec('reset role');
}
