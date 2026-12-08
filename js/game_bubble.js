/* =====================================================================
   Bubble Rescue — js/game_bubble.js
   หน้าที่ : ตัวเกม Platformer (ฟิสิกส์ตัวละคร การชน มอนสเตอร์ ไอเท็ม ธีมฉาก และ HUD)
   เชื่อมโยง :
     - สืบทอดคลาส GameBase จาก js/engine.js (ใช้ Game Loop, burst, floatText, hudPill)
     - ดึงข้อมูลด่าน LEVEL_DEFS, buildLevelData(), calcScore() จาก js/levels.js
     - เรียก Sound.play() และ fmt(), clamp(), lerp() จาก js/core.js
     - เมื่อจบเกมเรียก this.finish(...) ส่งผลคะแนนกลับไป showGameOver() ใน js/app.js
   ===================================================================== */
'use strict';

// ชุดสีของแต่ละด่าน (เลือกตามค่า theme ใน LEVEL_DEFS ของ js/levels.js)

const THEMES = {
  day: {
    sky: ['#86d3ff', '#d4f1ff', '#fff1f6'],
    sun: { x: 150, y: 80, core: '#fffbe0', glow: '255,250,210' },
    cloudA: 0.95,
    mtn: ['#c6cbf7', '#b5bdf2'],
    snow: '#ffffff',
    hill: '#a7e0a0',
    trees: 'sakura',
    grass: ['#7fd36e', '#62bf55', '#a8ec92'],
    dirt: ['#dca46b', '#c68a52'],
    brick: ['#ffd5e4', '#f2a9c4', '#c56f93'],
    flowers: true
  },
  sunset: {
    sky: ['#5b4fb0', '#ff8f6b', '#ffd29a'],
    sun: { x: 720, y: 318, core: '#ffd58a', glow: '255,170,110' },
    cloudA: 0.55,
    mtn: ['#a86a8f', '#93597f'],
    snow: null,
    hill: '#d89a68',
    trees: 'autumn',
    grass: ['#a4cf5c', '#86b447', '#cdeb8f'],
    dirt: ['#cf8c5c', '#ad6d43'],
    brick: ['#ffdcbf', '#f3b07f', '#c27247'],
    flowers: true
  },
  night: {
    sky: ['#0f1538', '#26306b', '#4a3f80'],
    sun: null,
    moon: { x: 780, y: 92 },
    stars: true,
    cloudA: 0.16,
    mtn: ['#2c3366', '#232a57'],
    snow: '#c9d4ff',
    hill: '#1f3b55',
    trees: 'night',
    grass: ['#3ea06a', '#2c7f55', '#79d8a3'],
    dirt: ['#5f527f', '#4b4068'],
    brick: ['#a7b0ff', '#7f88ea', '#4b52a8'],
    flowers: false,
    fireflies: true
  }
};

// ---------------- ไอคอน Vector บน HUD (คมชัดแทนการใช้อิโมจิ) ----------------
function drawHudCoin(c, x, y) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#f5b400';
  c.beginPath();
  c.arc(0, 0, 10, 0, TAU);
  c.fill();
  c.fillStyle = '#ffe14d';
  c.beginPath();
  c.arc(0, 0, 7, 0, TAU);
  c.fill();
  c.strokeStyle = '#b07800';
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(0, 0, 10, 0, TAU);
  c.stroke();
  c.restore();
}

function drawHudGem(c, x, y) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, -10);
  c.lineTo(9, -2);
  c.lineTo(0, 10);
  c.lineTo(-9, -2);
  c.closePath();
  c.fillStyle = '#5fd6f2';
  c.fill();
  c.strokeStyle = '#3a5ec2';
  c.lineWidth = 1.8;
  c.stroke();
  c.restore();
}

function drawHudStar(c, x, y) {
  c.save();
  c.fillStyle = '#fbbf24';
  c.strokeStyle = '#b45309';
  c.lineWidth = 1.6;
  drawStar(c, x, y, 10, 0);
  c.fill();
  c.stroke();
  c.restore();
}

function drawHudClock(c, x, y) {
  c.save();
  c.translate(x, y);
  c.fillStyle = '#e0f2fe';
  c.strokeStyle = '#2563eb';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 9.5, 0, TAU);
  c.fill();
  c.stroke();
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -5.5);
  c.moveTo(0, 0);
  c.lineTo(4.5, 2);
  c.stroke();
  c.restore();
}

class BubbleGame extends GameBase {
  get meta() {
    const d = this.def;
    return {
      slug: d.slug,
      title: `ด่าน ${d.no} · ${d.name_th}`,
      hint1: '← → เดิน · Space / ↑ กระโดด (กดค้างกระโดดสูง)',
      hint2: 'เหยียบสไลม์ เก็บเหรียญและเพชร แล้วไปช่วยลูกเจี๊ยบท้ายด่าน!'
    };
  }

  // รีเซ็ตและสร้างด่านใหม่ทั้งหมดจาก LEVEL_DEFS และ buildLevelData() ใน js/levels.js
  reset() {
    this.def = LEVEL_DEFS[this.hooks.level] || LEVEL_DEFS.meadow;
    this.theme = THEMES[this.def.theme];
    const levelData = buildLevelData(this.def); // สร้าง grid, items, enemies, goal
    this.T = levelData.T;

    Object.assign(this, {
      grid: levelData.grid,
      items: levelData.items,
      enemies: levelData.enemies,
      goal: levelData.goal,
      C: levelData.cols,
      R: levelData.rows,
      levelW: levelData.cols * levelData.T,
      totals: levelData.totals
    });

    this.makeTiles();
    const T = this.T;
    this.p = {
      x: 3 * T,
      y: 9 * T - 40,
      w: 28,
      h: 40,
      vx: 0,
      vy: 0,
      ground: false,
      face: 1,
      coyote: 0,
      buf: 0,
      hurt: 0,
      run: 0
    };
    this.spawnPt = { x: 3 * T, y: 9 * T - 40 };
    this.camX = 0;
    this.hearts = 3;
    this.coins = 0;
    this.gems = 0;
    this.stomps = 0;
    this.timeLeft = this.def.time;
    this.endT = 0;
    this.rescued = false;

    this.stars = Array.from({ length: 60 }, (_, i) => ({
      x: hash1(i) * 960,
      y: hash1(i + 70) * 280,
      r: 0.7 + hash1(i + 9) * 1.5
    }));
  }

  result() {
    return {
      coins: this.coins,
      gems: this.gems,
      enemies: this.stomps,
      hearts: this.rescued ? this.hearts : (this.hearts > 0 ? this.hearts : 0),
      time: +this.elapsed.toFixed(1),
      cleared: this.rescued
    };
  }

  get score() {
    return calcScore(this.result(), this.def.time);
  }

  solid(col, row) {
    if (col < 0) return true;
    if (col >= this.C || row < 0 || row >= this.R) return false;
    const tile = this.grid[row][col];
    return tile === 1 || tile === 2;
  }

  makeTiles() {
    const key = this.def.theme;
    BubbleGame.cache = BubbleGame.cache || {};
    if (BubbleGame.cache[key]) {
      return Object.assign(this, BubbleGame.cache[key]);
    }

    const th = this.theme;
    const T = 45;
    const scale = 2;
    const createTile = draw => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = T * scale;
      const ctx = cv.getContext('2d');
      ctx.scale(scale, scale);
      draw(ctx);
      return cv;
    };

    const drawDirt = ctx => {
      const grad = ctx.createLinearGradient(0, 0, 0, T);
      grad.addColorStop(0, th.dirt[0]);
      grad.addColorStop(1, th.dirt[1]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, T, T);

      ctx.fillStyle = 'rgba(60, 30, 20, 0.22)';
      [[8, 12], [30, 8], [20, 28], [38, 34], [6, 38]].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.ellipse(px, py, 3.5, 2.5, 0, 0, TAU);
        ctx.fill();
      });
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(0, 0, T, 2);
    };

    const tiles = {};
    tiles.tDirt = createTile(drawDirt);

    tiles.tGrass = createTile(ctx => {
      drawDirt(ctx);
      ctx.fillStyle = th.grass[0];
      ctx.fillRect(0, 0, T, 13);
      ctx.fillStyle = th.grass[1];
      for (let x = 0; x < T; x += 15) {
        ctx.beginPath();
        ctx.arc(x + 7.5, 13, 7.5, 0, Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = th.grass[2];
      ctx.fillRect(0, 0, T, 3.5);
    });

    tiles.tBrick = createTile(ctx => {
      const grad = ctx.createLinearGradient(0, 0, 0, T);
      grad.addColorStop(0, th.brick[0]);
      grad.addColorStop(1, th.brick[1]);
      ctx.fillStyle = grad;
      rrect(ctx, 1, 1, T - 2, T - 2, 8);
      ctx.fill();

      ctx.strokeStyle = th.brick[2];
      ctx.lineWidth = 2.5;
      rrect(ctx, 1.5, 1.5, T - 3, T - 3, 8);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      rrect(ctx, 6, 5, T - 12, 5, 3);
      ctx.fill();

      ctx.strokeStyle = th.brick[2];
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, T / 2 + 2);
      ctx.lineTo(T - 4, T / 2 + 2);
      ctx.moveTo(T / 2, T / 2 + 2);
      ctx.lineTo(T / 2, T - 4);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });

    tiles.tSpike = createTile(ctx => {
      for (let i = 0; i < 3; i++) {
        const x = i * 15;
        const grad = ctx.createLinearGradient(x, 0, x + 15, 0);
        grad.addColorStop(0, '#e9f0fb');
        grad.addColorStop(1, '#9fb0cc');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x + 1, T);
        ctx.lineTo(x + 7.5, T * 0.42);
        ctx.lineTo(x + 14, T);
        ctx.fill();
        ctx.strokeStyle = '#6d7fa0';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });

    BubbleGame.cache[key] = tiles;
    Object.assign(this, tiles);
  }

  // ---------------- อินพุต ----------------
  onStart() { }

  onPress(action) {
    if (action === 'jump') {
      this.p.buf = 0.14;
    }
  }

  idle(dt) {
    this.p.run += dt * 3;
  }

  // ---------------- ฟิสิกส์และการชน ----------------
  update(dt) {
    const p = this.p;
    const T = this.T;

    if (this.demo) {
      this.camX = (Math.sin(this.time * 0.12 - 1.2) * 0.5 + 0.5) * (this.levelW - this.W);
      this.animWorld(dt);
      return;
    }

    this.timeLeft = this.def.time - this.elapsed;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      return this.die('หมดเวลา!');
    }

    // ความเร็วแนวราบและแรงโน้มถ่วง
    const dir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    const accel = p.ground ? 2300 : 1500;
    const targetVx = dir * 290;

    if (dir) {
      p.face = dir;
      p.vx += clamp(targetVx - p.vx, -accel * dt, accel * dt);
    } else {
      const friction = (p.ground ? 2200 : 700) * dt;
      p.vx = Math.abs(p.vx) <= friction ? 0 : p.vx - Math.sign(p.vx) * friction;
    }

    p.coyote = p.ground ? 0.1 : Math.max(0, p.coyote - dt);
    p.buf = Math.max(0, p.buf - dt);
    if (p.buf > 0 && p.coyote > 0) {
      p.vy = -720;
      p.buf = 0;
      p.coyote = 0;
      p.ground = false;
      Sound.play('jump');
    }

    const gravity = 1900 * (p.vy < 0 && this.held.jump ? 0.56 : 1);
    p.vy = Math.min(950, p.vy + gravity * dt);

    // อัปเดตตำแหน่งแกน X และ Y
    p.x += p.vx * dt;
    this.collide(p, 'x');

    p.y += p.vy * dt;
    p.ground = false;
    this.collide(p, 'y');

    if (p.y < -140) {
      p.y = -140;
      p.vy = Math.max(0, p.vy);
    }
    if (p.ground && Math.abs(p.vx) > 20) {
      p.run += dt * Math.abs(p.vx) / 22;
    }
    p.hurt = Math.max(0, p.hurt - dt);

    // ตรวจการเหยียบหนาม
    const c0 = Math.floor(p.x / T);
    const c1 = Math.floor((p.x + p.w) / T);
    const r0 = Math.floor(p.y / T);
    const r1 = Math.floor((p.y + p.h - 1) / T);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        if (row >= 0 && row < this.R && this.grid[row]?.[col] === 3) {
          const spikeBox = { x: col * T + 6, y: row * T + T * 0.5, w: T - 12, h: T * 0.5 };
          if (overlap(p, spikeBox)) {
            this.hurt(-p.face);
          }
        }
      }
    }

    // ตรวจการตกหลุม
    if (p.y > this.R * T + 80) {
      this.hurt(0, true);
      if (this.state !== 'playing') return;
    }

    // ตรวจการเก็บไอเท็ม / สปริง / ธงเช็กพอยต์
    for (const item of this.items) {
      if (item.got) continue;
      const ix = item.c * T + T / 2;
      const iy = item.r * T + T / 2;

      if (item.t === 'coin' && overlap(p, { x: ix - 12, y: iy - 12, w: 24, h: 24 })) {
        item.got = true;
        this.coins++;
        Sound.play('coin');
        this.burst(ix, iy, 8, { color: ['#ffe066', '#fff'], shape: 'star', g: 120, life: 0.5, s1: 3, s2: 6, world: true });
      } else if (item.t === 'gem' && overlap(p, { x: ix - 16, y: iy - 16, w: 32, h: 32 })) {
        item.got = true;
        this.gems++;
        Sound.play('gem');
        this.floatText('+250', ix, iy - 20, '#9ef0ff', 30);
        this.floaters[this.floaters.length - 1].world = true;
        this.burst(ix, iy, 18, { color: ['#7ee8ff', '#fff', '#c3a6ff'], shape: 'star', g: 60, life: 0.9, world: true });
      } else if (item.t === 'spring' && p.vy > 0 && overlap(p, { x: item.c * T + 6, y: item.r * T + T - 22, w: T - 12, h: 22 })) {
        p.vy = -1180;
        p.y = item.r * T + T - 22 - p.h;
        item.anim = 0.3;
        Sound.play('spring');
      } else if (item.t === 'flag' && p.x > item.c * T) {
        item.got = true;
        this.spawnPt = { x: item.c * T, y: item.r * T + T - 40 };
        Sound.play('point');
        this.floatText('จุดเช็กพอยต์!', item.c * T + 20, item.r * T - 50, '#b6ffb0', 26);
        this.floaters[this.floaters.length - 1].world = true;
      }
    }

    // ตรวจการชนสไลม์
    this.animWorld(dt);
    for (const enemy of this.enemies) {
      if (!enemy.alive || !overlap(p, enemy)) continue;
      if (p.vy > 60 && p.y + p.h - enemy.y < 22) {
        enemy.alive = false;
        enemy.sq = 0.5;
        this.stomps++;
        p.vy = this.held.jump ? -640 : -470;
        Sound.play('stomp');
        this.floatText('+100', enemy.x + 19, enemy.y - 10, '#fff', 26);
        this.floaters[this.floaters.length - 1].world = true;
        this.burst(enemy.x + 19, enemy.y + 20, 10, { color: ['#7fe0d4', '#c9fff7'], g: 500, life: 0.6, world: true });
      } else if (p.hurt <= 0) {
        this.hurt(p.x + p.w / 2 < enemy.x + enemy.w / 2 ? -1 : 1);
      }
    }

    // ตรวจถึงเส้นชัย (ช่วยลูกเจี๊ยบในฟองสบู่)
    const dx = p.x + p.w / 2 - this.goal.x;
    const dy = p.y + p.h / 2 - this.goal.y;
    if (dx * dx + dy * dy < (this.goal.r + 10) ** 2) {
      return this.win();
    }

    // กล้องเลื่อนตามตัวละคร
    this.camX = clamp(lerp(this.camX, p.x - this.W * 0.38, Math.min(1, dt * 6)), 0, this.levelW - this.W);
  }

  animWorld(dt) {
    const T = this.T;
    for (const enemy of this.enemies) {
      enemy.ph += dt * 6;
      if (enemy.sq > 0) enemy.sq -= dt;
      if (!enemy.alive) continue;

      enemy.x += enemy.vx * dt;
      const ahead = enemy.vx < 0 ? Math.floor(enemy.x / T) : Math.floor((enemy.x + enemy.w) / T);
      const row = Math.floor((enemy.y + enemy.h - 2) / T);
      const below = row + 1;

      if (this.solid(ahead, row) || !this.solid(ahead, below) || this.grid[row]?.[ahead] === 3) {
        enemy.vx *= -1;
        enemy.x += enemy.vx * dt * 2;
      }
    }

    for (const item of this.items) {
      if (item.anim > 0) item.anim -= dt;
    }
  }

  collide(p, axis) {
    const T = this.T;
    const c0 = Math.floor(p.x / T);
    const c1 = Math.floor((p.x + p.w - 0.01) / T);
    const r0 = Math.floor(p.y / T);
    const r1 = Math.floor((p.y + p.h - 0.01) / T);

    let hit = null;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        if (!this.solid(col, row)) continue;
        if (axis === 'x') {
          if (p.vx > 0) hit = hit === null ? col : Math.min(hit, col);
          else if (p.vx < 0) hit = hit === null ? col : Math.max(hit, col);
        } else {
          if (p.vy > 0) hit = hit === null ? row : Math.min(hit, row);
          else if (p.vy < 0) hit = hit === null ? row : Math.max(hit, row);
        }
      }
    }

    if (hit === null) return;
    if (axis === 'x') {
      p.x = p.vx > 0 ? hit * T - p.w : (hit + 1) * T;
      p.vx = 0;
    } else {
      if (p.vy > 0) {
        p.y = hit * T - p.h;
        p.ground = true;
      } else {
        p.y = (hit + 1) * T;
      }
      p.vy = 0;
    }
  }

  hurt(dir, fell = false) {
    const p = this.p;
    if (!fell && p.hurt > 0) return;

    this.hearts--;
    this.shake = 10;
    this.flash = 0.6;
    Sound.play('hit');

    if (this.hearts <= 0) {
      return this.die(fell ? 'ตกหลุม!' : 'โดนโจมตี!');
    }

    if (fell) {
      p.x = this.spawnPt.x;
      p.y = this.spawnPt.y;
      p.vx = 0;
      p.vy = 0;
      this.camX = clamp(p.x - this.W * 0.38, 0, this.levelW - this.W);
    } else {
      p.vx = dir * 260;
      p.vy = -380;
    }
    p.hurt = 1.5;
  }

  die(reason) {
    this.state = 'dying';
    this.endT = 0;
    this.reason = reason;
    this.p.vy = -500;
    this.flash = 1;
    if (reason !== 'หมดเวลา!') {
      this.hearts = 0;
    }
  }

  win() {
    this.state = 'win';
    this.endT = 0;
    this.rescued = true;
    Sound.play('win');
    this.burst(this.goal.x, this.goal.y, 40, { color: ['#bdf3ff', '#fff', '#ffc2dc', '#ffe066'], shape: 'star', min: 100, max: 360, g: 300, life: 1.4, world: true });
    this.burst(this.goal.x, this.goal.y, 30, { color: ['#ff8fb8', '#7b8cff', '#4fbf85', '#ffd84d'], shape: 'rect', min: 150, max: 420, g: 500, life: 1.8, world: true });
  }

  updateEnd(dt) {
    this.endT += dt;
    const p = this.p;
    if (this.state === 'dying') {
      p.vy += 1500 * dt;
      p.y += p.vy * dt;
    } else {
      this.animWorld(dt);
      if (Math.random() < dt * 8) {
        this.burst(
          this.goal.x + rand(-160, 160),
          rand(40, 200),
          6,
          { color: ['#ff8fb8', '#7b8cff', '#4fbf85', '#ffd84d'], shape: 'rect', min: 30, max: 120, g: 200, life: 1.5, world: true }
        );
      }
    }

    // เมื่อเล่นแอนิเมชันจบรอบครบเวลา -> คำนวณคะแนนรวมจาก calcScore() แล้วส่งกลับไป js/app.js (showGameOver)
    if (this.endT > (this.state === 'win' ? 2.4 : 1.2)) {
      if (!this.rescued) Sound.play('over');
      const result = this.result();
      this.finish({
        ...result,
        score: calcScore(result, this.def.time),
        level: this.def.slug
      });
    }
  }

  // ---------------- วาดฉาก ----------------
  render(c) {
    const W = this.W;
    const H = this.H;
    const cx = this.camX;
    const T = this.T;
    const th = this.theme;

    // ท้องฟ้า
    let skyGrad = c.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, th.sky[0]);
    skyGrad.addColorStop(0.62, th.sky[1]);
    skyGrad.addColorStop(1, th.sky[2]);
    c.fillStyle = skyGrad;
    c.fillRect(0, 0, W, H);

    // ดวงดาว / พระอาทิตย์ / พระจันทร์
    if (th.stars) {
      c.fillStyle = '#fff';
      for (const st of this.stars) {
        c.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(this.time * 1.6 + st.x));
        c.beginPath();
        c.arc(st.x, st.y, st.r, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }

    if (th.sun) {
      const { x, y } = th.sun;
      const sunGrad = c.createRadialGradient(x, y, 6, x, y, 130);
      sunGrad.addColorStop(0, `rgba(${th.sun.glow}, 1)`);
      sunGrad.addColorStop(1, `rgba(${th.sun.glow}, 0)`);
      c.fillStyle = sunGrad;
      c.fillRect(x - 140, y - 140, 280, 280);
      c.fillStyle = th.sun.core;
      c.beginPath();
      c.arc(x, y, this.def.theme === 'sunset' ? 44 : 30, 0, TAU);
      c.fill();
    }

    if (th.moon) {
      const { x, y } = th.moon;
      const moonGrad = c.createRadialGradient(x, y, 10, x, y, 110);
      moonGrad.addColorStop(0, 'rgba(220, 230, 255, 0.55)');
      moonGrad.addColorStop(1, 'rgba(220, 230, 255, 0)');
      c.fillStyle = moonGrad;
      c.fillRect(x - 120, y - 120, 240, 240);
      c.fillStyle = '#fff7da';
      c.beginPath();
      c.arc(x, y, 30, 0, TAU);
      c.fill();
    }

    // เมฆลอย
    [[60, 70, 1], [380, 120, 0.8], [700, 60, 1.1], [1000, 100, 0.9], [1350, 70, 1]].forEach(([x, y, sc]) => {
      const cloudX = ((x - cx * 0.08 + this.time * 8) % 1600 + 1600) % 1600 - 160;
      drawCloud(c, cloudX, y, sc, th.cloudA);
    });

    // ภูเขาไกล
    const mtnOffset = cx * 0.18;
    for (let i = Math.floor(mtnOffset / 300) - 1; i < Math.floor(mtnOffset / 300) + 5; i++) {
      const x = i * 300 - mtnOffset + hash1(i) * 60;
      const h = 170 + hash1(i + 4) * 90;
      const w = 300 + hash1(i + 8) * 120;
      c.fillStyle = hash1(i + 2) > 0.5 ? th.mtn[0] : th.mtn[1];
      c.beginPath();
      c.moveTo(x, 420);
      c.lineTo(x + w / 2, 420 - h);
      c.lineTo(x + w, 420);
      c.fill();

      if (th.snow) {
        c.fillStyle = th.snow;
        c.beginPath();
        c.moveTo(x + w / 2, 420 - h);
        c.lineTo(x + w / 2 - 34, 420 - h + 46);
        c.lineTo(x + w / 2 - 12, 420 - h + 38);
        c.lineTo(x + w / 2, 420 - h + 52);
        c.lineTo(x + w / 2 + 14, 420 - h + 38);
        c.lineTo(x + w / 2 + 34, 420 - h + 46);
        c.fill();
      }
    }

    // เนินป่าและต้นไม้
    const hillOffset = cx * 0.42;
    c.fillStyle = th.hill;
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) {
      c.lineTo(x, 380 + Math.sin((x + hillOffset) * 0.006) * 26 + Math.sin((x + hillOffset) * 0.017) * 10);
    }
    c.lineTo(W, H);
    c.fill();

    for (let i = Math.floor(hillOffset / 140) - 1; i < Math.floor(hillOffset / 140) + 9; i++) {
      const x = i * 140 - hillOffset + hash1(i * 3) * 50;
      const y = 384 + Math.sin((x + hillOffset) * 0.006) * 26 + Math.sin((x + hillOffset) * 0.017) * 10;
      const k = hash1(i + 1);
      const sc = 0.9 + hash1(i) * 0.4;

      if (th.trees === 'sakura') {
        if (k > 0.45) drawSakuraTree(c, x, y + 6, 0.7 + hash1(i) * 0.3, hash1(i + 5));
        else drawRoundTree(c, x, y + 6, sc);
      } else if (th.trees === 'autumn') {
        drawRoundTree(c, x, y + 6, sc, k > 0.5 ? '#e8823a' : '#d9534f', k > 0.5 ? '#f7b267' : '#f08a7e');
      } else {
        drawRoundTree(c, x, y + 6, sc, k > 0.5 ? '#1f5c5a' : '#2a4f74', k > 0.5 ? '#2f7a73' : '#3a6a96');
      }
    }

    c.save();
    c.translate(-Math.round(cx), 0);

    // แผ่นพื้นและแท่นกระโดด
    const colStart = Math.max(0, Math.floor(cx / T) - 1);
    const colEnd = Math.min(this.C - 1, Math.ceil((cx + W) / T) + 1);
    for (let row = 0; row < this.R; row++) {
      for (let col = colStart; col <= colEnd; col++) {
        const tile = this.grid[row][col];
        if (!tile) continue;

        const img = tile === 1
          ? (this.solid(col, row - 1) ? this.tDirt : this.tGrass)
          : tile === 2 ? this.tBrick : this.tSpike;
        c.drawImage(img, col * T, row * T, T, T);

        if (th.flowers && tile === 1 && !this.solid(col, row - 1) && hash1(col * 7 + row) > 0.6) {
          drawFlower(c, col * T + 10 + hash1(col) * 25, row * T - 2, 4, hash1(col + 1) > 0.5 ? '#ff8fb8' : '#fff');
        }
      }
    }

    // ไอเท็ม
    for (const item of this.items) {
      if (item.got && item.t !== 'flag') continue;
      const ix = item.c * T + T / 2;
      const iy = item.r * T + T / 2;
      if (ix < cx - 60 || ix > cx + W + 60) continue;

      if (item.t === 'coin') {
        this.coin(c, ix, iy + Math.sin(this.time * 3 + item.c) * 3, item.c);
      } else if (item.t === 'gem') {
        this.gem(c, ix, iy + Math.sin(this.time * 2.5 + item.c) * 5);
      } else if (item.t === 'spring') {
        this.spring(c, item.c * T, item.r * T, item.anim > 0);
      } else if (item.t === 'flag') {
        this.flag(c, item.c * T + T / 2, item.r * T + T, item.got);
      }
    }

    // สไลม์ เส้นชัย และตัวผู้เล่น
    for (const enemy of this.enemies) {
      if (enemy.alive || enemy.sq > 0) this.slime(c, enemy);
    }
    this.goalDraw(c);
    if (!this.demo) {
      const p = this.p;
      if (!(p.hurt > 0 && Math.floor(this.time * 14) % 2)) {
        this.fox(c, p.x + p.w / 2, p.y + p.h, p.face);
      }
    }

    c.restore();
  }

  coin(c, x, y, phase) {
    const scaleX = Math.max(0.15, Math.abs(Math.cos(this.time * 3 + phase * 0.7)));
    c.save();
    c.translate(x, y);
    c.scale(scaleX, 1);
    c.fillStyle = '#f5b400';
    c.beginPath();
    c.arc(0, 0, 12, 0, TAU);
    c.fill();
    c.fillStyle = '#ffe14d';
    c.beginPath();
    c.arc(0, 0, 9, 0, TAU);
    c.fill();
    c.strokeStyle = '#b07800';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 12, 0, TAU);
    c.stroke();
    c.fillStyle = '#f5b400';
    rrect(c, -2, -5.5, 4, 11, 2);
    c.fill();
    c.restore();
  }

  gem(c, x, y) {
    c.save();
    c.translate(x, y);
    const glow = c.createRadialGradient(0, 0, 2, 0, 0, 36);
    glow.addColorStop(0, 'rgba(160, 240, 255, 0.6)');
    glow.addColorStop(1, 'rgba(160, 240, 255, 0)');
    c.fillStyle = glow;
    c.beginPath();
    c.arc(0, 0, 36, 0, TAU);
    c.fill();

    c.beginPath();
    c.moveTo(0, -18);
    c.lineTo(15, -4);
    c.lineTo(0, 18);
    c.lineTo(-15, -4);
    c.closePath();

    const grad = c.createLinearGradient(-15, -18, 15, 18);
    grad.addColorStop(0, '#c9f7ff');
    grad.addColorStop(0.5, '#5fd6f2');
    grad.addColorStop(1, '#7b8cff');
    c.fillStyle = grad;
    c.fill();
    c.strokeStyle = '#3a5ec2';
    c.lineWidth = 2.5;
    c.stroke();

    const twinkle = 0.5 + 0.5 * Math.sin(this.time * 6);
    c.fillStyle = `rgba(255, 255, 255, ${twinkle})`;
    drawStar(c, 10, -14, 5, 0);
    c.fill();
    c.restore();
  }

  spring(c, x, y, active) {
    const T = this.T;
    const h = active ? 12 : 22;
    c.fillStyle = '#5b6b8c';
    rrect(c, x + 8, y + T - 7, T - 16, 7, 3);
    c.fill();

    c.strokeStyle = '#e5484d';
    c.lineWidth = 4;
    c.beginPath();
    for (let i = 0; i <= 4; i++) {
      const yy = y + T - 7 - i * (h / 4);
      c.lineTo(x + (i % 2 ? T - 14 : 14), yy);
    }
    c.stroke();

    c.fillStyle = '#ff6b6b';
    rrect(c, x + 6, y + T - 10 - h, T - 12, 8, 4);
    c.fill();
    c.fillStyle = 'rgba(255, 255, 255, 0.6)';
    rrect(c, x + 10, y + T - 9 - h, T - 20, 2.5, 1);
    c.fill();
  }

  flag(c, x, y, on) {
    c.fillStyle = '#8a6a4f';
    rrect(c, x - 3, y - 92, 6, 92, 3);
    c.fill();
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(x, y - 94, 6, 0, TAU);
    c.fill();

    const wave = Math.sin(this.time * 6) * 4;
    c.fillStyle = on ? '#4fbf85' : '#c7cfdc';
    c.beginPath();
    c.moveTo(x + 3, y - 88);
    c.quadraticCurveTo(x + 22, y - 82 + wave, x + 42, y - 76);
    c.lineTo(x + 3, y - 60);
    c.fill();
    if (on) {
      c.fillStyle = '#fff';
      c.font = '700 14px Mali, sans-serif';
      c.fillText('✓', x + 12, y - 70);
    }
  }

  slime(c, e) {
    const x = e.x + e.w / 2;
    const y = e.y + e.h;
    c.save();
    c.translate(x, y);

    if (!e.alive) {
      c.globalAlpha = Math.max(0, e.sq * 2);
      c.fillStyle = '#2a9d8f';
      c.fillRect(-16, -4, 32, 4);
      c.restore();
      return;
    }

    const s = 1 + Math.sin(e.ph) * 0.08;
    c.scale(1 / s, s);
    c.fillStyle = '#2a9d8f';
    c.strokeStyle = '#1b263b';
    c.lineWidth = 2.4;
    c.beginPath();
    c.moveTo(-16, 0);
    c.lineTo(-16, -14);
    c.quadraticCurveTo(-16, -26, 0, -26);
    c.quadraticCurveTo(16, -26, 16, -14);
    c.lineTo(16, 0);
    c.closePath();
    c.fill();
    c.stroke();

    const dx = e.vx < 0 ? -3 : 3;
    c.fillStyle = '#ffffff';
    c.fillRect(-8 + dx, -18, 5, 7);
    c.fillRect(3 + dx, -18, 5, 7);
    c.strokeStyle = '#1b263b';
    c.lineWidth = 1.4;
    c.strokeRect(-8 + dx, -18, 5, 7);
    c.strokeRect(3 + dx, -18, 5, 7);
    c.fillStyle = '#1b263b';
    c.fillRect(-6 + dx * 1.5, -16, 3, 4);
    c.fillRect(5 + dx * 1.5, -16, 3, 4);
    c.restore();
  }

  goalDraw(c) {
    const { x, y, r } = this.goal;
    const t = this.time;
    const popped = this.rescued;
    const hop = popped ? Math.abs(Math.sin(t * 8)) * -26 : Math.sin(t * 2) * 6;
    const cy = popped ? 10 * this.T - 21 + hop : y + hop;

    c.save();
    c.translate(x, cy);
    c.fillStyle = '#ffd166';
    c.strokeStyle = '#b8860b';
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, 18, 0, TAU);
    c.fill();
    c.stroke();

    c.fillStyle = '#f77f00';
    c.beginPath();
    c.moveTo(14, -2);
    c.lineTo(24, 2);
    c.lineTo(14, 6);
    c.closePath();
    c.fill();
    c.stroke();

    c.fillStyle = '#1b263b';
    c.fillRect(6, -6, 4, 5);
    c.fillStyle = '#ffffff';
    c.fillRect(8, -6, 2, 2);
    c.fillStyle = '#f4a261';
    c.fillRect(-10, 0, 10, 6);
    c.restore();

    if (!popped) {
      c.save();
      c.translate(x, y + Math.sin(t * 2) * 6);
      c.fillStyle = 'rgba(180, 230, 255, 0.35)';
      c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.fill();
      c.stroke();
      c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(0, 0, r - 10, -Math.PI * 0.75, -Math.PI * 0.35);
      c.stroke();
      c.restore();

      const bubbleY = y - r - 40 + Math.sin(t * 3) * 4;
      c.fillStyle = '#ffffff';
      c.strokeStyle = '#1b263b';
      c.lineWidth = 2.4;
      rrect(c, x - 54, bubbleY - 18, 108, 36, 8);
      c.fill();
      c.stroke();
      c.fillStyle = '#e63946';
      c.font = 'bold 18px Tahoma, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('ช่วยด้วย!', x, bubbleY);
    } else {
      outlined(c, 'ช่วยสำเร็จ!', x, y - 100, 36, '#ffd166');
    }
  }

  fox(c, x, y, face) {
    const p = this.p;
    const air = !p.ground && this.state !== 'ready';
    const ph = Math.sin(p.run);
    const dead = this.state === 'dying';

    c.save();
    c.translate(x, y);
    c.scale(face, 1);

    const ps = 2.8;
    const px = (col, row, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(Math.round(col * ps), Math.round(row * ps), Math.round(w * ps), Math.round(h * ps));
    };

    const bob = (!air && Math.abs(p.vx) < 1) ? Math.round(Math.sin(this.time * 5) * 0.7) : 0;
    const legOffset = air ? 0 : Math.round(ph * 2.5);

    if (!air && !dead) {
      c.fillStyle = 'rgba(0, 0, 0, 0.25)';
      c.beginPath();
      c.ellipse(0, 0, 13, 3.5, 0, 0, TAU);
      c.fill();
    }

    // ขาและรองเท้า
    if (dead) {
      px(-4, -3, 8, 3, '#1d2d44');
      px(-6, -1, 4, 2, '#c1121f');
      px(2, -1, 4, 2, '#c1121f');
    } else if (air) {
      px(-4, -6, 3, 4, '#1d2d44');
      px(-5, -2, 4, 2, '#c1121f');
      px(-5, 0, 4, 1, '#ffffff');
      px(0, -5, 4, 3, '#1d2d44');
      px(2, -2, 4, 2, '#c1121f');
      px(2, 0, 4, 1, '#ffffff');
    } else {
      px(-4 - legOffset, -5 + bob, 3, 4, '#162238');
      px(-5 - legOffset, -1, 4, 2, '#9b111e');
      px(-5 - legOffset, 1, 4, 1, '#ffffff');
      px(1 + legOffset, -5 + bob, 3, 4, '#1d2d44');
      px(0 + legOffset, -1, 4, 2, '#c1121f');
      px(0 + legOffset, 1, 4, 1, '#ffffff');
    }

    // ลำตัวและกระเป๋าเป้
    const bodyY = -10 + bob;
    px(-5, bodyY, 2, 4, '#6f4e37');
    px(-5, bodyY + 1, 1, 2, '#8b5a2b');
    px(-3, bodyY, 6, 5, '#2a6f97');
    px(-1, bodyY + 1, 3, 4, '#014f86');
    px(-2, bodyY + 1, 1, 3, '#6f4e37');
    px(-3, bodyY + 4, 6, 1, '#3a2010');
    px(-1, bodyY + 4, 2, 1, '#f4a261');

    // แขน
    if (air) {
      px(-5, bodyY - 2, 2, 4, '#2a6f97');
      px(-5, bodyY - 4, 2, 2, '#fcd5b5');
      px(3, bodyY - 2, 2, 4, '#468faf');
      px(3, bodyY - 4, 2, 2, '#fcd5b5');
    } else if (dead) {
      px(-4, bodyY + 2, 8, 2, '#2a6f97');
      px(4, bodyY + 2, 2, 2, '#fcd5b5');
    } else {
      const armSwing = Math.round(ph * 2);
      px(-4 - armSwing, bodyY + 1, 2, 3, '#1d3557');
      px(-4 - armSwing, bodyY + 4, 2, 2, '#fcd5b5');
      px(2 + armSwing, bodyY + 1, 2, 3, '#468faf');
      px(2 + armSwing, bodyY + 4, 2, 2, '#fcd5b5');
    }

    // หัว ใบหน้า และหมวกแก๊ป
    const headY = -16 + bob;
    px(-1, headY + 5, 3, 1, '#fcd5b5');
    px(-4, headY + 1, 2, 4, '#3d2616');
    px(-2, headY + 1, 5, 4, '#fcd5b5');
    px(-2, headY + 1, 2, 1, '#3d2616');
    px(0, headY + 1, 1, 1, '#3d2616');

    if (dead) {
      c.strokeStyle = '#1b263b';
      c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(1 * ps, (headY + 2) * ps);
      c.lineTo(3 * ps, (headY + 4) * ps);
      c.moveTo(3 * ps, (headY + 2) * ps);
      c.lineTo(1 * ps, (headY + 4) * ps);
      c.stroke();
    } else {
      px(1, headY + 2, 2, 2, '#1b263b');
      px(2, headY + 2, 1, 1, '#ffffff');
      px(1, headY + 4, 2, 1, '#e07a5f');
    }

    px(-4, headY - 2, 7, 3, '#c1121f');
    px(-3, headY - 3, 5, 1, '#9b111e');
    px(1, headY, 4, 1, '#780000');
    px(2, headY + 1, 3, 1, '#9b111e');
    px(-2, headY - 1, 3, 1, '#ffffff');

    c.restore();
  }

  hud(c) {
    if (this.state === 'ready') return;

    for (let i = 0; i < 3; i++) {
      drawHeart(c, 36 + i * 38, 38, 1.35, i < this.hearts);
    }

    this.hudPill(c, 18, 66, 120, drawHudCoin, '× ' + this.coins);
    this.hudPill(c, 146, 66, 96, drawHudGem, '× ' + this.gems);
    this.hudPill(c, this.W - 200, 16, 182, drawHudStar, fmt(this.score));
    this.hudPill(c, this.W - 200, 66, 182, drawHudClock, Math.ceil(this.timeLeft) + ' วินาที');

    // แถบความคืบหน้าไปยังเส้นชัย
    const barX = 300;
    const barW = 360;
    const barY = 34;
    const progress = clamp(this.p.x / (this.goal.x - 40), 0, 1);

    outlined(c, `ด่าน ${this.def.no} · ${this.def.name_th}`, this.W / 2, 16, 16, '#fff', 'rgba(40, 30, 60, 0.75)');
    c.fillStyle = 'rgba(255, 255, 255, 0.85)';
    rrect(c, barX, barY, barW, 14, 7);
    c.fill();
    c.fillStyle = '#ffb84d';
    rrect(c, barX, barY, Math.max(14, barW * progress), 14, 7);
    c.fill();

    // จุดตำแหน่งผู้เล่นและฟองสบู่เส้นชัย (ใช้ Vector แทนอิโมจิ)
    const markerX = barX + barW * progress;
    c.fillStyle = '#c1121f';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(markerX, barY + 7, 7.5, 0, TAU);
    c.fill();
    c.stroke();

    c.fillStyle = 'rgba(180, 235, 255, 0.85)';
    c.strokeStyle = '#ffffff';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(barX + barW + 16, barY + 7, 9.5, 0, TAU);
    c.fill();
    c.stroke();
  }
}
