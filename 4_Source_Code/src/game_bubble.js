/* =====================================================================
   Bubble Rescue — จิ้งจอกน้อยไปช่วยลูกเจี๊ยบในฟองสบู่ (แนว Platformer) · 3 ด่าน 3 ธีม
   ===================================================================== */
'use strict';
const THEMES = {
  day: { sky: ['#86d3ff', '#d4f1ff', '#fff1f6'], sun: { x: 150, y: 80, core: '#fffbe0', glow: '255,250,210' }, cloudA: .95,
    mtn: ['#c6cbf7', '#b5bdf2'], snow: '#ffffff', hill: '#a7e0a0', trees: 'sakura',
    grass: ['#7fd36e', '#62bf55', '#a8ec92'], dirt: ['#dca46b', '#c68a52'], brick: ['#ffd5e4', '#f2a9c4', '#c56f93'], flowers: true },
  sunset: { sky: ['#5b4fb0', '#ff8f6b', '#ffd29a'], sun: { x: 720, y: 318, core: '#ffd58a', glow: '255,170,110' }, cloudA: .55,
    mtn: ['#a86a8f', '#93597f'], snow: null, hill: '#d89a68', trees: 'autumn',
    grass: ['#a4cf5c', '#86b447', '#cdeb8f'], dirt: ['#cf8c5c', '#ad6d43'], brick: ['#ffdcbf', '#f3b07f', '#c27247'], flowers: true },
  night: { sky: ['#0f1538', '#26306b', '#4a3f80'], sun: null, moon: { x: 780, y: 92 }, stars: true, cloudA: .16,
    mtn: ['#2c3366', '#232a57'], snow: '#c9d4ff', hill: '#1f3b55', trees: 'night',
    grass: ['#3ea06a', '#2c7f55', '#79d8a3'], dirt: ['#5f527f', '#4b4068'], brick: ['#a7b0ff', '#7f88ea', '#4b52a8'], flowers: false, fireflies: true },
};
class BubbleGame extends GameBase {
  get meta() { const d = this.def; return { slug: d.slug, title: `ด่าน ${d.no} · ${d.name_th}`, hint1: '← → เดิน · Space / ↑ กระโดด (กดค้างกระโดดสูง)', hint2: 'เหยียบสไลม์ เก็บเหรียญ 🪙 เพชร 💎 แล้วไปช่วยลูกเจี๊ยบท้ายด่าน!' }; }
  reset() {
    this.def = LEVEL_DEFS[this.hooks.level] || LEVEL_DEFS.meadow; this.theme = THEMES[this.def.theme];
    const d = buildLevelData(this.def); this.T = d.T;
    Object.assign(this, { grid: d.grid, items: d.items, enemies: d.enemies, goal: d.goal, C: d.cols, R: d.rows, levelW: d.cols * d.T, totals: d.totals });
    this.makeTiles();
    const T = this.T;
    this.p = { x: 3 * T, y: 9 * T - 40, w: 28, h: 40, vx: 0, vy: 0, ground: false, face: 1, coyote: 0, buf: 0, hurt: 0, run: 0 };
    this.spawnPt = { x: 3 * T, y: 9 * T - 40 };
    this.camX = 0; this.hearts = 3; this.coins = 0; this.gems = 0; this.stomps = 0; this.timeLeft = this.def.time; this.endT = 0; this.rescued = false;
    this.stars = Array.from({ length: 60 }, (_, i) => ({ x: hash1(i) * 960, y: hash1(i + 70) * 280, r: .7 + hash1(i + 9) * 1.5 }));
  }
  result() { return { coins: this.coins, gems: this.gems, enemies: this.stomps, hearts: this.rescued ? this.hearts : (this.hearts > 0 ? this.hearts : 0), time: +this.elapsed.toFixed(1), cleared: this.rescued }; }
  get score() { return calcScore(this.result(), this.def.time); }
  solid(c, r) { if (c < 0) return true; if (c >= this.C || r < 0) return false; if (r >= this.R) return false; const v = this.grid[r][c]; return v === 1 || v === 2; }
  makeTiles() {
    const key = this.def.theme; BubbleGame.cache = BubbleGame.cache || {};
    if (BubbleGame.cache[key]) return Object.assign(this, BubbleGame.cache[key]);
    const th = this.theme, T = 45, S = 2, mk = draw => { const cv = document.createElement('canvas'); cv.width = cv.height = T * S; const c = cv.getContext('2d'); c.scale(S, S); draw(c); return cv; };
    const dirt = c => {
      const g = c.createLinearGradient(0, 0, 0, T); g.addColorStop(0, th.dirt[0]); g.addColorStop(1, th.dirt[1]); c.fillStyle = g; c.fillRect(0, 0, T, T);
      c.fillStyle = 'rgba(60,30,20,.22)'; [[8, 12], [30, 8], [20, 28], [38, 34], [6, 38]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 3.5, 2.5, 0, 0, TAU); c.fill(); });
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, 0, T, 2);
    };
    const tiles = {};
    tiles.tDirt = mk(dirt);
    tiles.tGrass = mk(c => {
      dirt(c); c.fillStyle = th.grass[0]; c.fillRect(0, 0, T, 13);
      c.fillStyle = th.grass[1]; for (let x = 0; x < T; x += 15) { c.beginPath(); c.arc(x + 7.5, 13, 7.5, 0, Math.PI); c.fill(); }
      c.fillStyle = th.grass[2]; c.fillRect(0, 0, T, 3.5);
    });
    tiles.tBrick = mk(c => {
      const g = c.createLinearGradient(0, 0, 0, T); g.addColorStop(0, th.brick[0]); g.addColorStop(1, th.brick[1]); c.fillStyle = g; rrect(c, 1, 1, T - 2, T - 2, 8); c.fill();
      c.strokeStyle = th.brick[2]; c.lineWidth = 2.5; rrect(c, 1.5, 1.5, T - 3, T - 3, 8); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.7)'; rrect(c, 6, 5, T - 12, 5, 3); c.fill();
      c.strokeStyle = th.brick[2]; c.globalAlpha = .45; c.lineWidth = 2; c.beginPath(); c.moveTo(4, T / 2 + 2); c.lineTo(T - 4, T / 2 + 2); c.moveTo(T / 2, T / 2 + 2); c.lineTo(T / 2, T - 4); c.stroke(); c.globalAlpha = 1;
    });
    tiles.tSpike = mk(c => {
      for (let i = 0; i < 3; i++) {
        const x = i * 15; const g = c.createLinearGradient(x, 0, x + 15, 0); g.addColorStop(0, '#e9f0fb'); g.addColorStop(1, '#9fb0cc');
        c.fillStyle = g; c.beginPath(); c.moveTo(x + 1, T); c.lineTo(x + 7.5, T * .42); c.lineTo(x + 14, T); c.fill();
        c.strokeStyle = '#6d7fa0'; c.lineWidth = 1.6; c.stroke();
      }
    });
    BubbleGame.cache[key] = tiles; Object.assign(this, tiles);
  }
  // ---------------- อินพุต ----------------
  onStart() { }
  onPress(a) { if (a === 'jump') this.p.buf = .14; }
  idle(dt) { this.p.run += dt * 3; }
  // ---------------- ฟิสิกส์ ----------------
  update(dt) {
    const p = this.p, T = this.T;
    if (this.demo) { this.camX = (Math.sin(this.time * .12 - 1.2) * .5 + .5) * (this.levelW - this.W); this.animWorld(dt); return; }
    this.timeLeft = this.def.time - this.elapsed;
    if (this.timeLeft <= 0) { this.timeLeft = 0; return this.die('หมดเวลา!'); }
    const dir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    const acc = p.ground ? 2300 : 1500, target = dir * 290;
    if (dir) { p.face = dir; p.vx += clamp(target - p.vx, -acc * dt, acc * dt); }
    else { const f = (p.ground ? 2200 : 700) * dt; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
    p.coyote = p.ground ? .1 : Math.max(0, p.coyote - dt); p.buf = Math.max(0, p.buf - dt);
    if (p.buf > 0 && p.coyote > 0) { p.vy = -720; p.buf = 0; p.coyote = 0; p.ground = false; Sound.play('jump'); }
    const grav = 1900 * (p.vy < 0 && this.held.jump ? .56 : 1);
    p.vy = Math.min(950, p.vy + grav * dt);
    // แกน X
    p.x += p.vx * dt; this.collide(p, 'x');
    // แกน Y
    p.y += p.vy * dt; p.ground = false; this.collide(p, 'y');
    if (p.y < -140) { p.y = -140; p.vy = Math.max(0, p.vy); }
    if (p.ground && Math.abs(p.vx) > 20) p.run += dt * Math.abs(p.vx) / 22;
    p.hurt = Math.max(0, p.hurt - dt);
    // หนาม
    const c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w) / T), r0 = Math.floor(p.y / T), r1 = Math.floor((p.y + p.h - 1) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (r >= 0 && r < this.R && this.grid[r]?.[c] === 3 && overlap(p, { x: c * T + 6, y: r * T + T * .5, w: T - 12, h: T * .5 })) this.hurt(-p.face);
    // ตกหลุม
    if (p.y > this.R * T + 80) { this.hurt(0, true); if (this.state !== 'playing') return; }
    // ไอเท็ม
    for (const it of this.items) {
      if (it.got) continue;
      const ix = it.c * T + T / 2, iy = it.r * T + T / 2;
      if (it.t === 'coin' && overlap(p, { x: ix - 12, y: iy - 12, w: 24, h: 24 })) { it.got = true; this.coins++; Sound.play('coin'); this.burst(ix, iy, 8, { color: ['#ffe066', '#fff'], shape: 'star', g: 120, life: .5, s1: 3, s2: 6, world: true }); }
      else if (it.t === 'gem' && overlap(p, { x: ix - 16, y: iy - 16, w: 32, h: 32 })) { it.got = true; this.gems++; Sound.play('gem'); this.floatText('+250', ix, iy - 20, '#9ef0ff', 30); this.floaters[this.floaters.length - 1].world = true; this.burst(ix, iy, 18, { color: ['#7ee8ff', '#fff', '#c3a6ff'], shape: 'star', g: 60, life: .9, world: true }); }
      else if (it.t === 'spring' && p.vy > 0 && overlap(p, { x: it.c * T + 6, y: it.r * T + T - 22, w: T - 12, h: 22 })) { p.vy = -1180; p.y = it.r * T + T - 22 - p.h; it.anim = .3; Sound.play('spring'); }
      else if (it.t === 'flag' && !it.got && p.x > it.c * T) { it.got = true; this.spawnPt = { x: it.c * T, y: it.r * T + T - 40 }; Sound.play('point'); this.floatText('จุดเช็กพอยต์!', it.c * T + 20, it.r * T - 50, '#b6ffb0', 26); this.floaters[this.floaters.length - 1].world = true; }
    }
    // สไลม์
    this.animWorld(dt);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (overlap(p, e)) {
        if (p.vy > 60 && p.y + p.h - e.y < 22) {
          e.alive = false; e.sq = .5; this.stomps++; p.vy = this.held.jump ? -640 : -470; Sound.play('stomp');
          this.floatText('+100', e.x + 19, e.y - 10, '#fff', 26); this.floaters[this.floaters.length - 1].world = true;
          this.burst(e.x + 19, e.y + 20, 10, { color: ['#7fe0d4', '#c9fff7'], g: 500, life: .6, world: true });
        } else if (p.hurt <= 0) this.hurt(p.x + p.w / 2 < e.x + e.w / 2 ? -1 : 1);
      }
    }
    // เส้นชัย
    const gx = this.goal.x, gy = this.goal.y;
    if ((p.x + p.w / 2 - gx) ** 2 + (p.y + p.h / 2 - gy) ** 2 < (this.goal.r + 10) ** 2) return this.win();
    // กล้อง
    this.camX = clamp(lerp(this.camX, p.x - this.W * .38, Math.min(1, dt * 6)), 0, this.levelW - this.W);
  }
  animWorld(dt) {
    const T = this.T;
    for (const e of this.enemies) {
      e.ph += dt * 6; if (e.sq > 0) e.sq -= dt;
      if (!e.alive) continue;
      e.x += e.vx * dt;
      const ahead = e.vx < 0 ? Math.floor(e.x / T) : Math.floor((e.x + e.w) / T), row = Math.floor((e.y + e.h - 2) / T), below = row + 1;
      if (this.solid(ahead, row) || !this.solid(ahead, below) || this.grid[row]?.[ahead] === 3) { e.vx *= -1; e.x += e.vx * dt * 2; }
    }
    for (const it of this.items) if (it.anim > 0) it.anim -= dt;
  }
  collide(p, axis) {
    const T = this.T;
    const c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - .01) / T), r0 = Math.floor(p.y / T), r1 = Math.floor((p.y + p.h - .01) / T);
    let hit = null;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!this.solid(c, r)) continue;
      if (axis === 'x') { if (p.vx > 0) hit = hit === null ? c : Math.min(hit, c); else if (p.vx < 0) hit = hit === null ? c : Math.max(hit, c); }
      else { if (p.vy > 0) hit = hit === null ? r : Math.min(hit, r); else if (p.vy < 0) hit = hit === null ? r : Math.max(hit, r); }
    }
    if (hit === null) return;
    if (axis === 'x') { p.x = p.vx > 0 ? hit * T - p.w : (hit + 1) * T; p.vx = 0; }
    else { if (p.vy > 0) { p.y = hit * T - p.h; p.ground = true; } else p.y = (hit + 1) * T; p.vy = 0; }
  }
  hurt(dir, fell = false) {
    const p = this.p;
    if (!fell && p.hurt > 0) return;
    this.hearts--; this.shake = 10; this.flash = .6; Sound.play('hit');
    if (this.hearts <= 0) return this.die(fell ? 'ตกหลุม!' : 'โดนโจมตี!');
    if (fell) { p.x = this.spawnPt.x; p.y = this.spawnPt.y; p.vx = 0; p.vy = 0; this.camX = clamp(p.x - this.W * .38, 0, this.levelW - this.W); }
    else { p.vx = dir * 260; p.vy = -380; }
    p.hurt = 1.5;
  }
  die(reason) { this.state = 'dying'; this.endT = 0; this.reason = reason; this.p.vy = -500; this.flash = 1; if (reason !== 'หมดเวลา!') this.hearts = 0; }
  win() {
    this.state = 'win'; this.endT = 0; this.rescued = true; Sound.play('win');
    this.burst(this.goal.x, this.goal.y, 40, { color: ['#bdf3ff', '#fff', '#ffc2dc', '#ffe066'], shape: 'star', min: 100, max: 360, g: 300, life: 1.4, world: true });
    this.burst(this.goal.x, this.goal.y, 30, { color: ['#ff8fb8', '#7b8cff', '#4fbf85', '#ffd84d'], shape: 'rect', min: 150, max: 420, g: 500, life: 1.8, world: true });
  }
  updateEnd(dt) {
    this.endT += dt; const p = this.p;
    if (this.state === 'dying') { p.vy += 1500 * dt; p.y += p.vy * dt; }
    else { this.animWorld(dt); if (Math.random() < dt * 8) this.burst(this.goal.x + rand(-160, 160), rand(40, 200), 6, { color: ['#ff8fb8', '#7b8cff', '#4fbf85', '#ffd84d'], shape: 'rect', min: 30, max: 120, g: 200, life: 1.5, world: true }); }
    if (this.endT > (this.state === 'win' ? 2.4 : 1.2)) {
      Sound.play(this.rescued ? 'ach' : 'over');
      const r = this.result(); this.finish({ ...r, score: calcScore(r, this.def.time), level: this.def.slug });
    }
  }
  // ---------------- วาดฉาก ----------------
  render(c) {
    const W = this.W, H = this.H, cx = this.camX, T = this.T, th = this.theme;
    let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.sky[0]); g.addColorStop(.62, th.sky[1]); g.addColorStop(1, th.sky[2]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (th.stars) { c.fillStyle = '#fff'; for (const st of this.stars) { c.globalAlpha = .45 + .55 * Math.abs(Math.sin(this.time * 1.6 + st.x)); c.beginPath(); c.arc(st.x, st.y, st.r, 0, TAU); c.fill(); } c.globalAlpha = 1; }
    if (th.sun) {
      const { x, y } = th.sun; g = c.createRadialGradient(x, y, 6, x, y, 130); g.addColorStop(0, `rgba(${th.sun.glow},1)`); g.addColorStop(1, `rgba(${th.sun.glow},0)`);
      c.fillStyle = g; c.fillRect(x - 140, y - 140, 280, 280); c.fillStyle = th.sun.core; c.beginPath(); c.arc(x, y, this.def.theme === 'sunset' ? 44 : 30, 0, TAU); c.fill();
    }
    if (th.moon) {
      const { x, y } = th.moon; g = c.createRadialGradient(x, y, 10, x, y, 110); g.addColorStop(0, 'rgba(220,230,255,.55)'); g.addColorStop(1, 'rgba(220,230,255,0)');
      c.fillStyle = g; c.fillRect(x - 120, y - 120, 240, 240); c.fillStyle = '#fff7da'; c.beginPath(); c.arc(x, y, 30, 0, TAU); c.fill();
      c.fillStyle = 'rgba(200,190,150,.35)'; [[-8, -6, 6], [9, 7, 5], [6, -12, 3.5]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(x + dx, y + dy, r, 0, TAU); c.fill(); });
    }
    [[60, 70, 1], [380, 120, .8], [700, 60, 1.1], [1000, 100, .9], [1350, 70, 1]].forEach(([x, y, s]) => drawCloud(c, ((x - cx * .08 + this.time * 8) % 1600 + 1600) % 1600 - 160, y, s, th.cloudA));
    // ภูเขาไกล
    const mt = cx * .18;
    for (let i = Math.floor(mt / 300) - 1; i < Math.floor(mt / 300) + 5; i++) {
      const x = i * 300 - mt + hash1(i) * 60, h = 170 + hash1(i + 4) * 90, w = 300 + hash1(i + 8) * 120;
      c.fillStyle = hash1(i + 2) > .5 ? th.mtn[0] : th.mtn[1]; c.beginPath(); c.moveTo(x, 420); c.lineTo(x + w / 2, 420 - h); c.lineTo(x + w, 420); c.fill();
      if (th.snow) { c.fillStyle = th.snow; c.beginPath(); c.moveTo(x + w / 2, 420 - h); c.lineTo(x + w / 2 - 34, 420 - h + 46); c.lineTo(x + w / 2 - 12, 420 - h + 38); c.lineTo(x + w / 2, 420 - h + 52); c.lineTo(x + w / 2 + 14, 420 - h + 38); c.lineTo(x + w / 2 + 34, 420 - h + 46); c.fill(); }
    }
    // เนินป่า
    const fo = cx * .42;
    c.fillStyle = th.hill; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 12; x += 12) c.lineTo(x, 380 + Math.sin((x + fo) * .006) * 26 + Math.sin((x + fo) * .017) * 10);
    c.lineTo(W, H); c.fill();
    for (let i = Math.floor(fo / 140) - 1; i < Math.floor(fo / 140) + 9; i++) {
      const x = i * 140 - fo + hash1(i * 3) * 50, y = 384 + Math.sin((x + fo) * .006) * 26 + Math.sin((x + fo) * .017) * 10, k = hash1(i + 1), sc = .9 + hash1(i) * .4;
      if (th.trees === 'sakura') { if (k > .45) drawSakuraTree(c, x, y + 6, .7 + hash1(i) * .3, hash1(i + 5)); else drawRoundTree(c, x, y + 6, sc); }
      else if (th.trees === 'autumn') drawRoundTree(c, x, y + 6, sc, k > .5 ? '#e8823a' : '#d9534f', k > .5 ? '#f7b267' : '#f08a7e');
      else drawRoundTree(c, x, y + 6, sc, k > .5 ? '#1f5c5a' : '#2a4f74', k > .5 ? '#2f7a73' : '#3a6a96');
    }
    if (th.fireflies) for (let i = 0; i < 18; i++) {
      const fx = ((hash1(i) * 1400 - cx * .3 + Math.sin(this.time * .6 + i) * 30) % 1000 + 1000) % 1000 - 20, fy = 220 + hash1(i + 30) * 240 + Math.sin(this.time * 1.3 + i * 2) * 14;
      const a = .35 + .65 * Math.abs(Math.sin(this.time * 2 + i)); g = c.createRadialGradient(fx, fy, 0, fx, fy, 10); g.addColorStop(0, `rgba(255,240,140,${a})`); g.addColorStop(1, 'rgba(255,240,140,0)');
      c.fillStyle = g; c.beginPath(); c.arc(fx, fy, 10, 0, TAU); c.fill();
    }
    c.save(); c.translate(-Math.round(cx), 0);
    // แผ่นพื้น
    const ca = Math.max(0, Math.floor(cx / T) - 1), cb = Math.min(this.C - 1, Math.ceil((cx + W) / T) + 1);
    for (let r = 0; r < this.R; r++) for (let cc = ca; cc <= cb; cc++) {
      const v = this.grid[r][cc]; if (!v) continue;
      const img = v === 1 ? (this.solid(cc, r - 1) ? this.tDirt : this.tGrass) : v === 2 ? this.tBrick : this.tSpike;
      c.drawImage(img, cc * T, r * T, T, T);
      if (th.flowers && v === 1 && !this.solid(cc, r - 1) && hash1(cc * 7 + r) > .6) drawFlower(c, cc * T + 10 + hash1(cc) * 25, r * T - 2, 4, hash1(cc + 1) > .5 ? '#ff8fb8' : '#fff');
    }
    // ไอเท็ม
    for (const it of this.items) {
      if (it.got && it.t !== 'flag') continue; const x = it.c * T + T / 2, y = it.r * T + T / 2;
      if (x < cx - 60 || x > cx + W + 60) continue;
      if (it.t === 'coin') this.coin(c, x, y + Math.sin(this.time * 3 + it.c) * 3, it.c);
      else if (it.t === 'gem') this.gem(c, x, y + Math.sin(this.time * 2.5 + it.c) * 5);
      else if (it.t === 'spring') this.spring(c, it.c * T, it.r * T, it.anim > 0);
      else if (it.t === 'flag') this.flag(c, it.c * T + T / 2, it.r * T + T, it.got);
    }
    // สไลม์
    for (const e of this.enemies) if (e.alive || e.sq > 0) this.slime(c, e);
    // เป้าหมาย
    this.goalDraw(c);
    // ผู้เล่น
    if (!this.demo) { const p = this.p; if (!(p.hurt > 0 && Math.floor(this.time * 14) % 2)) this.fox(c, p.x + p.w / 2, p.y + p.h, p.face); }
    c.restore();
  }
  coin(c, x, y, k) {
    const sx = Math.max(.15, Math.abs(Math.cos(this.time * 3 + k * .7)));
    c.save(); c.translate(x, y); c.scale(sx, 1);
    c.fillStyle = '#f5b400'; c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.fill();
    c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill();
    c.strokeStyle = '#b07800'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.stroke();
    c.fillStyle = '#f5b400'; rrect(c, -2, -5.5, 4, 11, 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.ellipse(-4, -5, 2, 3.5, .5, 0, TAU); c.fill();
    c.restore();
  }
  gem(c, x, y) {
    c.save(); c.translate(x, y);
    const g = c.createRadialGradient(0, 0, 2, 0, 0, 36); g.addColorStop(0, 'rgba(160,240,255,.6)'); g.addColorStop(1, 'rgba(160,240,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(0, -18); c.lineTo(15, -4); c.lineTo(0, 18); c.lineTo(-15, -4); c.closePath();
    const g2 = c.createLinearGradient(-15, -18, 15, 18); g2.addColorStop(0, '#c9f7ff'); g2.addColorStop(.5, '#5fd6f2'); g2.addColorStop(1, '#7b8cff'); c.fillStyle = g2; c.fill();
    c.strokeStyle = '#3a5ec2'; c.lineWidth = 2.5; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-15, -4); c.lineTo(15, -4); c.moveTo(-6, -4); c.lineTo(0, 18); c.lineTo(6, -4); c.stroke();
    const tw = .5 + .5 * Math.sin(this.time * 6); c.fillStyle = `rgba(255,255,255,${tw})`; drawStar(c, 10, -14, 5, 0); c.fill();
    c.restore();
  }
  spring(c, x, y, active) {
    const T = this.T, h = active ? 12 : 22;
    c.fillStyle = '#5b6b8c'; rrect(c, x + 8, y + T - 7, T - 16, 7, 3); c.fill();
    c.strokeStyle = '#e5484d'; c.lineWidth = 4; c.beginPath();
    for (let i = 0; i <= 4; i++) { const yy = y + T - 7 - i * (h / 4); c.lineTo(x + (i % 2 ? T - 14 : 14), yy); }
    c.stroke();
    c.fillStyle = '#ff6b6b'; rrect(c, x + 6, y + T - 10 - h, T - 12, 8, 4); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; rrect(c, x + 10, y + T - 9 - h, T - 20, 2.5, 1); c.fill();
  }
  flag(c, x, y, on) {
    c.fillStyle = '#8a6a4f'; rrect(c, x - 3, y - 92, 6, 92, 3); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 94, 6, 0, TAU); c.fill();
    const wave = Math.sin(this.time * 6) * 4;
    c.fillStyle = on ? '#4fbf85' : '#c7cfdc'; c.beginPath(); c.moveTo(x + 3, y - 88); c.quadraticCurveTo(x + 22, y - 82 + wave, x + 42, y - 76); c.lineTo(x + 3, y - 60); c.fill();
    if (on) { c.fillStyle = '#fff'; c.font = '700 14px Mali, sans-serif'; c.fillText('✓', x + 12, y - 70); }
  }
  slime(c, e) {
    const x = e.x + e.w / 2, y = e.y + e.h; c.save(); c.translate(x, y);
    if (!e.alive) {
      c.globalAlpha = Math.max(0, e.sq * 2);
      c.fillStyle = '#2a9d8f';
      c.fillRect(-16, -4, 32, 4);
      c.restore();
      return;
    }
    const s = 1 + Math.sin(e.ph) * .08; c.scale(1 / s, s);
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
    const { x, y, r } = this.goal, t = this.time, popped = this.rescued;
    const hop = popped ? Math.abs(Math.sin(t * 8)) * -26 : Math.sin(t * 2) * 6;
    const cy = popped ? 10 * this.T - 21 + hop : y + hop;
    c.save(); c.translate(x, cy);
    c.fillStyle = '#ffd166';
    c.strokeStyle = '#b8860b';
    c.lineWidth = 2.4;
    c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#f77f00';
    c.beginPath(); c.moveTo(14, -2); c.lineTo(24, 2); c.lineTo(14, 6); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#1b263b';
    c.fillRect(6, -6, 4, 5);
    c.fillStyle = '#ffffff';
    c.fillRect(8, -6, 2, 2);
    c.fillStyle = '#f4a261';
    c.fillRect(-10, 0, 10, 6);
    c.restore();
    if (!popped) {
      c.save(); c.translate(x, y + Math.sin(t * 2) * 6);
      c.fillStyle = 'rgba(180, 230, 255, 0.35)';
      c.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      c.lineWidth = 3;
      c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, r - 10, -Math.PI * 0.75, -Math.PI * 0.35); c.stroke();
      c.restore();
      const by = y - r - 40 + Math.sin(t * 3) * 4;
      c.fillStyle = '#ffffff'; c.strokeStyle = '#1b263b'; c.lineWidth = 2.4;
      rrect(c, x - 54, by - 18, 108, 36, 8); c.fill(); c.stroke();
      c.fillStyle = '#e63946'; c.font = 'bold 18px Tahoma, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('ช่วยด้วย!', x, by);
    } else outlined(c, 'ช่วยสำเร็จ! 🎉', x, y - 100, 36, '#ffd166');
  }
  fox(c, x, y, face) {
    const p = this.p, air = !p.ground && this.state !== 'ready', ph = Math.sin(p.run), dead = this.state === 'dying';
    c.save(); c.translate(x, y); c.scale(face, 1);

    // Retro 16-bit Pixel Hero (สไตล์คลาสสิกเรโทร คมชัด สะอาดตา ไม่เหมือนรูป AI เวกเตอร์)
    const ps = 2.8;
    const px = (col, row, w, h, color) => {
      c.fillStyle = color;
      c.fillRect(Math.round(col * ps), Math.round(row * ps), Math.round(w * ps), Math.round(h * ps));
    };

    const bob = (!air && Math.abs(p.vx) < 1) ? Math.round(Math.sin(this.time * 5) * 0.7) : 0;
    const legOffset = air ? 0 : Math.round(ph * 2.5);

    // 1. เงาใต้เท้า
    if (!air && !dead) {
      c.fillStyle = 'rgba(0, 0, 0, 0.25)';
      c.beginPath();
      c.ellipse(0, 0, 13, 3.5, 0, 0, TAU);
      c.fill();
    }

    // 2. ขาและรองเท้า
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

    // 3. ลำตัว เสื้อแจ็กเก็ตผจญภัย และกระเป๋าเป้
    const by = -10 + bob;
    px(-5, by, 2, 4, '#6f4e37'); // กระเป๋าเป้หลัง
    px(-5, by + 1, 1, 2, '#8b5a2b');
    px(-3, by, 6, 5, '#2a6f97'); // เสื้อแจ็กเก็ตสีน้ำเงิน
    px(-1, by + 1, 3, 4, '#014f86'); // ซิป/เสื้อตัวใน
    px(-2, by + 1, 1, 3, '#6f4e37'); // สายสะพาย
    px(-3, by + 4, 6, 1, '#3a2010'); // เข็มขัด
    px(-1, by + 4, 2, 1, '#f4a261'); // หัวเข็มขัด

    // 4. แขน
    if (air) {
      px(-5, by - 2, 2, 4, '#2a6f97');
      px(-5, by - 4, 2, 2, '#fcd5b5');
      px(3, by - 2, 2, 4, '#468faf');
      px(3, by - 4, 2, 2, '#fcd5b5');
    } else if (dead) {
      px(-4, by + 2, 8, 2, '#2a6f97');
      px(4, by + 2, 2, 2, '#fcd5b5');
    } else {
      const armSwing = Math.round(ph * 2);
      px(-4 - armSwing, by + 1, 2, 3, '#1d3557');
      px(-4 - armSwing, by + 4, 2, 2, '#fcd5b5');
      px(2 + armSwing, by + 1, 2, 3, '#468faf');
      px(2 + armSwing, by + 4, 2, 2, '#fcd5b5');
    }

    // 5. หัว ใบหน้า และหมวกแก๊ป
    const hy = -16 + bob;
    px(-1, hy + 5, 3, 1, '#fcd5b5'); // คอ
    px(-4, hy + 1, 2, 4, '#3d2616'); // ผมหลัง
    px(-2, hy + 1, 5, 4, '#fcd5b5'); // ใบหน้า
    px(-2, hy + 1, 2, 1, '#3d2616'); // ปอยผม
    px(0, hy + 1, 1, 1, '#3d2616');

    // ตา
    if (dead) {
      c.strokeStyle = '#1b263b'; c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo((1) * ps, (hy + 2) * ps); c.lineTo((3) * ps, (hy + 4) * ps);
      c.moveTo((3) * ps, (hy + 2) * ps); c.lineTo((1) * ps, (hy + 4) * ps);
      c.stroke();
    } else {
      px(1, hy + 2, 2, 2, '#1b263b'); // ตาสไตล์เรโทร
      px(2, hy + 2, 1, 1, '#ffffff'); // ประกายตาพิกเซล
      px(1, hy + 4, 2, 1, '#e07a5f'); // รอยยิ้ม
    }

    // หมวกแก๊ปสีแดง (Retro Cap)
    px(-4, hy - 2, 7, 3, '#c1121f');
    px(-3, hy - 3, 5, 1, '#9b111e');
    px(1, hy, 4, 1, '#780000'); // ปีกหมวก
    px(2, hy + 1, 3, 1, '#9b111e');
    px(-2, hy - 1, 3, 1, '#ffffff'); // โลโก้สีขาวบนหมวก

    c.restore();
  }
  hud(c) {
    if (this.state === 'ready') return;
    for (let i = 0; i < 3; i++) drawHeart(c, 36 + i * 38, 38, 1.35, i < this.hearts);
    this.hudPill(c, 18, 66, 120, '🪙', '× ' + this.coins);
    this.hudPill(c, 146, 66, 96, '💎', '× ' + this.gems);
    this.hudPill(c, this.W - 200, 16, 182, '⭐', fmt(this.score));
    this.hudPill(c, this.W - 200, 66, 182, '⏱️', Math.ceil(this.timeLeft) + ' วินาที');
    // แถบความคืบหน้า
    const bx = 300, bw = 360, by = 34, prog = clamp(this.p.x / (this.goal.x - 40), 0, 1);
    outlined(c, `ด่าน ${this.def.no} · ${this.def.name_th}`, this.W / 2, 16, 16, '#fff', 'rgba(40,30,60,.75)');
    c.fillStyle = 'rgba(255,255,255,.85)'; rrect(c, bx, by, bw, 14, 7); c.fill();
    c.fillStyle = '#ffb84d'; rrect(c, bx, by, Math.max(14, bw * prog), 14, 7); c.fill();
    c.font = '22px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('🏃', bx + bw * prog, by + 6); c.fillText('🫧', bx + bw + 16, by + 6);
  }
}
