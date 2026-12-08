/* =====================================================================
   Bubble Rescue — js/levels.js
   หน้าที่ : เก็บแบบแปลนด่านทั้ง 2 ด่าน (ทุ่งซากุระ & เนินเขายามเย็น) และสูตรคำนวณคะแนน
   เชื่อมโยง :
     - ถูกเรียกโดย js/game_bubble.js (ใช้ LEVEL_DEFS, buildLevelData, calcScore ตอนเล่นเกม)
     - ถูกเรียกโดย js/app.js (ใช้ LEVEL_DEFS, LEVEL_ORDER สร้างการ์ดด่านและปุ่ม "ด่านถัดไป")
     - ถูกเรียกโดย tools/check_project.mjs (ใช้นับเหรียญเทียบกับ data/seed.json)
   ===================================================================== */
'use strict';

// ข้อมูลตั้งค่าของแต่ละด่าน (key คือ slug ที่ตรงกับคอลัมน์ levels.slug ในฐานข้อมูล)
const LEVEL_DEFS = {
  meadow: {
    no: 1,
    slug: 'meadow',
    name: 'Sakura Meadow',
    name_th: 'ทุ่งซากุระ',
    theme: 'day',       // อ้างอิง THEMES.day ใน js/game_bubble.js
    cols: 250,          // ความยาวด่าน 250 ช่อง
    time: 180,          // เวลาจำกัด 180 วินาที
    slimeSpeed: 55,     // ความเร็วเดินของสไลม์
    difficulty: 1,
    minClear: 12,
    color: '#ff8fb8',   // สีป้ายชื่อด่านในการ์ดหน้าแรก
    description: 'ด่านผจญภัยท่ามกลางทุ่งซากุระ วิ่ง กระโดด หลบมอนสเตอร์ และใช้สปริงเก็บเพชรเพื่อช่วยเพื่อนในฟองสบู่',
    build(L) {
      // โซน 1: เริ่มต้นทุ่งซากุระ (17 เหรียญ)
      L.ground(0, 22);
      L.coins(7, 8, 3);
      L.slime(15);
      L.plat(17, 7, 3);
      L.coins(17, 6, 3);

      L.coins(23, 7, 1);
      L.ground(26, 44);
      L.plat(29, 7, 4);
      L.coins(29, 6, 3);

      L.col(36, 9);
      L.col(37, 8);
      L.col(38, 8);
      L.slime(41);
      L.coins(36, 7, 1);
      L.coins(37, 6, 2);

      L.ground(45, 58);
      L.spikes(47, 50);
      L.plat(46, 6, 5);
      L.coins(46, 5, 3);
      L.item('spring', 54, 9);
      L.item('gem', 54, 2);
      L.coins(56, 8, 1);
      L.item('flag', 57, 9);

      // โซน 2: เนินเขาและสะพานลอยฟ้า (18 เหรียญ)
      L.plat(60, 8, 5);
      L.coins(60, 7, 3);
      L.plat(65, 7, 4);
      L.coins(65, 6, 3);

      L.ground(70, 89);
      L.slime(78);
      L.slime(85);
      L.col(86, 9);
      L.col(87, 8);
      L.col(88, 7);
      L.col(89, 6);
      L.plat(90, 6, 6);
      L.coins(90, 5, 3);
      L.item('gem', 97, 3);

      L.ground(100, 124);
      L.item('flag', 101, 9);
      L.slime(105);
      L.slime(111);
      L.slime(117);
      L.coins(103, 8, 3, 2);
      L.plat(108, 6, 4);
      L.coins(108, 5, 3);
      L.plat(115, 6, 4);
      L.coins(115, 5, 3);

      // โซน 3: สวนลอยฟ้าและจุดกระโดดสปริงสูง (12 เหรียญ)
      L.ground(128, 145);
      L.item('spring', 132, 9);
      L.plat(135, 5, 4);
      L.coins(135, 4, 3);
      L.spikes(141, 143);
      L.plat(140, 7, 4);
      L.coins(140, 6, 3);

      L.ground(148, 172);
      L.item('flag', 149, 9);
      L.slime(155);
      L.slime(163);
      L.col(158, 9);
      L.col(159, 8);
      L.col(160, 7);
      L.plat(161, 6, 5);
      L.coins(161, 5, 3);
      L.item('spring', 168, 9);
      L.item('gem', 168, 2);
      L.plat(173, 7, 4);
      L.coins(173, 6, 3);

      // โซน 4: ทางข้ามหุบเหวและเส้นชัย (11 เหรียญ -> รวม 58 เหรียญ)
      L.plat(180, 6, 4);
      L.plat(186, 6, 4);
      L.coins(186, 5, 3);

      L.ground(192, 215);
      L.item('flag', 193, 9);
      L.slime(198);
      L.slime(207);
      L.col(200, 9);
      L.col(201, 8);
      L.col(202, 7);
      L.plat(203, 5, 5);
      L.coins(203, 4, 3);

      L.ground(218, 249);
      L.spikes(220, 222);
      L.plat(219, 7, 4);
      L.coins(219, 6, 3);
      L.item('spring', 225, 9);
      L.item('gem', 225, 3);
      L.slime(232);
      L.coins(230, 8, 2);

      L.col(249, 0);
      L.goal(242);
    }
  },

  sunset: {
    no: 2,
    slug: 'sunset',
    name: 'Sunset Hills',
    name_th: 'เนินเขายามเย็น',
    theme: 'sunset',
    cols: 190,
    time: 150,
    slimeSpeed: 75,
    difficulty: 2,
    minClear: 15,
    color: '#ff8a5b',
    description: 'ด่านเนินเขายามเย็น กระโดดข้ามหุบเหว หลบหนามและสไลม์ที่เร็วขึ้น เพื่อช่วยเพื่อนในฟองสบู่ก่อนตะวันลับขอบฟ้า',
    build(L) {
      // โซน 1: เนินเขายามเย็น (13 เหรียญ)
      L.ground(0, 18);
      L.coins(7, 8, 3);
      L.slime(13);
      L.plat(14, 7, 4);
      L.coins(14, 6, 3);

      L.ground(22, 42);
      L.col(26, 9);
      L.col(27, 8);
      L.col(28, 8);
      L.coins(27, 6, 2);
      L.spikes(30, 31);
      L.plat(29, 7, 4);
      L.coins(29, 6, 3);
      L.slime(38);
      L.coins(43, 7, 2);

      // โซน 2: สะพานกลางหุบเหว (15 เหรียญ)
      L.ground(46, 62);
      L.item('flag', 47, 9);
      L.spikes(51, 54);
      L.plat(50, 7, 5);
      L.coins(51, 6, 3);
      L.item('spring', 58, 9);
      L.item('gem', 58, 2);

      L.plat(64, 8, 4);
      L.coins(64, 7, 3);
      L.plat(70, 6, 4);
      L.coins(70, 5, 3);
      L.plat(76, 7, 4);
      L.coins(76, 6, 3);

      L.ground(82, 98);
      L.slime(88);
      L.slime(94);
      L.plat(86, 6, 5);
      L.coins(87, 5, 3);
      L.item('gem', 92, 3);
      L.item('flag', 97, 9);

      // โซน 3: ขั้นบันไดแสงสนธยา (10 เหรียญ)
      L.plat(100, 8, 4);
      L.coins(101, 7, 2);
      L.ground(106, 126);
      L.spikes(110, 112);
      L.plat(109, 7, 4);
      L.coins(109, 6, 3);
      L.slime(117);
      L.slime(122);
      L.col(124, 9);
      L.col(125, 8);
      L.col(126, 7);

      L.plat(129, 6, 5);
      L.coins(130, 5, 3);
      L.plat(136, 7, 4);
      L.coins(137, 6, 2);
      L.item('spring', 138, 6);
      L.item('gem', 141, 2);

      // โซน 4: ยอดเขาก่อนค่ำและเส้นชัย (9 เหรียญ -> รวม 47 เหรียญ)
      L.ground(143, 165);
      L.item('flag', 144, 9);
      L.slime(150);
      L.slime(157);
      L.plat(149, 6, 4);
      L.coins(149, 5, 3);
      L.spikes(159, 161);
      L.plat(158, 7, 4);
      L.coins(158, 6, 3);

      L.ground(168, 189);
      L.item('spring', 171, 9);
      L.item('gem', 171, 2);
      L.slime(176);
      L.coins(174, 8, 3);
      L.col(189, 0);
      L.goal(183);
    }
  }
};

// ลำดับด่านที่เปิดให้เล่นบนหน้าเว็บ (app.js ใช้กรองเฉพาะด่านเหล่านี้มาแสดง)
const LEVEL_ORDER = ['meadow', 'sunset'];

/**
 * สร้างตารางแผนที่ (Grid) ไอเท็ม ศัตรู และเส้นชัย จากคำนิยามของด่าน
 * ถูกเรียกโดย BubbleGame.reset() ใน js/game_bubble.js และ tools/check_project.mjs
 * ค่าใน grid: 0 = ว่าง, 1 = ดิน, 2 = แท่นลอย, 3 = หนาม
 */
function buildLevelData(levelDef, tileSize = 45) {
  const cols = levelDef.cols;
  const rows = 12;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const items = [];
  const enemies = [];
  let goal = null;

  // ชุดคำสั่งย่อสำหรับวางองค์ประกอบในเมธอด build(L) ของแต่ละด่าน
  const builder = {
    ground(startCol, endCol, topRow = 10) { // วางพื้นดินตั้งแต่คอลัมน์ startCol ถึง endCol
      for (let col = startCol; col <= endCol; col++) {
        for (let row = topRow; row < rows; row++) {
          grid[row][col] = 1;
        }
      }
    },
    plat(startCol, row, length) { // วางแท่นกระโดดลอยฟ้า
      for (let i = 0; i < length; i++) {
        grid[row][startCol + i] = 2;
      }
    },
    col(colIndex, topRow) { // วางเสาดินแนวตั้งตั้งแต่แถว topRow ลงไป
      for (let row = topRow; row < rows; row++) {
        grid[row][colIndex] = 1;
      }
    },
    spikes(startCol, endCol, row = 9) { // วางกับดักหนาม
      for (let col = startCol; col <= endCol; col++) {
        grid[row][col] = 3;
      }
    },
    coins(startCol, row, count, step = 1) { // วางแถวเหรียญ
      for (let i = 0; i < count; i++) {
        items.push({ t: 'coin', c: startCol + i * step, r: row });
      }
    },
    item(type, col, row) { // วางไอเท็มเดี่ยว เช่น spring, gem, flag
      items.push({ t: type, c: col, r: row });
    },
    slime(col, row = 9) { // วางมอนสเตอร์สไลม์ (หันเดินไปทางซ้ายก่อน)
      enemies.push({
        x: col * tileSize + 4,
        y: (row + 1) * tileSize - 30,
        w: 38,
        h: 30,
        vx: -levelDef.slimeSpeed,
        alive: true,
        sq: 0,
        ph: (col * 1.7) % 6
      });
    },
    goal(col) { // วางลูกเจี๊ยบในฟองสบู่ที่เส้นชัย
      goal = {
        x: col * tileSize + tileSize / 2,
        y: 8.1 * tileSize,
        r: 60
      };
    }
  };

  levelDef.build(builder);

  return {
    grid,
    items,
    enemies,
    goal,
    cols,
    rows,
    T: tileSize,
    totals: {
      coins: items.filter(item => item.t === 'coin').length,
      gems: items.filter(item => item.t === 'gem').length,
      enemies: enemies.length
    }
  };
}

/**
 * สูตรคำนวณคะแนนของเกม (ถูกเรียกโดย BubbleGame.score และ BubbleGame.updateEnd() ใน js/game_bubble.js)
 * - เหรียญ 50, สไลม์ 100, เพชร 250
 * - ผ่านด่าน +3000 + โบนัสเวลาที่เหลือ x20 + หัวใจที่เหลือ x500
 */
function calcScore(result, timeLimit) {
  let score = result.coins * 50 + result.enemies * 100 + result.gems * 250;
  if (result.cleared) {
    const timeBonus = Math.floor(Math.max(0, timeLimit - result.time)) * 20;
    const heartBonus = result.hearts * 500;
    score += 3000 + timeBonus + heartBonus;
  }
  return score;
}

// ส่งออกให้ Node.js (เช่น tools/check_project.mjs) นำไป require() ได้ ส่วนบนเบราว์เซอร์จะข้ามบรรทัดนี้
if (typeof module !== 'undefined') {
  module.exports = { LEVEL_DEFS, LEVEL_ORDER, buildLevelData, calcScore };
}
