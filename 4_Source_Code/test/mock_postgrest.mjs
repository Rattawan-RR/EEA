// จำลอง Supabase Data API (PostgREST) บน PostgreSQL (PGlite) เพื่อทดสอบเส้นทาง SupabaseBackend
// รองรับ GET / POST / PATCH / DELETE บนตารางและ View ด้วยสิทธิ์บทบาท anon
import http from 'node:http';
import { freshDb } from './pg_run.mjs';
const db = await freshDb();
let q = Promise.resolve();
const run = fn => (q = q.then(fn, fn));
const ident = s => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad ident ' + s); return s; };
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Range' };
const send = (res, status, obj, extra = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...cors, ...extra }); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, 'Access-Control-Allow-Headers': 'apikey, content-type, authorization, accept, prefer', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS' }); return res.end(); }
  if (!req.headers.apikey) return send(res, 401, { message: 'No API key found in request' });
  let body = ''; req.on('data', c => body += c); req.on('end', () => run(async () => {
    const u = new URL(req.url, 'http://x'), rel = ident(u.pathname.replace(/^\/rest\/v1\//, '')), prefer = req.headers.prefer || '';
    try {
      let cols = '*', where = [], vals = [], order = '', limit = '';
      for (const [k, v] of u.searchParams) {
        if (k === 'select') cols = v === '*' ? '*' : v.split(',').map(ident).join(', ');
        else if (k === 'order') order = ' order by ' + v.split(',').map(p => { const [c, d] = p.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc'); }).join(', ');
        else if (k === 'limit') limit = ' limit ' + parseInt(v);
        else if (v.startsWith('eq.')) { vals.push(v.slice(3)); where.push(`${ident(k)}::text = $${vals.length}`); }
      }
      const W = where.length ? ' where ' + where.join(' and ') : '';
      await db.exec('set role anon');
      let rows, extra = {};
      if (req.method === 'GET') {
        rows = (await db.query(`select ${cols} from ${rel}${W}${order}${limit}`, vals)).rows;
        if (/count=exact/.test(prefer)) { const n = (await db.query(`select count(*)::int n from ${rel}${W}`, vals)).rows[0].n; extra['Content-Range'] = `0-${Math.max(0, rows.length - 1)}/${n}`; }
      } else if (req.method === 'POST') {
        const o = JSON.parse(body || '{}'), ks = Object.keys(o);
        rows = (await db.query(`insert into ${rel} (${ks.map(ident).join(', ')}) values (${ks.map((_, i) => '$' + (i + 1)).join(', ')}) returning *`, ks.map(k => o[k]))).rows;
      } else if (req.method === 'PATCH') {
        const o = JSON.parse(body || '{}'), ks = Object.keys(o);
        rows = (await db.query(`update ${rel} set ${ks.map((k, i) => `${ident(k)} = $${vals.length + i + 1}`).join(', ')}${W} returning *`, [...vals, ...ks.map(k => o[k])])).rows;
      } else if (req.method === 'DELETE') {
        rows = (await db.query(`delete from ${rel}${W} returning *`, vals)).rows;
      }
      await db.exec('reset role');
      send(res, req.method === 'POST' ? 201 : 200, /return=minimal/.test(prefer) ? null : rows, extra);
    } catch (e) {
      try { await db.exec('reset role'); } catch { }
      const st = e.code === '42501' ? 401 : e.code === '23505' ? 409 : 400;
      send(res, st, { code: e.code, message: e.message, details: e.detail || null, hint: null });
    }
  }));
}).listen(8787, () => console.log('mock PostgREST on :8787'));
