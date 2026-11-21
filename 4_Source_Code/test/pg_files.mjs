import { freshDb } from './pg_run.mjs';
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const db = await freshDb();
const crud = await db.exec(fs.readFileSync(root + 'database/05_crud_demo.sql', 'utf8'));
console.log('05 statements:', crud.length);
crud.forEach((r, i) => { if (r.rows.length) console.log('#' + i, JSON.stringify(r.rows.slice(0, 3))); });

const t = await db.exec(fs.readFileSync(root + 'database/06_test_cases.sql', 'utf8'));
const last = t[t.length - 1].rows;
console.table(last.map(r => ({ n: r['ลำดับ'], tc: r['กรณีทดสอบ'], act: r['ผลที่ได้จริง'], res: r['ผล'] })));
fs.writeFileSync(root + 'test/sql_test_results.json', JSON.stringify(last, null, 1));
// rerun tests to verify rollback/idempotent
const t2 = await db.exec(fs.readFileSync(root + 'database/06_test_cases.sql', 'utf8'));
console.log('rerun pass:', t2[t2.length-1].rows.filter(r => r['ผล'].startsWith('PASS')).length, '/', t2[t2.length-1].rows.length);
console.log('players after tests:', (await db.query('select count(*)::int c from players')).rows[0].c);
