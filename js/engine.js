/* =====================================================================
   Bubble Rescue — js/engine.js
   หน้าที่ : โครงเกมกลาง (Game Loop, Input, Particles, ตัวช่วยวาดฉากบน Canvas)
   เชื่อมโยง :
     - ใช้ Sound จาก js/core.js
     - ถูกสืบทอดโดยคลาส BubbleGame ใน js/game_bubble.js (BubbleGame extends GameBase)
     - ถูกสร้างอินสแตนซ์โดย loadHome() (demo: true) และ openGame() (demo: false) ใน js/app.js
   ===================================================================== */
'use strict';

const TAU = Math.PI * 2; // ค่าคงที่ 2*PI (360 องศาในหน่วยเรเดียน สำหรับวาดวงกลม)
const rand = (min, max) => min + Math.random() * (max - min); // สุ่มเลขทศนิยมในช่วง [min, max]
const hash1 = n => {
  // ฟังก์ชันสุ่มแบบคงที่จากเลข n เพื่อให้ก้อนเมฆ ภูเขา และดอกไม้อยู่ตำแหน่งเดิมเสมอ
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// =====================================================================
//  1. ตัวช่วยวาดรูปทรงบน Canvas
// =====================================================================
function rrect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function outlined(ctx, text, x, y, size, fill = '#fff', stroke = '#4a2c12', align = 'center', weight = 700) {
  ctx.save();
  ctx.font = `${weight} ${size}px Mali, Kanit, Tahoma, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(4, size / 6);
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawCloud(ctx, x, y, scale, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x, y, 22 * scale, 0, TAU);
  ctx.arc(x + 26 * scale, y - 12 * scale, 28 * scale, 0, TAU);
  ctx.arc(x + 56 * scale, y - 2 * scale, 22 * scale, 0, TAU);
  ctx.arc(x + 30 * scale, y + 8 * scale, 22 * scale, 0, TAU);
  ctx.fill();

  ctx.fillStyle = 'rgba(190, 220, 250, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 28 * scale, y + 16 * scale, 46 * scale, 8 * scale, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawSakuraTree(ctx, x, y, scale, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // ลำต้นและกิ่ง
  ctx.strokeStyle = '#8a5a3c';
  ctx.lineCap = 'round';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-4, -30, 2, -58);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(1, -40);
  ctx.quadraticCurveTo(16, -52, 22, -66);
  ctx.moveTo(0, -46);
  ctx.quadraticCurveTo(-14, -56, -20, -64);
  ctx.stroke();

  // พุ่มดอกซากุระ
  const colors = ['#ffb3cc', '#ffc7da', '#ff9dbf', '#ffd6e4'];
  const blobs = [
    [-22, -70, 22], [2, -84, 26], [24, -70, 22],
    [-8, -62, 18], [14, -60, 18], [-30, -58, 14], [32, -58, 13]
  ];
  blobs.forEach(([bx, by, br], idx) => {
    ctx.fillStyle = colors[(idx + Math.floor(seed * 4)) % 4];
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, TAU);
    ctx.fill();
  });

  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(-26 + hash1(seed * 9 + i) * 52, -92 + hash1(seed * 7 + i) * 38, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawRoundTree(ctx, x, y, scale, mainColor = '#69c27a', lightColor = '#88d68f') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#9a6a48';
  rrect(ctx, -5, -34, 10, 34, 4);
  ctx.fill();

  ctx.fillStyle = mainColor;
  ctx.beginPath();
  ctx.arc(0, -52, 26, 0, TAU);
  ctx.arc(-16, -40, 18, 0, TAU);
  ctx.arc(16, -40, 18, 0, TAU);
  ctx.fill();

  ctx.fillStyle = lightColor;
  ctx.beginPath();
  ctx.arc(-6, -60, 12, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawFlower(ctx, x, y, radius, petalColor = '#ff8fb8', centerColor = '#ffd84d') {
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, radius * 0.75, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.6, 0, TAU);
  ctx.fill();
}

function drawStar(ctx, x, y, radius, rotation = 0) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = rotation - Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? radius * 0.48 : radius;
    ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
}

function drawHeart(ctx, x, y, scale, full = true) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8);
  ctx.bezierCurveTo(8, -16, 14, -4, 0, 6);
  ctx.closePath();

  ctx.fillStyle = full ? '#ff5d7a' : 'rgba(255, 255, 255, 0.55)';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#4a2c12';
  ctx.stroke();

  if (full) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.ellipse(-5, -6, 2.6, 1.8, -0.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

const overlap = (a, b) =>
  a.x < b.x + b.w &&
  a.x + a.w > b.x &&
  a.y < b.y + b.h &&
  a.y + a.h > b.y;

// =====================================================================
//  2. คลาสพื้นฐานของเกม (Game Loop, Input, Particles, Overlay Panels)
// =====================================================================
class GameBase {
  /**
   * @param {HTMLCanvasElement} canvas - แคนวาสที่จะวาดเกมลงไป (#gameCanvas หรือ canvas[data-prev])
   * @param {Object} hooks - { demo, level, best, onOver } ที่ส่งมาจาก app.js
   */
  constructor(canvas, hooks = {}) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 960;                        // ความกว้างมาตรฐานภายในเกม
    this.H = 540;                        // ความสูงมาตรฐานภายในเกม (สัดส่วน 16:9)
    this.hooks = hooks;
    this.demo = !!hooks.demo;            // true = ภาพตัวอย่างนิ่งหน้าแรก, false = เล่นเกมจริง
    this.best = hooks.best || 0;
    this.state = this.demo ? 'demo' : 'ready';

    this.time = 0;                       // เวลาสะสมตั้งแต่เปิดเกม (ใช้วาดแอนิเมชัน)
    this.elapsed = 0;                    // เวลาที่ใช้เล่นจริงในรอบนี้ (ใช้นับถอยหลังและคิดคะแนน)
    this.shake = 0;                      // แรงสั่นของจอเมื่อโดนโจมตี
    this.flash = 0;                      // แสงวาบหน้าจอเมื่อโดนโจมตี
    this.held = {};                      // เก็บปุ่มที่กำลังกดค้างอยู่ (เช่น left, right, jump)
    this.parts = [];                     // รายการอนุภาค (ดาว เศษกระดาษ)
    this.floaters = [];                  // ข้อความคะแนนลอย (+100, +250)

    this._frame = this._frame.bind(this);
    this._last = performance.now();
    this.resize();                       // ปรับความละเอียด Canvas ตามหน้าจอ
    this.reset();                        // เรียก BubbleGame.reset() ใน game_bubble.js เพื่อสร้างด่าน

    this._onResize = () => {
      this.resize();
      if (this.demo) this.renderStatic();
    };
    addEventListener('resize', this._onResize);

    // หน้าต่างตัวอย่างบนหน้าแรก: วาดเป็นภาพนิ่ง 1 เฟรม ไม่ต้องวนลูปขยับ
    if (this.demo) {
      this.renderStatic();
    } else {
      // โหมดเล่นจริง: เริ่ม Game Loop เรียก _frame() ต่อเนื่อง ~60 ครั้ง/วินาที
      this._raf = requestAnimationFrame(this._frame);
    }
  }

  // วาดภาพตัวอย่าง 1 เฟรมแบบนิ่ง (ใช้เมื่อ demo === true)
  renderStatic() {
    if (this.dead) return;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.render(c); // เรียก BubbleGame.render() ใน game_bubble.js
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1) * (this.demo ? 0.7 : 1);
    this.dpr = dpr;
    this.cv.width = Math.round(this.W * dpr);
    this.cv.height = Math.round(this.H * dpr);
  }

  // หยุดลูปและลบ Event Listener เมื่อเปลี่ยนหน้า (ถูกเรียกโดย stopGame() / stopPreviews() ใน app.js)
  destroy() {
    if (this._raf) cancelAnimationFrame(this._raf);
    removeEventListener('resize', this._onResize);
    this.dead = true;
  }

  // ลูปหลักของเกม (รันทุกเฟรมผ่าน requestAnimationFrame)
  _frame(now) {
    if (this.dead) return;
    const dt = Math.min(1 / 30, (now - this._last) / 1000); // คำนวณเวลาที่ผ่านไปของเฟรม (Delta Time)
    this._last = now;
    this.time += dt;

    // อัปเดตลอจิกตามสถานะปัจจุบัน -> เรียกเมธอดของ BubbleGame ใน game_bubble.js
    if (this.state === 'playing') {
      this.elapsed += dt;
      this.update(dt);
    } else if (this.state === 'demo') {
      this.update(dt);
    } else if (this.state === 'dying' || this.state === 'win') {
      this.updateEnd(dt);
    } else if (this.state === 'ready' && this.idle) {
      this.idle(dt);
    }

    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this._updParts(dt);

    // วาดภาพฉาก + อนุภาค + HUD ลงบน Canvas
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.save();
    if (this.shake > 0) {
      c.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
    }
    this.render(c);
    this._drawParts(c);
    c.restore();

    if (!this.demo) this.hud(c); // วาดหัวใจ เหรียญ คะแนน และแถบเส้นชัย
    if (this.flash > 0) {
      c.fillStyle = `rgba(255, 255, 255, ${this.flash * 0.6})`;
      c.fillRect(0, 0, this.W, this.H);
    }
    if (this.state === 'ready') {
      this.panel(c, this.meta.title, this.meta.hint1, this.meta.hint2);
    }
    if (this.state === 'paused') {
      this.panel(c, 'หยุดชั่วคราว', 'แตะหน้าจอ หรือกด Space เพื่อเล่นต่อ', '');
    }

    this._raf = requestAnimationFrame(this._frame);
  }

  panel(c, title, line1, line2) {
    c.save();
    c.fillStyle = 'rgba(25, 40, 70, 0.28)';
    c.fillRect(0, 0, this.W, this.H);

    const width = 560;
    const height = line2 ? 220 : 190;
    const x = (this.W - width) / 2;
    const y = (this.H - height) / 2 - 10;
    const bob = Math.sin(this.time * 3) * 4;

    c.shadowColor = 'rgba(20, 40, 80, 0.35)';
    c.shadowBlur = 30;
    c.shadowOffsetY = 10;
    c.fillStyle = 'rgba(255, 255, 255, 0.95)';
    rrect(c, x, y + bob, width, height, 30);
    c.fill();
    c.shadowColor = 'transparent';

    outlined(c, title, this.W / 2, y + 62 + bob, 50, '#f8b445');

    c.fillStyle = '#2c3548';
    c.font = '600 22px Mali, Tahoma, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(line1, this.W / 2, y + 122 + bob);

    if (line2) {
      c.fillStyle = '#6d7891';
      c.font = '500 18px Mali, Tahoma, sans-serif';
      c.fillText(line2, this.W / 2, y + 158 + bob);
    }

    const pulse = 0.6 + 0.4 * Math.sin(this.time * 5);
    c.globalAlpha = pulse;
    c.fillStyle = '#3f9fe6';
    c.font = '700 17px Mali, Tahoma, sans-serif';
    const ctaText = this.state === 'paused' ? 'กด Space หรือแตะเพื่อเล่นต่อ' : 'แตะหน้าจอ หรือกด Space เพื่อเริ่มเกม';
    c.fillText(ctaText, this.W / 2, y + height - 26 + bob);
    c.restore();
  }

  // ---------- จัดการอินพุต (ถูกเรียกจาก bindKeys() และปุ่มสัมผัสใน app.js) ----------
  press(action) {
    if (this.demo) return;
    Sound.ensure();
    this.held[action] = true;

    if (this.state === 'ready') { // กดครั้งแรกเพื่อเริ่มเล่นเกม
      if (action !== 'down') {
        this.state = 'playing';
        this.elapsed = 0;
        if (this.onStart) this.onStart();
      }
      return;
    }

    if (this.state === 'paused') { // กด Space/Enter เพื่อเล่นต่อจากที่พักไว้
      if (action === 'jump' || action === 'start') {
        this.state = 'playing';
      }
      return;
    }

    if (this.state === 'playing' && this.onPress) {
      this.onPress(action); // ส่งต่อให้ BubbleGame.onPress() (เช่น สั่งกระโดด)
    }
  }

  release(action) {
    this.held[action] = false;
    if (this.onRelease) this.onRelease(action);
  }

  pause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.held = {};
    }
  }

  restart() { // รีเซ็ตเกมกลับไปหน้าพร้อมเริ่ม (ถูกเรียกจากปุ่ม "เล่นอีกครั้ง" ใน app.js)
    this.parts = [];
    this.floaters = [];
    this.held = {};
    this.shake = 0;
    this.flash = 0;
    this.elapsed = 0;
    this.reset();
    this.state = 'ready';
  }

  // จบรอบ -> ส่งผลคะแนนผ่าน hooks.onOver ไปยัง showGameOver(slug, result) ใน js/app.js
  finish(result) {
    if (this.state === 'over') return;
    this.state = 'over';
    if (this.hooks.onOver) this.hooks.onOver(result);
  }

  // ---------- อนุภาคและข้อความลอย ----------
  burst(x, y, count, opts = {}) {
    for (let i = 0; i < count; i++) {
      const angle = opts.angle !== undefined
        ? opts.angle + rand(-(opts.spread || 1), opts.spread || 1)
        : rand(0, TAU);
      const speed = rand(opts.min || 60, opts.max || 220);
      const color = Array.isArray(opts.color)
        ? opts.color[i % opts.color.length]
        : (opts.color || '#fff');

      this.parts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.4, opts.life || 0.9),
        t: 0,
        size: rand(opts.s1 || 3, opts.s2 || 7),
        color,
        g: opts.g ?? 400,
        shape: opts.shape || 'circle',
        rot: rand(0, TAU),
        vr: rand(-8, 8),
        world: opts.world
      });
    }
  }

  floatText(text, x, y, color = '#fff', size = 26) {
    this.floaters.push({ text, x, y, color, size, t: 0 });
  }

  _updParts(dt) {
    for (const p of this.parts) {
      p.t += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    this.parts = this.parts.filter(p => p.t < p.life);

    for (const floater of this.floaters) {
      floater.t += dt;
    }
    this.floaters = this.floaters.filter(f => f.t < 1);
  }

  _drawParts(c) {
    const camOffset = this.camX || 0;
    for (const p of this.parts) {
      const alpha = 1 - p.t / p.life;
      const drawX = p.world ? p.x - camOffset : p.x;
      c.globalAlpha = alpha;
      c.fillStyle = p.color;

      if (p.shape === 'star') {
        drawStar(c, drawX, p.y, p.size, p.rot);
        c.fill();
      } else if (p.shape === 'petal') {
        c.save();
        c.translate(drawX, p.y);
        c.rotate(p.rot);
        c.beginPath();
        c.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, TAU);
        c.fill();
        c.restore();
      } else if (p.shape === 'rect') {
        c.save();
        c.translate(drawX, p.y);
        c.rotate(p.rot);
        c.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        c.restore();
      } else {
        c.beginPath();
        c.arc(drawX, p.y, p.size * (0.4 + alpha * 0.6), 0, TAU);
        c.fill();
      }
    }

    c.globalAlpha = 1;
    for (const f of this.floaters) {
      c.globalAlpha = 1 - f.t;
      const fx = f.world ? f.x - camOffset : f.x;
      outlined(c, f.text, fx, f.y - f.t * 50, f.size, f.color);
    }
    c.globalAlpha = 1;
  }

  /** วาดกล่องแสดงค่าบน HUD (รองรับฟังก์ชันวาดไอคอน Vector บน Canvas) */
  hudPill(c, x, y, width, iconOrDrawer, text) {
    c.save();
    c.fillStyle = 'rgba(255, 255, 255, 0.90)';
    rrect(c, x, y, width, 42, 21);
    c.fill();

    if (typeof iconOrDrawer === 'function') {
      iconOrDrawer(c, x + 22, y + 21);
    } else if (iconOrDrawer) {
      c.fillStyle = '#f59e0b';
      c.font = '700 18px Mali, Tahoma, sans-serif';
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.fillText(iconOrDrawer, x + 22, y + 21);
    }

    c.fillStyle = '#2c3548';
    c.font = '700 20px Mali, Tahoma, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillText(text, x + 42, y + 22);
    c.restore();
  }
}
