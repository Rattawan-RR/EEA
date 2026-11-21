// ดึง Data Dictionary จากฐานข้อมูลจริง (หลังรันสคริปต์) → data/dictionary.json
import { freshDb } from '../test/pg_run.mjs';
import fs from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const db = await freshDb();
const cols = (await db.query(`
select c.relname as tbl, obj_description(c.oid) as tdesc, a.attnum, a.attname as col,
       format_type(a.atttypid, a.atttypmod) as type, a.attnotnull as notnull, a.attidentity as ident,
       pg_get_expr(d.adbin, d.adrelid) as def, col_description(c.oid, a.attnum) as descr
from pg_class c join pg_namespace n on n.oid = c.relnamespace
join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
where n.nspname = 'public' and c.relkind = 'r' order by c.relname, a.attnum`)).rows;
const cons = (await db.query(`
select c.relname as tbl, k.contype, k.conname, pg_get_constraintdef(k.oid) as def,
       array(select a.attname from unnest(k.conkey) u join pg_attribute a on a.attrelid=k.conrelid and a.attnum=u) as cols,
       (select relname from pg_class where oid = k.confrelid) as ref
from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
where n.nspname='public'`)).rows;
function cleanCheck(d) {
  let x = d.replace(/^CHECK\s*/, '').replace(/::(text|character varying|bpchar|numeric|integer)(\[\])?/g, '');
  for (let i = 0; i < 5; i++) { x = x.replace(/\((\w+)\)/g, '$1').replace(/\(('[^']*')\)/g, '$1'); }
  while (/^\(.*\)$/.test(x)) { let depth = 0, ok = true; for (let i = 0; i < x.length; i++) { if (x[i] === '(') depth++; else if (x[i] === ')') depth--; if (depth === 0 && i < x.length - 1) { ok = false; break; } } if (!ok) break; x = x.slice(1, -1); }
  return x.replace('TRIM(BOTH FROM display_name)', 'trim(display_name)');
}
const order = ['levels', 'players', 'scores'];
const out = order.map(t => {
  const cs = cons.filter(c => c.tbl === t);
  return {
    table: t, description: cols.find(c => c.tbl === t).tdesc,
    columns: cols.filter(c => c.tbl === t).map(c => {
      const keys = [];
      if (cs.some(k => k.contype === 'p' && k.cols.includes(c.col))) keys.push('PK');
      cs.filter(k => k.contype === 'f' && k.cols.includes(c.col)).forEach(k => keys.push('FK → ' + k.ref));
      if (cs.some(k => k.contype === 'u' && k.cols.length === 1 && k.cols[0] === c.col)) keys.push('UNIQUE');
      const checks = cs.filter(k => k.contype === 'c' && k.cols.length === 1 && k.cols[0] === c.col)
        .map(k => cleanCheck(k.def));
      return { name: c.col, type: c.type, nullable: !c.notnull, default: c.ident === 'a' ? 'IDENTITY' : (c.def || ''), keys: keys.join(', '), check: checks.join('; '), description: c.descr || '' };
    })
  };
});
fs.writeFileSync(root + 'data/dictionary.json', JSON.stringify(out, null, 1));
console.log(out.map(t => t.table + ':' + t.columns.length).join(' '));

