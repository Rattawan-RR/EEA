/* =====================================================================
   Bubble Rescue — levels.js : ออกแบบด่าน 1 ด่าน + ธีม + สูตรคะแนน
   (ไฟล์นี้ใช้ได้ทั้งในเบราว์เซอร์และ Node — ไม่มีโค้ดวาดภาพ)
   ===================================================================== */
'use strict';
const LEVEL_DEFS = {
  meadow: {
    no: 1, slug: 'meadow', name: 'Sakura Meadow', name_th: 'ทุ่งซากุระ', icon: '🌸', theme: 'day', cols: 250, time: 180, slimeSpeed: 55, difficulty: 1, minClear: 12, color: '#ff8fb8',
    description: 'ด่านผจญภัยท่ามกลางทุ่งซากุระ วิ่ง กระโดด หลบมอนสเตอร์ และใช้สปริงเก็บเพชรเพื่อช่วยเพื่อนในฟองสบู่',
    build(L) {
      // โซน 1: เริ่มต้นทุ่งซากุระ
      L.ground(0, 22); L.coins(7, 8, 3); L.slime(15); L.plat(17, 7, 3); L.coins(17, 6, 3);
      L.coins(23, 7, 1); L.ground(26, 44); L.plat(29, 7, 4); L.coins(29, 6, 3);
      L.col(36, 9); L.col(37, 8); L.col(38, 8); L.slime(41); L.coins(36, 7, 1); L.coins(37, 6, 2);
      L.ground(45, 58); L.spikes(47, 50); L.plat(46, 6, 5); L.coins(46, 5, 3);
      L.item('spring', 54, 9); L.item('gem', 54, 2); L.coins(56, 8, 1); L.item('flag', 57, 9);

      // โซน 2: เนินเขาและสะพานลอยฟ้า
      L.plat(60, 8, 5); L.coins(60, 7, 3); L.plat(65, 7, 4); L.coins(65, 6, 3);
      L.ground(70, 89); L.slime(78); L.slime(85);
      L.col(86, 9); L.col(87, 8); L.col(88, 7); L.col(89, 6); L.plat(90, 6, 6); L.coins(90, 5, 3); L.item('gem', 97, 3);
      L.ground(100, 124); L.item('flag', 101, 9); L.slime(105); L.slime(111); L.slime(117); L.coins(103, 8, 3, 2);
      L.plat(108, 6, 4); L.coins(108, 5, 3); L.plat(115, 6, 4); L.coins(115, 5, 3);

      // โซน 3: สวนลอยฟ้าและจุดกระโดดสปริงสูง (ส่วนขยาย)
      L.ground(128, 145); L.item('spring', 132, 9); L.plat(135, 5, 4); L.coins(135, 4, 3);
      L.spikes(141, 143); L.plat(140, 7, 4); L.coins(140, 6, 3);
      L.ground(148, 172); L.item('flag', 149, 9); L.slime(155); L.slime(163);
      L.col(158, 9); L.col(159, 8); L.col(160, 7); L.plat(161, 6, 5); L.coins(161, 5, 3);
      L.item('spring', 168, 9); L.item('gem', 168, 2); L.plat(173, 7, 4); L.coins(173, 6, 3);

      // โซน 4: ทางข้ามหุบเหวและช่วยเพื่อนที่เส้นชัย (ส่วนขยาย)
      L.plat(180, 6, 4); L.plat(186, 6, 4); L.coins(186, 5, 3);
      L.ground(192, 215); L.item('flag', 193, 9); L.slime(198); L.slime(207);
      L.col(200, 9); L.col(201, 8); L.col(202, 7); L.plat(203, 5, 5); L.coins(203, 4, 3);
      L.ground(218, 249); L.spikes(220, 222); L.plat(219, 7, 4); L.coins(219, 6, 3);
      L.item('spring', 225, 9); L.item('gem', 225, 3);
      L.slime(232); L.coins(230, 8, 2);
      L.col(249, 0); L.goal(242);
    }
  }
};
const LEVEL_ORDER = ['meadow'];

// สร้างข้อมูลด่าน (ตาราง tile, ไอเท็ม, ศัตรู) จากคำนิยาม
function buildLevelData(def, T = 45) {
  const C = def.cols, R = 12, g = Array.from({ length: R }, () => new Array(C).fill(0)); // 0 ว่าง 1 ดิน 2 แท่น 3 หนาม
  const items = [], enemies = []; let goal = null;
  const L = {
    ground(a, b, top = 10) { for (let c = a; c <= b; c++) for (let r = top; r < R; r++) g[r][c] = 1; },
    plat(c, r, n) { for (let i = 0; i < n; i++) g[r][c + i] = 2; },
    col(c, top) { for (let r = top; r < R; r++) g[r][c] = 1; },
    spikes(a, b, row = 9) { for (let c = a; c <= b; c++) g[row][c] = 3; },
    coins(c, r, n, step = 1) { for (let i = 0; i < n; i++) items.push({ t: 'coin', c: c + i * step, r }); },
    item(t, c, r) { items.push({ t, c, r }); },
    slime(c, r = 9) { enemies.push({ x: c * T + 4, y: (r + 1) * T - 30, w: 38, h: 30, vx: -def.slimeSpeed, alive: true, sq: 0, ph: (c * 1.7) % 6 }); },
    goal(c) { goal = { x: c * T + T / 2, y: 8.1 * T, r: 60 }; },
  };
  def.build(L);
  return { grid: g, items, enemies, goal, cols: C, rows: R, T,
    totals: { coins: items.filter(i => i.t === 'coin').length, gems: items.filter(i => i.t === 'gem').length, enemies: enemies.length } };
}
// สูตรคะแนนของเกม (คำนวณในหน้าเว็บ แล้วบันทึกลงตาราง scores)
function calcScore(r, timeLimit) {
  let s = r.coins * 50 + r.enemies * 100 + r.gems * 250;
  if (r.cleared) s += 3000 + Math.floor(Math.max(0, timeLimit - r.time)) * 20 + r.hearts * 500;
  return s;
}
if (typeof module !== 'undefined') module.exports = { LEVEL_DEFS, LEVEL_ORDER, buildLevelData, calcScore };
