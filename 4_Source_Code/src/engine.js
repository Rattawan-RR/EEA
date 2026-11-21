/* =====================================================================
   EEA Arcade — engine.js : โครงเกมกลาง (ลูปเกม อินพุต อนุภาค ตัวช่วยวาด)
   ===================================================================== */
'use strict';
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const hash1 = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function hex2rgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function mixColor(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; }
function outlined(ctx, text, x, y, size, fill = '#fff', stroke = '#4a2c12', align = 'center', weight = 700) {
  ctx.save(); ctx.font = `${weight} ${size}px Mali, Kanit, Tahoma, sans-serif`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, size / 6); ctx.strokeStyle = stroke; ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y); ctx.restore();
}
function drawCloud(ctx, x, y, s, a = 1) {
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 22 * s, 0, TAU); ctx.arc(x + 26 * s, y - 12 * s, 28 * s, 0, TAU); ctx.arc(x + 56 * s, y - 2 * s, 22 * s, 0, TAU);
  ctx.arc(x + 30 * s, y + 8 * s, 22 * s, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(190,220,250,.35)'; ctx.beginPath(); ctx.ellipse(x + 28 * s, y + 16 * s, 46 * s, 8 * s, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawSakuraTree(ctx, x, y, s, seed) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#8a5a3c'; ctx.lineCap = 'round';
  ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-4, -30, 2, -58); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(1, -40); ctx.quadraticCurveTo(16, -52, 22, -66); ctx.moveTo(0, -46); ctx.quadraticCurveTo(-14, -56, -20, -64); ctx.stroke();
  const cols = ['#ffb3cc', '#ffc7da', '#ff9dbf', '#ffd6e4'];
  const blobs = [[-22, -70, 22], [2, -84, 26], [24, -70, 22], [-8, -62, 18], [14, -60, 18], [-30, -58, 14], [32, -58, 13]];
  blobs.forEach((b, i) => { ctx.fillStyle = cols[(i + Math.floor(seed * 4)) % 4]; ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, TAU); ctx.fill(); });
  ctx.fillStyle = 'rgba(255,255,255,.7)';
  for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-26 + hash1(seed * 9 + i) * 52, -92 + hash1(seed * 7 + i) * 38, 2.2, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawRoundTree(ctx, x, y, s, c1 = '#69c27a', c2 = '#88d68f') {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#9a6a48'; rrect(ctx, -5, -34, 10, 34, 4); ctx.fill();
  ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(0, -52, 26, 0, TAU); ctx.arc(-16, -40, 18, 0, TAU); ctx.arc(16, -40, 18, 0, TAU); ctx.fill();
  ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(-6, -60, 12, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawFlower(ctx, x, y, r, petal = '#ff8fb8', center = '#ffd84d') {
  ctx.fillStyle = petal;
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * .75, 0, TAU); ctx.fill(); }
  ctx.fillStyle = center; ctx.beginPath(); ctx.arc(x, y, r * .6, 0, TAU); ctx.fill();
}
function drawStar(ctx, x, y, r, rot = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot - Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .48 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath();
}
function drawHeart(ctx, x, y, s, full = true) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8); ctx.bezierCurveTo(8, -16, 14, -4, 0, 6); ctx.closePath();
  ctx.fillStyle = full ? '#ff5d7a' : 'rgba(255,255,255,.55)'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = '#4a2c12'; ctx.stroke();
  if (full) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-5, -6, 2.6, 1.8, -.6, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function circleRect(cx, cy, r, x, y, w, h) {
  const nx = clamp(cx, x, x + w), ny = clamp(cy, y, y + h);
  return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
}
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// ---------------------------------------------------------------------
class GameBase {
  constructor(canvas, hooks = {}) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.W = 960; this.H = 540; this.hooks = hooks; this.demo = !!hooks.demo; this.best = hooks.best || 0;
    this.state = this.demo ? 'demo' : 'ready';
    this.time = 0; this.elapsed = 0; this.shake = 0; this.flash = 0; this.held = {}; this.parts = []; this.floaters = [];
    this._frame = this._frame.bind(this); this._last = performance.now();
    this.resize(); this.reset();
    this._onResize = () => this.resize(); addEventListener('resize', this._onResize);
    this._raf = requestAnimationFrame(this._frame);
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1) * (this.demo ? .7 : 1);
    this.dpr = dpr; this.cv.width = Math.round(this.W * dpr); this.cv.height = Math.round(this.H * dpr);
  }
  destroy() { cancelAnimationFrame(this._raf); removeEventListener('resize', this._onResize); this.dead = true; }
  _frame(now) {
    if (this.dead) return;
    const dt = Math.min(1 / 30, (now - this._last) / 1000); this._last = now; this.time += dt;
    if (this.state === 'playing') { this.elapsed += dt; this.update(dt); }
    else if (this.state === 'demo') this.update(dt);
    else if (this.state === 'dying' || this.state === 'win') this.updateEnd(dt);
    else if (this.state === 'ready') this.idle && this.idle(dt);
    this.shake = Math.max(0, this.shake - dt * 30); this.flash = Math.max(0, this.flash - dt * 2.5);
    this._updParts(dt);
    const c = this.ctx; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.save();
    if (this.shake > 0) c.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
    this.render(c);
    this._drawParts(c);
    c.restore();
    if (!this.demo) this.hud(c);
    if (this.flash > 0) { c.fillStyle = `rgba(255,255,255,${this.flash * .6})`; c.fillRect(0, 0, this.W, this.H); }
    if (this.state === 'ready') this.panel(c, this.meta.title, this.meta.hint1, this.meta.hint2);
    if (this.state === 'paused') this.panel(c, 'หยุดชั่วคราว', 'แตะหน้าจอ หรือกด Space เพื่อเล่นต่อ', '');
    this._raf = requestAnimationFrame(this._frame);
  }
  panel(c, title, l1, l2) {
    c.save(); c.fillStyle = 'rgba(25,40,70,.28)'; c.fillRect(0, 0, this.W, this.H);
    const w = 560, h = l2 ? 220 : 190, x = (this.W - w) / 2, y = (this.H - h) / 2 - 10, bob = Math.sin(this.time * 3) * 4;
    c.shadowColor = 'rgba(20,40,80,.35)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
    c.fillStyle = 'rgba(255,255,255,.95)'; rrect(c, x, y + bob, w, h, 30); c.fill(); c.shadowColor = 'transparent';
    outlined(c, title, this.W / 2, y + 62 + bob, 52, '#f8b445');
    c.fillStyle = '#2c3548'; c.font = '600 22px Mali, Tahoma, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(l1, this.W / 2, y + 122 + bob);
    if (l2) { c.fillStyle = '#6d7891'; c.font = '500 18px Mali, Tahoma, sans-serif'; c.fillText(l2, this.W / 2, y + 158 + bob); }
    const pulse = .6 + .4 * Math.sin(this.time * 5);
    c.globalAlpha = pulse; c.fillStyle = '#3f9fe6'; c.font = '700 17px Mali, Tahoma, sans-serif';
    c.fillText(this.state === 'paused' ? '▶ เล่นต่อ' : '▶ แตะเพื่อเริ่มเกม', this.W / 2, y + h - 26 + bob);
    c.restore();
  }
  // ---------- อินพุต ----------
  press(a) {
    if (this.demo) return;
    Sound.ensure(); this.held[a] = true;
    if (this.state === 'ready') { if (a !== 'down') { this.state = 'playing'; this.elapsed = 0; this.onStart && this.onStart(); } return; }
    if (this.state === 'paused') { if (a === 'jump' || a === 'start') this.state = 'playing'; return; }
    if (this.state === 'playing') this.onPress && this.onPress(a);
  }
  release(a) { this.held[a] = false; this.onRelease && this.onRelease(a); }
  pause() { if (this.state === 'playing') { this.state = 'paused'; this.held = {}; } }
  restart() { this.parts = []; this.floaters = []; this.held = {}; this.shake = 0; this.flash = 0; this.elapsed = 0; this.reset(); this.state = 'ready'; }
  finish(result) { if (this.state === 'over') return; this.state = 'over'; this.hooks.onOver && this.hooks.onOver(result); }
  // ---------- อนุภาค ----------
  burst(x, y, n, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = o.angle !== undefined ? o.angle + rand(-o.spread || -1, o.spread || 1) : rand(0, TAU), sp = rand(o.min || 60, o.max || 220);
      this.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(.4, o.life || .9), t: 0, size: rand(o.s1 || 3, o.s2 || 7), color: Array.isArray(o.color) ? o.color[i % o.color.length] : (o.color || '#fff'), g: o.g ?? 400, shape: o.shape || 'circle', rot: rand(0, TAU), vr: rand(-8, 8), world: o.world });
    }
  }
  floatText(text, x, y, color = '#fff', size = 26) { this.floaters.push({ text, x, y, color, size, t: 0 }); }
  _updParts(dt) {
    for (const p of this.parts) { p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    this.parts = this.parts.filter(p => p.t < p.life);
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < 1);
  }
  _drawParts(c) {
    const ox = this.camX || 0;
    for (const p of this.parts) {
      const a = 1 - p.t / p.life; c.globalAlpha = a; c.fillStyle = p.color; const x = p.world ? p.x - ox : p.x;
      if (p.shape === 'star') { drawStar(c, x, p.y, p.size, p.rot); c.fill(); }
      else if (p.shape === 'petal') { c.save(); c.translate(x, p.y); c.rotate(p.rot); c.beginPath(); c.ellipse(0, 0, p.size, p.size * .55, 0, 0, TAU); c.fill(); c.restore(); }
      else if (p.shape === 'rect') { c.save(); c.translate(x, p.y); c.rotate(p.rot); c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); c.restore(); }
      else { c.beginPath(); c.arc(x, p.y, p.size * (0.4 + a * .6), 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
    for (const f of this.floaters) { c.globalAlpha = 1 - f.t; outlined(c, f.text, f.x - (f.world ? ox : 0), f.y - f.t * 50, f.size, f.color); }
    c.globalAlpha = 1;
  }
  hudPill(c, x, y, w, icon, text, align = 'left') {
    c.save(); c.fillStyle = 'rgba(255,255,255,.88)'; rrect(c, x, y, w, 42, 21); c.fill();
    c.font = '24px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(icon, x + 10, y + 22);
    c.fillStyle = '#2c3548'; c.font = '700 21px Mali, Tahoma, sans-serif'; c.fillText(text, x + 44, y + 22); c.restore();
  }
}
