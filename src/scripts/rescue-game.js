(function () {
  // ============================================================================
  // 春季花园 · 兔子回家 —— 核心玩法、队伍跟随、视线遮挡与自动保护逻辑
  // 设计依据：docs/SPRING_RESCUE.md
  // ============================================================================

  const Art = window.SpringRescueArt;
  const PROGRESS_KEY = 'nn_game_progress_v1';
  const COOLDOWN_SEC = 12.0;

  // 渲染排序描述项类型常量（避免每帧创建闭包）
  const DRAW_HEDGE = 1;
  const DRAW_FOUNTAIN = 2;
  const DRAW_BENCH = 3;
  const DRAW_ROSE_GATE = 4;
  const DRAW_LANTERN = 5;
  const DRAW_TREE = 6;
  const DRAW_SIGNPOST = 7;
  const DRAW_SAFE_ARCH = 8;
  const DRAW_SAFE_ROOF = 9;
  const DRAW_KEY = 10;
  const DRAW_GEM = 11;
  const DRAW_BUNNY = 12;
  const DRAW_MONSTER = 13;
  const DRAW_GIRL = 14;

  const ROLE_INFO = {
    yigao: {
      name: '希林娜依高',
      short: '依高',
      avatar: 'assets/common/avatars/yigao_face.png',
      skillName: '放大镜侦察',
      skillSvg: '<svg viewBox="0 0 28 28" width="24" height="24"><circle cx="12" cy="12" r="7" fill="rgba(255,255,255,0.28)" stroke="#fff" stroke-width="2.6"/><line x1="17.2" y1="17.2" x2="24" y2="24" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>',
      passiveDesc: '跟队预警方向'
    },
    yiyi: {
      name: '希林娜依依',
      short: '依依',
      avatar: 'assets/common/avatars/yiyi_face.png',
      skillName: '向日葵加速',
      skillSvg: '<svg viewBox="0 0 28 28" width="25" height="25"><g fill="#ffe169"><circle cx="14" cy="5" r="3"/><circle cx="14" cy="23" r="3"/><circle cx="5" cy="14" r="3"/><circle cx="23" cy="14" r="3"/><circle cx="7.6" cy="7.6" r="3"/><circle cx="20.4" cy="7.6" r="3"/><circle cx="7.6" cy="20.4" r="3"/><circle cx="20.4" cy="20.4" r="3"/></g><circle cx="14" cy="14" r="5.2" fill="#6f4725" stroke="#fff" stroke-width="1.2"/></svg>',
      passiveDesc: '逼近自动加速'
    },
    secretary: {
      name: '秘书',
      short: '秘书',
      avatar: 'assets/common/avatars/secretary_face.png',
      skillName: '手账隐身',
      skillSvg: '<svg viewBox="0 0 28 28" width="24" height="24"><rect x="6" y="4" width="16" height="20" rx="3" fill="rgba(255,255,255,0.25)" stroke="#fff" stroke-width="2.3"/><line x1="10" y1="4" x2="10" y2="24" stroke="#fff" stroke-width="1.8"/><circle cx="16" cy="14" r="2.6" fill="#ffe680"/></svg>',
      passiveDesc: '遇险自动隐身'
    }
  };

  // One complete left/right cycle advances 72 world units. Collisions and
  // joystick speed affect the gait through distance, never through wall time.
  function advanceGait(g, distance, dt, leader) {
    const moving = distance > .01;
    const prev = g.walkPhase || 0;
    const next = prev + distance / 72;
    if (leader && Math.floor(next * 2) !== Math.floor(prev * 2) && !g.stepDelay) {
      playSound('step');
      g.stepDelay = .11;
    }
    g.walkPhase = next % 1;
    g.stepDelay = Math.max(0, (g.stepDelay || 0) - dt);
    const mix = g.walkMix || 0;
    const target = moving ? Math.min(1, distance / dt / 70) : 0;
    g.walkMix = mix + (target - mix) * (1 - Math.exp(-dt * (moving ? 29 : 23)));
    if (g.walkMix < .015) g.walkMix = g.walkPhase = 0;
  }

  function playSound(name) {
    window.RescueSound?.play(name);
  }

  // 构建春季花园世界拓扑（1800 x 2160，远大于单屏视野 ~940 x 620）
  function createWorld() {
    const width = 1800;
    const height = 2160;

    // 供地面预烘焙的石板道路与广场
    const roadPolylines = [
      // 南边安全屋 → 中央喷泉广场（花瓣大道）
      { width: 148, pts: [[900, 1845], [900, 1410]] },
      // 中央喷泉广场 → 北边玫瑰园门前岔路口（中央捷径）
      { width: 156, pts: [[900, 1020], [900, 560]] },
      // 岔路口 → 玫瑰园大门内
      { width: 128, pts: [[900, 560], [900, 315]] },
      // 西侧长椅取钥匙环路（喷泉西侧 ↔ 西长椅 ↔ 北岔路西口）
      { width: 122, pts: [[690, 1200], [430, 1170], [395, 865], [440, 610], [740, 565]] },
      // 西中庭绕树篱横穿支路
      { width: 106, pts: [[395, 980], [745, 980]] },
      // 东边树篱小径（狭窄但安全，被高大树篱全程遮挡视线，两条回家路线之一）
      { width: 104, pts: [[1050, 565], [1275, 585], [1300, 920], [1300, 1380], [1255, 1690], [950, 1755]] },
      // 东树篱中部连接口（方便灵活进出）
      { width: 96, pts: [[1080, 1145], [1300, 1145]] }
    ];

    const plazas = [
      // 中央喷泉圆形大广场
      { shape: 'circle', x: 900, y: 1210, rx: 248, ry: 215 },
      // 玫瑰园门前北岔路小广场（能同时看到巡逻怪、中央入口和东侧树篱小径入口）
      { shape: 'rect', x: 700, y: 500, w: 420, h: 130, r: 42 },
      // 玫瑰园内部花径
      { shape: 'circle', x: 900, y: 345, rx: 145, ry: 88 }
    ];

    const safeHouse = { x: 680, y: 1825, w: 440, h: 255 };
    const fountain = { x: 900, y: 1200, r: 80 };
    const fountainSafeSpot = { x: 900, y: 1435 };
    const bench = { x: 312, y: 840 };
    const roseGarden = { x: 690, y: 215, w: 420, h: 255, gateX: 900, gateW: 136 };

    // 高大树篱（既阻挡移动，也阻挡毛球怪视线 blocksSight: true）
    const hedges = [
      // 东侧长树篱墙（分隔中央广场与东侧安全树篱小径，中留 1105..1185 小缺口）
      { x: 1115, y: 650, w: 92, h: 445, wallH: 32 },
      { x: 1115, y: 1190, w: 92, h: 440, wallH: 32 },
      // 东外侧边界树篱
      { x: 1388, y: 520, w: 92, h: 1190, wallH: 32 },
      // 西侧两座绕行树篱岛（供玩家实测绕树篱甩开追击）
      { x: 520, y: 675, w: 136, h: 245, wallH: 32 },
      { x: 520, y: 1035, w: 136, h: 240, wallH: 32 },
      // 西外侧树篱
      { x: 185, y: 560, w: 86, h: 720, wallH: 32 },
      // 南侧花瓣大道两翼矮树篱
      { x: 560, y: 1490, w: 190, h: 240, wallH: 28 },
      { x: 1050, y: 1490, w: 60, h: 180, wallH: 28 }
    ];

    const lanterns = [
      { x: 808, y: 502 }, { x: 992, y: 502 },
      { x: 810, y: 1485 }, { x: 990, y: 1485 },
      { x: 795, y: 1815 }, { x: 1005, y: 1815 },
      { x: 465, y: 810 }, { x: 1225, y: 535 }
    ];

    const trees = [
      { x: 560, y: 420 }, { x: 1255, y: 415 },
      { x: 270, y: 510 }, { x: 265, y: 1360 },
      { x: 1525, y: 780 }, { x: 1520, y: 1320 },
      { x: 540, y: 1840 }, { x: 1270, y: 1850 }
    ];

    const signposts = [
      { x: 1152, y: 525 }
    ];

    // 统一碰撞体列表（rect 与 circle）
    const colliders = [];
    for (const h of hedges) {
      colliders.push({ kind: 'rect', x: h.x, y: h.y, w: h.w, h: h.h, blocksSight: true, tag: 'hedge' });
    }
    // 喷泉碰撞（低矮水池不挡视线）
    colliders.push({ kind: 'circle', x: fountain.x, y: fountain.y, r: fountain.r, blocksSight: false, tag: 'fountain' });
    // 西边长椅碰撞
    colliders.push({ kind: 'rect', x: bench.x - 38, y: bench.y - 16, w: 76, h: 26, blocksSight: false, tag: 'bench' });
    // 樱花树树干轻碰撞
    for (const t of trees) {
      colliders.push({ kind: 'circle', x: t.x, y: t.y, r: 16, blocksSight: false, tag: 'tree' });
    }
    // 北边玫瑰园四面铁栏杆（铁栏透光不挡视线，严格封住未开门区域）
    const rg = roseGarden;
    const leftEnd = rg.gateX - rg.gateW / 2;
    const rightStart = rg.gateX + rg.gateW / 2;
    colliders.push({ kind: 'rect', x: rg.x - 8, y: rg.y - 10, w: rg.w + 16, h: 18, blocksSight: false, tag: 'fence' });
    colliders.push({ kind: 'rect', x: rg.x - 10, y: rg.y, w: 18, h: rg.h + 8, blocksSight: false, tag: 'fence' });
    colliders.push({ kind: 'rect', x: rg.x + rg.w - 8, y: rg.y, w: 18, h: rg.h + 8, blocksSight: false, tag: 'fence' });
    colliders.push({ kind: 'rect', x: rg.x, y: rg.y + rg.h - 10, w: leftEnd - rg.x, h: 18, blocksSight: false, tag: 'fence' });
    colliders.push({ kind: 'rect', x: rightStart, y: rg.y + rg.h - 10, w: rg.x + rg.w - rightStart, h: 18, blocksSight: false, tag: 'fence' });
    // 玫瑰园大门动态门锁碰撞体（closedOnly: true）
    colliders.push({
      kind: 'rect',
      x: leftEnd,
      y: rg.y + rg.h - 12,
      w: rg.gateW,
      h: 22,
      blocksSight: false,
      tag: 'gate',
      closedOnly: true
    });

    // 南边安全屋围墙（仅留正北花拱门 x: 826..974 进出）
    colliders.push({ kind: 'rect', x: safeHouse.x, y: safeHouse.y, w: 146, h: 24, blocksSight: true, tag: 'wall' });
    colliders.push({ kind: 'rect', x: safeHouse.x + safeHouse.w - 146, y: safeHouse.y, w: 146, h: 24, blocksSight: true, tag: 'wall' });
    colliders.push({ kind: 'rect', x: safeHouse.x, y: safeHouse.y, w: 20, h: safeHouse.h, blocksSight: true, tag: 'wall' });
    colliders.push({ kind: 'rect', x: safeHouse.x + safeHouse.w - 20, y: safeHouse.y, w: 20, h: safeHouse.h, blocksSight: true, tag: 'wall' });
    colliders.push({ kind: 'rect', x: safeHouse.x, y: safeHouse.y + safeHouse.h - 28, w: safeHouse.w, h: 32, blocksSight: true, tag: 'wall' });

    return {
      width,
      height,
      northVillaX: 900,
      northVillaY: 56,
      roadPolylines,
      plazas,
      safeHouse,
      fountain,
      fountainSafeSpot,
      bench,
      roseGarden,
      hedges,
      lanterns,
      trees,
      signposts,
      colliders
    };
  }

  // 几何碰撞与视线遮挡检测工具
  function segmentIntersectsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const checks = [
      [-dx, x1 - rx],
      [dx, rx + rw - x1],
      [-dy, y1 - ry],
      [dy, ry + rh - y1]
    ];
    for (let i = 0; i < 4; i++) {
      const p = checks[i][0];
      const q = checks[i][1];
      if (Math.abs(p) < 1e-8) {
        if (q < 0) return false;
      } else {
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
      }
    }
    return t0 <= t1;
  }

  function hasLineOfSight(world, gateOpen, x1, y1, x2, y2) {
    for (const c of world.colliders) {
      if (!c.blocksSight) continue;
      if (c.closedOnly && gateOpen) continue;
      if (c.kind === 'rect') {
        if (segmentIntersectsRect(x1, y1, x2, y2, c.x + 3, c.y + 3, c.w - 6, c.h - 6)) {
          return false;
        }
      }
    }
    return true;
  }

  function resolveEntityCollisions(world, gateOpen, ent, radius) {
    ent.x = Math.max(76, Math.min(world.width - 76, ent.x));
    ent.y = Math.max(185, Math.min(world.height - 80, ent.y));

    for (let pass = 0; pass < 2; pass++) {
      for (const c of world.colliders) {
        if (c.closedOnly && gateOpen) continue;
        if (c.kind === 'circle') {
          const dx = ent.x - c.x;
          const dy = ent.y - c.y;
          const d = Math.hypot(dx, dy);
          const minD = c.r + radius;
          if (d < minD) {
            const nx = d > 0.001 ? dx / d : 0;
            const ny = d > 0.001 ? dy / d : 1;
            ent.x = c.x + nx * minD;
            ent.y = c.y + ny * minD;
          }
        } else if (c.kind === 'rect') {
          const cx = Math.max(c.x, Math.min(c.x + c.w, ent.x));
          const cy = Math.max(c.y, Math.min(c.y + c.h, ent.y));
          const dx = ent.x - cx;
          const dy = ent.y - cy;
          const d2 = dx * dx + dy * dy;
          if (d2 < radius * radius) {
            if (d2 > 0.0001) {
              const d = Math.sqrt(d2);
              ent.x = cx + (dx / d) * radius;
              ent.y = cy + (dy / d) * radius;
            } else {
              const dl = Math.abs(ent.x - c.x);
              const dr = Math.abs(c.x + c.w - ent.x);
              const dt = Math.abs(ent.y - c.y);
              const db = Math.abs(c.y + c.h - ent.y);
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) ent.x = c.x - radius;
              else if (m === dr) ent.x = c.x + c.w + radius;
              else if (m === dt) ent.y = c.y - radius;
              else ent.y = c.y + c.h + radius;
            }
          }
        }
      }
    }
  }

  function isPointBlocked(world, gateOpen, x, y, radius) {
    if (x < 76 || x > world.width - 76 || y < 185 || y > world.height - 80) return true;
    for (const c of world.colliders) {
      if (c.closedOnly && gateOpen) continue;
      if (c.kind === 'circle') {
        if (Math.hypot(x - c.x, y - c.y) < c.r + radius) return true;
      } else {
        const cx = Math.max(c.x, Math.min(c.x + c.w, x));
        const cy = Math.max(c.y, Math.min(c.y + c.h, y));
        if (Math.hypot(x - cx, y - cy) < radius) return true;
      }
    }
    return false;
  }

  // 检测两点连线是否全程无碰撞障碍（用于防穿墙补轨迹与拐角跟随）
  function isSegmentWalkable(world, gateOpen, x1, y1, x2, y2, radius) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 1e-3) return !isPointBlocked(world, gateOpen, x2, y2, radius);
    const steps = Math.max(1, Math.ceil(dist / 4));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      if (isPointBlocked(world, gateOpen, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, radius)) {
        return false;
      }
    }
    return true;
  }

  // 轻量网格 A* 绕障寻路（仅在切换领队直线受阻或门外兔子绕障入屋时按需调用，防止直线跨障碍穿墙）
  function findWalkableWaypoints(world, gateOpen, fromX, fromY, toX, toY, radius) {
    if (isSegmentWalkable(world, gateOpen, fromX, fromY, toX, toY, radius)) {
      return [{ x: fromX, y: fromY }, { x: toX, y: toY }];
    }

    const cell = 18;
    const cols = Math.ceil(world.width / cell);
    const rows = Math.ceil(world.height / cell);
    const clearance = Math.max(11, radius - 1);

    const toCol = (x) => Math.max(1, Math.min(cols - 2, Math.round(x / cell)));
    const toRow = (y) => Math.max(1, Math.min(rows - 2, Math.round(y / cell)));

    let sc = toCol(fromX);
    let sr = toRow(fromY);
    let gc = toCol(toX);
    let gr = toRow(toY);

    const cellWalkable = (c, r) => {
      if ((c === sc && r === sr) || (c === gc && r === gr)) return true;
      return !isPointBlocked(world, gateOpen, c * cell, r * cell, clearance);
    };

    // 若起终点紧贴墙边导致格心落入半径内，就近微调到相邻可行格
    if (isPointBlocked(world, gateOpen, sc * cell, sr * cell, clearance)) {
      outerS: for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nc = sc + dc;
          const nr = sr + dr;
          if (nc > 0 && nc < cols - 1 && nr > 0 && nr < rows - 1 &&
              !isPointBlocked(world, gateOpen, nc * cell, nr * cell, clearance)) {
            sc = nc; sr = nr; break outerS;
          }
        }
      }
    }
    if (isPointBlocked(world, gateOpen, gc * cell, gr * cell, clearance)) {
      outerG: for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nc = gc + dc;
          const nr = gr + dr;
          if (nc > 0 && nc < cols - 1 && nr > 0 && nr < rows - 1 &&
              !isPointBlocked(world, gateOpen, nc * cell, nr * cell, clearance)) {
            gc = nc; gr = nr; break outerG;
          }
        }
      }
    }

    const total = cols * rows;
    const gScore = new Float32Array(total);
    gScore.fill(1e9);
    const parent = new Int32Array(total);
    parent.fill(-1);
    const closed = new Uint8Array(total);

    const startIdx = sr * cols + sc;
    const goalIdx = gr * cols + gc;
    gScore[startIdx] = 0;

    // 小顶堆 open list
    const heapIdx = [startIdx];
    const heapF = [Math.hypot(gc - sc, gr - sr)];
    const pushHeap = (idx, f) => {
      let i = heapIdx.length;
      heapIdx.push(idx);
      heapF.push(f);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapF[p] <= heapF[i]) break;
        const ti = heapIdx[p]; heapIdx[p] = heapIdx[i]; heapIdx[i] = ti;
        const tf = heapF[p]; heapF[p] = heapF[i]; heapF[i] = tf;
        i = p;
      }
    };
    const popHeap = () => {
      const top = heapIdx[0];
      const lastI = heapIdx.pop();
      const lastF = heapF.pop();
      if (heapIdx.length > 0) {
        heapIdx[0] = lastI;
        heapF[0] = lastF;
        let i = 0;
        const n = heapIdx.length;
        while (true) {
          let smallest = i;
          const l = i * 2 + 1;
          const r = l + 1;
          if (l < n && heapF[l] < heapF[smallest]) smallest = l;
          if (r < n && heapF[r] < heapF[smallest]) smallest = r;
          if (smallest === i) break;
          const ti = heapIdx[smallest]; heapIdx[smallest] = heapIdx[i]; heapIdx[i] = ti;
          const tf = heapF[smallest]; heapF[smallest] = heapF[i]; heapF[i] = tf;
          i = smallest;
        }
      }
      return top;
    };

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]
    ];

    let found = false;
    let visited = 0;
    while (heapIdx.length > 0 && visited < 6500) {
      const cur = popHeap();
      if (closed[cur]) continue;
      closed[cur] = 1;
      visited++;
      if (cur === goalIdx) {
        found = true;
        break;
      }
      const cc = cur % cols;
      const cr = (cur / cols) | 0;
      const baseG = gScore[cur];

      for (let d = 0; d < 8; d++) {
        const dc = dirs[d][0];
        const dr = dirs[d][1];
        const nc = cc + dc;
        const nr = cr + dr;
        if (nc <= 0 || nc >= cols - 1 || nr <= 0 || nr >= rows - 1) continue;
        const nIdx = nr * cols + nc;
        if (closed[nIdx] || !cellWalkable(nc, nr)) continue;
        // 斜向移动禁止切障碍拐角
        if (dc !== 0 && dr !== 0 && (!cellWalkable(cc + dc, cr) || !cellWalkable(cc, cr + dr))) continue;

        const ng = baseG + dirs[d][2];
        if (ng < gScore[nIdx]) {
          gScore[nIdx] = ng;
          parent[nIdx] = cur;
          pushHeap(nIdx, ng + Math.hypot(gc - nc, gr - nr));
        }
      }
    }

    if (!found) return null;

    const raw = [{ x: toX, y: toY }];
    let cur = goalIdx;
    while (cur !== -1 && cur !== startIdx) {
      const cc = cur % cols;
      const cr = (cur / cols) | 0;
      raw.push({ x: cc * cell, y: cr * cell });
      cur = parent[cur];
    }
    raw.push({ x: fromX, y: fromY });
    raw.reverse();

    // 视线拉直平滑（仅保留必要的绕障拐点）
    const smooth = [raw[0]];
    let anchor = 0;
    while (anchor < raw.length - 1) {
      let furthest = anchor + 1;
      for (let j = raw.length - 1; j > anchor + 1; j--) {
        if (isSegmentWalkable(world, gateOpen, raw[anchor].x, raw[anchor].y, raw[j].x, raw[j].y, clearance)) {
          furthest = j;
          break;
        }
      }
      smooth.push(raw[furthest]);
      anchor = furthest;
    }
    return smooth;
  }

  function isInSafeHouse(world, x, y) {
    const sh = world.safeHouse;
    return x >= sh.x + 16 && x <= sh.x + sh.w - 16 && y >= sh.y + 12 && y <= sh.y + sh.h - 14;
  }

  // 同一存档 spring-rescue 下追加 bestTimeSec 和 completions，完整兼容旧档
  function recordSpringRescueCompletion(gemsCount, elapsedSec) {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      const p = (parsed && typeof parsed === 'object') ? parsed : { badges: {} };
      p.badges = (p.badges && typeof p.badges === 'object') ? p.badges : {};

      const prev = (p.badges['spring-rescue'] && typeof p.badges['spring-rescue'] === 'object')
        ? p.badges['spring-rescue']
        : {};
      const prevGems = Number.isFinite(prev.gems) ? prev.gems : 0;
      const hadLegacyClear = Boolean(prev.unlockedAt || prev.name || Number.isFinite(prev.gems));
      const prevCompletions = (Number.isFinite(prev.completions) && prev.completions >= 0)
        ? prev.completions
        : (hadLegacyClear ? 1 : 0);
      const curTimeSec = Math.max(1, Math.round(elapsedSec));
      const prevBest = (Number.isFinite(prev.bestTimeSec) && prev.bestTimeSec > 0)
        ? prev.bestTimeSec
        : Infinity;

      p.badges['spring-rescue'] = Object.assign({}, prev, {
        name: '兔子回家徽章',
        levelTitle: '春季花园 · 兔子回家',
        gems: Math.max(prevGems, gemsCount),
        bestTimeSec: Math.min(prevBest, curTimeSec),
        completions: prevCompletions + 1,
        unlockedAt: Date.now()
      });
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    } catch (_) {}
  }

  function compareByY(a, b) {
    return a.y - b.y;
  }

  // ============================================================================
  // 主游戏控制器初始化
  // ============================================================================
  function startGame() {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const world = createWorld();

    // 一次性缓存全部 DOM 节点，杜绝每帧 getElementById / querySelectorAll
    const dom = {
      bannerToast: document.getElementById('bannerToast'),
      bannerAvatar: document.getElementById('bannerAvatar'),
      bannerText: document.getElementById('bannerText'),
      joyZone: document.getElementById('joyZone'),
      joyKnob: document.getElementById('joyKnob'),
      statRabbit: document.getElementById('statRabbit'),
      statRabbitNote: document.getElementById('statRabbitNote'),
      rabbitPill: document.getElementById('rabbitPill'),
      statKey: document.getElementById('statKey'),
      keyPill: document.getElementById('keyPill'),
      statGem: document.getElementById('statGem'),
      skillBtn: document.getElementById('skillBtn'),
      skIco: document.getElementById('skIco'),
      skName: document.getElementById('skName'),
      skCdText: document.getElementById('skCdText'),
      replayTopBtn: document.getElementById('replayTopBtn'),
      winModal: document.getElementById('winModal'),
      winTime: document.getElementById('winTime'),
      winRabbits: document.getElementById('winRabbits'),
      winGems: document.getElementById('winGems'),
      winReplayBtn: document.getElementById('winReplayBtn'),
      winWatchBtn: document.getElementById('winWatchBtn'),
      leaderBtns: []
    };
    document.querySelectorAll('.leader-btn').forEach((btn) => {
      dom.leaderBtns.push({
        role: btn.dataset.role,
        btn,
        badge: btn.querySelector('.cd-badge')
      });
    });

    // HUD 脏检查缓存：仅在状态真正变化时才更新对应 DOM 与 SVG
    const hudCache = {
      rescuedCount: -1,
      followingCount: -1,
      keyStatus: -1,
      gemsCount: -1,
      gemsTotal: -1,
      leader: '',
      skillCooling: null,
      skillCdSec: -1,
      roleActive: { yigao: null, yiyi: null, secretary: null },
      roleCdSec: { yigao: -1, yiyi: -1, secretary: -1 }
    };

    function invalidateHUDCache() {
      hudCache.rescuedCount = -1;
      hudCache.followingCount = -1;
      hudCache.keyStatus = -1;
      hudCache.gemsCount = -1;
      hudCache.gemsTotal = -1;
      hudCache.leader = '';
      hudCache.skillCooling = null;
      hudCache.skillCdSec = -1;
      hudCache.roleActive.yigao = null;
      hudCache.roleActive.yiyi = null;
      hudCache.roleActive.secretary = null;
      hudCache.roleCdSec.yigao = -1;
      hudCache.roleCdSec.yiyi = -1;
      hudCache.roleCdSec.secretary = -1;
    }

    // 预构建静态深度排序描述项（零每帧闭包分配）
    const staticDrawItems = [];
    for (const h of world.hedges) {
      staticDrawItems.push({ y: h.y + h.h, kind: DRAW_HEDGE, ref: h });
    }
    staticDrawItems.push({ y: world.fountain.y + 18, kind: DRAW_FOUNTAIN, ref: world.fountain });
    staticDrawItems.push({ y: world.bench.y + 8, kind: DRAW_BENCH, ref: world.bench });
    staticDrawItems.push({ y: world.roseGarden.y + world.roseGarden.h, kind: DRAW_ROSE_GATE, ref: world.roseGarden });
    for (const p of world.lanterns) {
      staticDrawItems.push({ y: p.y + 4, kind: DRAW_LANTERN, ref: p });
    }
    for (const t of world.trees) {
      staticDrawItems.push({ y: t.y + 6, kind: DRAW_TREE, ref: t });
    }
    for (const sp of world.signposts) {
      staticDrawItems.push({ y: sp.y + 4, kind: DRAW_SIGNPOST, ref: sp });
    }
    staticDrawItems.push({ y: world.safeHouse.y + 24, kind: DRAW_SAFE_ARCH, ref: world.safeHouse });
    staticDrawItems.push({ y: world.safeHouse.y + world.safeHouse.h + 10, kind: DRAW_SAFE_ROOF, ref: world.safeHouse });

    const drawList = [];
    let keyDrawItem = null;
    let gemDrawItems = [];
    let bunnyDrawItems = [];
    let monsterDrawItems = [];
    let girlDrawItems = [];
    const girlDrawOpts = { time: 0, isLeader: false, invisible: false, speedBoost: false, invuln: false };
    const camViewObj = { x: 0, y: 0 };

    let toastTimer = null;

    function showBanner(text, roleOrStyle) {
      const el = dom.bannerToast;
      const img = dom.bannerAvatar;
      const txt = dom.bannerText;
      if (!el || !txt) return;
      el.className = 'banner-toast show';
      if (roleOrStyle === 'protect-yiyi') {
        el.classList.add('protect-yiyi');
        if (img) { img.src = ROLE_INFO.yiyi.avatar; img.style.display = ''; }
      } else if (roleOrStyle === 'protect-secretary') {
        el.classList.add('protect-secretary');
        if (img) { img.src = ROLE_INFO.secretary.avatar; img.style.display = ''; }
      } else if (ROLE_INFO[roleOrStyle]) {
        if (img) { img.src = ROLE_INFO[roleOrStyle].avatar; img.style.display = ''; }
      } else {
        if (roleOrStyle === 'warn') el.classList.add('warn');
        if (img) img.style.display = 'none';
      }
      txt.textContent = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
    }

    let state = null;

    function createInitialMonsters() {
      return [
        {
          id: 1,
          name: '北门毛球怪',
          waypoints: [[755, 745], [1035, 745], [985, 895], [785, 895]],
          wpIdx: 0,
          x: 785,
          y: 745,
          homeX: 785,
          homeY: 745,
          r: 20,
          facing: 0,
          patrolSpeed: 84,
          chaseSpeed: 148,
          sightRange: 235,
          fovHalf: 0.92,
          state: 'patrol',
          alertTimer: 0,
          chaseElapsed: 0,
          loseSightTimer: 0,
          lostTimer: 0,
          pauseTimer: 0,
          speedNow: 0
        },
        {
          id: 2,
          name: '西庭毛球怪',
          waypoints: [[725, 1020], [725, 1215], [440, 1160], [440, 975]],
          wpIdx: 0,
          x: 725,
          y: 1060,
          homeX: 725,
          homeY: 1060,
          r: 20,
          facing: Math.PI / 2,
          patrolSpeed: 82,
          chaseSpeed: 146,
          sightRange: 228,
          fovHalf: 0.9,
          state: 'patrol',
          alertTimer: 0,
          chaseElapsed: 0,
          loseSightTimer: 0,
          lostTimer: 0,
          pauseTimer: 0,
          speedNow: 0
        }
      ];
    }

    function buildSeededTrail(startX, startY, dirX, dirY) {
      const pts = [];
      for (let i = 0; i < 65; i++) {
        pts.push({ x: startX - dirX * i * 4, y: startY - dirY * i * 4 });
      }
      return pts;
    }

    function resetGame() {
      const startX = 900;
      const startY = 1885;
      const girls = [
        { id: 'yigao', x: startX, y: startY, r: 16, facing: Math.PI / 2, speed: 0, phase: 0 },
        { id: 'yiyi', x: startX - 55, y: startY + 44, r: 16, facing: Math.PI / 2, speed: 0, phase: 2.1 },
        { id: 'secretary', x: startX + 55, y: startY + 44, r: 16, facing: Math.PI / 2, speed: 0, phase: 4.2 }
      ];
      const girlsById = {};
      girls.forEach((g) => {
        girlsById[g.id] = g;
        g.walkPhase = g.walkMix = g.stepDelay = 0;
      });

      state = {
        elapsed: 0,
        leader: 'yigao',
        order: ['yigao', 'yiyi', 'secretary'],
        girls,
        girlsById,
        trail: buildSeededTrail(startX, startY, 0, -1),
        atStart: true,
        cooldowns: { yigao: 0, yiyi: 0, secretary: 0 },
        scanTimer: 0,
        speedTimer: 0,
        invisTimer: 0,
        invulnTimer: 0,
        autoStaggerTimer: 0,
        warnHintCooldown: 0,
        gateHintCooldown: 0,
        key: { x: 392, y: 855, r: 22, collected: false },
        gateOpen: false,
        bunnies: [
          { id: 1, name: '樱花兔', x: 1018, y: 1315, r: 14, facing: Math.PI, moving: false, state: 'waiting', pickupLock: 0, playAngle: 0, homePull: 0, doorWaypoints: null },
          { id: 2, name: '玫瑰兔', x: 900, y: 332, r: 14, facing: Math.PI / 2, moving: false, state: 'waiting', pickupLock: 0, playAngle: Math.PI, homePull: 0, doorWaypoints: null }
        ],
        rescuedIds: {},
        rescuedCount: 0,
        gems: [
          { id: 1, x: 900, y: 805, color: '#58d5f7', collected: false },
          { id: 2, x: 770, y: 1110, color: '#f78fb3', collected: false },
          { id: 3, x: 1030, y: 1110, color: '#6ee2a8', collected: false },
          { id: 4, x: 465, y: 1070, color: '#ffd166', collected: false },
          { id: 5, x: 900, y: 265, color: '#c299ff', collected: false }
        ],
        gemsCount: 0,
        monsters: createInitialMonsters(),
        camera: { x: startX, y: startY - 90 },
        won: false,
        winModalDismissed: false,
        lastHelper: ''
      };

      // 为本局动态实体预绑定渲染描述对象（避免每帧分配对象与闭包）
      keyDrawItem = { y: state.key.y, kind: DRAW_KEY, ref: state.key };
      gemDrawItems = state.gems.map((gem) => ({ y: gem.y, kind: DRAW_GEM, ref: gem }));
      bunnyDrawItems = state.bunnies.map((b) => ({ y: b.y, kind: DRAW_BUNNY, ref: b }));
      monsterDrawItems = state.monsters.map((m) => ({ y: m.y, kind: DRAW_MONSTER, ref: m }));
      girlDrawItems = state.girls.map((g) => ({ y: g.y, kind: DRAW_GIRL, ref: g }));

      if (dom.winModal) dom.winModal.classList.remove('show');
      invalidateHUDCache();
      updateHUD();
      showBanner('沿花瓣小径去中央喷泉找第一只小兔子吧！', 'yigao');
    }

    // 辅助：将一段确认无障碍的折线按 5px 步长压入轨迹头部
    function prependWalkablePolylineToTrail(waypoints) {
      for (let w = 0; w < waypoints.length - 1; w++) {
        const a = waypoints[w];
        const b = waypoints[w + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const steps = Math.max(1, Math.ceil(dist / 5));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          state.trail.unshift({ x: a.x + dx * t, y: a.y + dy * t });
        }
      }
      if (state.trail.length > 700) state.trail.length = 700;
    }

    // 切换领队：禁止直线跨障碍补轨迹，沿既有无障轨迹或绕障路径衔接，防穿墙
    function switchLeader(role) {
      if (!ROLE_INFO[role] || state.leader === role) return;
      const prevLeader = state.girlsById[state.leader];
      const nextLeader = state.girlsById[role];
      const checkR = Math.max(12, nextLeader.r - 1);

      if (isSegmentWalkable(world, state.gateOpen, prevLeader.x, prevLeader.y, nextLeader.x, nextLeader.y, checkR)) {
        // 1. 直线无任何障碍时，直接安全细分衔接
        prependWalkablePolylineToTrail([
          { x: prevLeader.x, y: prevLeader.y },
          { x: nextLeader.x, y: nextLeader.y }
        ]);
      } else {
        // 2. 直线受阻：优先沿原领队刚走过的无障碍历史轨迹回溯到新领队所在拐角
        let trailIdx = -1;
        let bestD = Infinity;
        const scanMax = Math.min(state.trail.length, 220);
        let chainClean = true;
        for (let i = 0; i < scanMax; i++) {
          if (i > 0 && !isSegmentWalkable(world, state.gateOpen, state.trail[i - 1].x, state.trail[i - 1].y, state.trail[i].x, state.trail[i].y, checkR)) {
            chainClean = false;
            break;
          }
          const pt = state.trail[i];
          const d = Math.hypot(nextLeader.x - pt.x, nextLeader.y - pt.y);
          if (d < bestD && isSegmentWalkable(world, state.gateOpen, pt.x, pt.y, nextLeader.x, nextLeader.y, checkR)) {
            bestD = d;
            trailIdx = i;
            if (d <= 24) break;
          }
        }

        if (chainClean && trailIdx >= 0) {
          const poly = [{ x: prevLeader.x, y: prevLeader.y }];
          for (let i = 0; i <= trailIdx; i++) {
            poly.push({ x: state.trail[i].x, y: state.trail[i].y });
          }
          poly.push({ x: nextLeader.x, y: nextLeader.y });
          prependWalkablePolylineToTrail(poly);
        } else {
          // 3. 历史轨迹未覆盖时，用网格 A* 计算绕过树篱/围墙的无障碍折线
          const astarWaypoints = findWalkableWaypoints(
            world, state.gateOpen, prevLeader.x, prevLeader.y, nextLeader.x, nextLeader.y, checkR
          );
          if (astarWaypoints && astarWaypoints.length >= 2) {
            prependWalkablePolylineToTrail(astarWaypoints);
          } else {
            // 极端隔离兜底：绝不跨墙拉直线，直接从新领队脚下重建安全起点轨迹
            const fx = Math.cos(nextLeader.facing) || 0;
            const fy = Math.sin(nextLeader.facing) || -1;
            const cleanPts = [];
            for (let i = 0; i < 65; i++) {
              const pt = { x: nextLeader.x - fx * i * 3, y: nextLeader.y - fy * i * 3 };
              resolveEntityCollisions(world, state.gateOpen, pt, nextLeader.r);
              cleanPts.push(pt);
            }
            state.trail = cleanPts;
          }
        }
      }

      state.atStart = false;
      state.leader = role;
      state.order = [role].concat(['yigao', 'yiyi', 'secretary'].filter((r) => r !== role));
      updateHUD();
      showBanner('切换领队：' + ROLE_INFO[role].name, role);
    }

    // 施放角色技能（手动与自动保护共用 12 秒独立冷却）
    function castSkill(role, isAuto) {
      if (state.cooldowns[role] > 0) {
        if (!isAuto) showBanner(ROLE_INFO[role].skillName + '冷却中（剩余 ' + Math.ceil(state.cooldowns[role]) + ' 秒）', role);
        return false;
      }
      state.cooldowns[role] = COOLDOWN_SEC;
      playSound('skill');

      if (role === 'yigao') {
        state.scanTimer = 5.0;
        state.lastHelper = isAuto ? 'yigao-auto' : 'yigao-manual';
        showBanner('✦ 依高举起放大镜：已标出钥匙、兔子与附近毛球怪！', 'yigao');
      } else if (role === 'yiyi') {
        state.speedTimer = 3.0;
        state.autoStaggerTimer = 0.95;
        state.lastHelper = isAuto ? 'yiyi-auto' : 'yiyi-manual';
        showBanner(
          isAuto ? '✦ 希林娜依依自动保护：全队加速 3 秒！' : '✦ 希林娜依依举起向日葵：全队加速 3 秒！',
          isAuto ? 'protect-yiyi' : 'yiyi'
        );
      } else if (role === 'secretary') {
        state.invisTimer = 3.0;
        state.autoStaggerTimer = 0.95;
        state.lastHelper = isAuto ? 'secretary-auto' : 'secretary-manual';
        for (const m of state.monsters) {
          if (m.state === 'chase' || m.state === 'alert') {
            m.state = 'patrol';
            m.lostTimer = 1.6;
            m.loseSightTimer = 0;
          }
        }
        showBanner(
          isAuto ? '✦ 秘书自动保护：全队隐身 3 秒，毛球怪找不到大家啦！' : '✦ 秘书翻开手账：全队隐身 3 秒！',
          isAuto ? 'protect-secretary' : 'secretary'
        );
      }
      updateHUD();
      return true;
    }

    // 沿领队历史轨迹采样弧长位置（附加索引以便在拐角阻挡时沿轨迹中间点绕行）
    function sampleTrailAtDistance(targetDist) {
      const tr = state.trail;
      if (tr.length === 0) return { x: 900, y: 1885, facing: -Math.PI / 2, idx: 0 };
      if (targetDist <= 0) {
        const f = tr.length > 1 ? Math.atan2(tr[0].y - tr[1].y, tr[0].x - tr[1].x) : -Math.PI / 2;
        return { x: tr[0].x, y: tr[0].y, facing: f, idx: 0 };
      }
      // Include the live segment between samples so companions do not pause
      // on alternate frames when the leader moves less than 4px per update.
      const lead = state.girlsById[state.leader];
      let acc = Math.hypot(lead.x - tr[0].x, lead.y - tr[0].y);
      if (targetDist < acc) {
        const t = targetDist / acc;
        return { x: lead.x + (tr[0].x - lead.x) * t, y: lead.y + (tr[0].y - lead.y) * t,
          facing: lead.facing, idx: 0 };
      }
      for (let i = 0; i < tr.length - 1; i++) {
        const a = tr[i];
        const b = tr[i + 1];
        const seg = Math.hypot(a.x - b.x, a.y - b.y);
        if (acc + seg >= targetDist) {
          const t = seg > 0.001 ? (targetDist - acc) / seg : 0;
          return {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            facing: Math.atan2(a.y - b.y, a.x - b.x),
            idx: i
          };
        }
        acc += seg;
      }
      const last = tr[tr.length - 1];
      return { x: last.x, y: last.y, facing: -Math.PI / 2, idx: tr.length - 1 };
    }

    // 若跟随者与目标采样点之间恰好隔着拐角障碍，则在轨迹上选取最近的可直达过渡点，杜绝卡墙或切角
    function steerAlongTrail(ent, target, maxStep) {
      let aimX = target.x;
      let aimY = target.y;
      const distDirect = Math.hypot(aimX - ent.x, aimY - ent.y);
      if (distDirect > 12 && !isSegmentWalkable(world, state.gateOpen, ent.x, ent.y, aimX, aimY, Math.max(10, ent.r - 3))) {
        const tr = state.trail;
        const startI = Math.min(tr.length - 1, (target.idx || 0) + 48);
        const endI = Math.max(0, target.idx || 0);
        for (let i = endI; i <= startI; i++) {
          const pt = tr[i];
          if (Math.hypot(pt.x - ent.x, pt.y - ent.y) > 4 &&
              isSegmentWalkable(world, state.gateOpen, ent.x, ent.y, pt.x, pt.y, Math.max(10, ent.r - 3))) {
            aimX = pt.x;
            aimY = pt.y;
            break;
          }
        }
      }
      const dx = aimX - ent.x;
      const dy = aimY - ent.y;
      const d = Math.hypot(dx, dy);
      if (d <= (ent.walkPhase !== undefined ? .15 : 2.5)) return 0;
      const prevX = ent.x;
      const prevY = ent.y;
      const step = Math.min(d, maxStep);
      ent.x += (dx / d) * step;
      ent.y += (dy / d) * step;
      resolveEntityCollisions(world, state.gateOpen, ent, ent.r);
      ent.facing = Math.atan2(dy, dx);
      return Math.hypot(ent.x - prevX, ent.y - prevY);
    }

    // 寻找最近的安全路边草丛点
    function findNearestRoadsideSpot(bx, by, mx, my) {
      const awayAngle = Math.atan2(by - my, bx - mx);
      const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.65, -1.65, Math.PI];
      for (const dist of [78, 102, 58, 126]) {
        for (const da of offsets) {
          const ang = awayAngle + da;
          const tx = bx + Math.cos(ang) * dist;
          const ty = by + Math.sin(ang) * dist;
          if (!state.gateOpen && ty < world.roseGarden.y + world.roseGarden.h + 14 &&
              tx > world.roseGarden.x - 10 && tx < world.roseGarden.x + world.roseGarden.w + 10) {
            continue;
          }
          if (!isPointBlocked(world, state.gateOpen, tx, ty, 18)) {
            return { x: tx, y: ty };
          }
        }
      }
      return { x: world.fountainSafeSpot.x + 38, y: world.fountainSafeSpot.y };
    }

    // 碰到姑娘：全队连同跟随的兔子退回中央喷泉旁安全点，短暂无敌，怪物归位
    function recoverTeamAtFountain() {
      playSound('hit');
      const sp = world.fountainSafeSpot;
      const leader = state.girlsById[state.leader];
      leader.x = sp.x;
      leader.y = sp.y;
      leader.facing = -Math.PI / 2;
      leader.speed = 0;
      for (const g of state.girls) g.walkPhase = g.walkMix = g.stepDelay = 0;

      state.atStart = false;
      state.trail = buildSeededTrail(sp.x, sp.y, 0, -1);
      const c1 = state.girlsById[state.order[1]];
      const c2 = state.girlsById[state.order[2]];
      c1.x = sp.x - 26;
      c1.y = sp.y + 38;
      c1.speed = 0;
      c2.x = sp.x + 26;
      c2.y = sp.y + 56;
      c2.speed = 0;

      let bIdx = 0;
      for (const b of state.bunnies) {
        if (b.state === 'following') {
          bIdx += 1;
          b.x = sp.x + (bIdx === 1 ? -14 : 14);
          b.y = sp.y + 78 + bIdx * 28;
          b.moving = false;
          b.homePull = 0;
          b.doorWaypoints = null;
        }
      }

      for (const m of state.monsters) {
        m.x = m.homeX;
        m.y = m.homeY;
        m.wpIdx = 0;
        m.state = 'patrol';
        m.alertTimer = 0;
        m.chaseElapsed = 0;
        m.loseSightTimer = 0;
        m.lostTimer = 0;
        m.pauseTimer = 0.6;
      }

      state.invulnTimer = 3.2;
      showBanner('✦ 被毛球怪追上啦！全队退回中央喷泉安全点，进度与钥匙均已保留～', 'warn');
    }

    // 键盘与触屏摇杆输入
    const keysDown = {};
    const joyInput = { active: false, dx: 0, dy: 0, pointerId: null };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar'].includes(e.key)) {
        e.preventDefault();
      }
      keysDown[e.key.toLowerCase()] = true;
      if (e.key === '1') switchLeader('yigao');
      else if (e.key === '2') switchLeader('yiyi');
      else if (e.key === '3') switchLeader('secretary');
      else if (e.key === ' ' || e.code === 'Space') castSkill(state.leader, false);
    });

    window.addEventListener('keyup', (e) => {
      keysDown[e.key.toLowerCase()] = false;
    });

    const joyZone = dom.joyZone;
    const joyKnob = dom.joyKnob;
    function updateJoystickFromEvent(e) {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxR = rect.width * 0.34;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > maxR) {
        dx = (dx / d) * maxR;
        dy = (dy / d) * maxR;
      }
      joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      joyInput.dx = d < 5 ? 0 : dx / maxR;
      joyInput.dy = d < 5 ? 0 : dy / maxR;
    }
    function resetJoystick() {
      joyInput.active = false;
      joyInput.dx = 0;
      joyInput.dy = 0;
      joyInput.pointerId = null;
      if (joyKnob) joyKnob.style.transform = 'translate(0px,0px)';
    }
    if (joyZone) {
      joyZone.addEventListener('pointerdown', (e) => {
        joyInput.active = true;
        joyInput.pointerId = e.pointerId;
        joyZone.setPointerCapture(e.pointerId);
        updateJoystickFromEvent(e);
      });
      joyZone.addEventListener('pointermove', (e) => {
        if (!joyInput.active || e.pointerId !== joyInput.pointerId) return;
        updateJoystickFromEvent(e);
      });
      joyZone.addEventListener('pointerup', resetJoystick);
      joyZone.addEventListener('pointercancel', resetJoystick);
    }

    dom.leaderBtns.forEach((item) => {
      item.btn.addEventListener('click', () => switchLeader(item.role));
    });
    if (dom.skillBtn) dom.skillBtn.addEventListener('click', () => castSkill(state.leader, false));
    if (dom.replayTopBtn) dom.replayTopBtn.addEventListener('click', resetGame);
    if (dom.winReplayBtn) dom.winReplayBtn.addEventListener('click', resetGame);
    if (dom.winWatchBtn) {
      dom.winWatchBtn.addEventListener('click', () => {
        state.winModalDismissed = true;
        if (dom.winModal) dom.winModal.classList.remove('show');
        showBanner('两只小兔子正在安全屋小院里开心地玩耍呢！随时可点右上「重玩」再来一局～', 'yiyi');
      });
    }

    function getMoveVector() {
      let vx = 0;
      let vy = 0;
      if (keysDown['arrowleft'] || keysDown['a']) vx -= 1;
      if (keysDown['arrowright'] || keysDown['d']) vx += 1;
      if (keysDown['arrowup'] || keysDown['w']) vy -= 1;
      if (keysDown['arrowdown'] || keysDown['s']) vy += 1;
      if (vx !== 0 || vy !== 0) {
        const len = Math.hypot(vx, vy);
        return { x: vx / len, y: vy / len };
      }
      if (joyInput.active && (joyInput.dx !== 0 || joyInput.dy !== 0)) {
        const len = Math.hypot(joyInput.dx, joyInput.dy);
        const scale = Math.min(1, len);
        return { x: (joyInput.dx / len) * scale, y: (joyInput.dy / len) * scale };
      }
      return { x: 0, y: 0 };
    }

    // 按状态脏检查刷新 HUD 与 SVG（状态不变时 0 DOM 写入、0 SVG 重解析）
    function updateHUD() {
      let following = 0;
      for (let i = 0; i < state.bunnies.length; i++) {
        if (state.bunnies[i].state === 'following') following++;
      }

      if (hudCache.rescuedCount !== state.rescuedCount) {
        hudCache.rescuedCount = state.rescuedCount;
        if (dom.statRabbit) dom.statRabbit.textContent = state.rescuedCount + ' / 2';
      }
      if (hudCache.followingCount !== following) {
        hudCache.followingCount = following;
        if (dom.statRabbitNote) dom.statRabbitNote.textContent = following > 0 ? '（跟队 ' + following + '）' : '已回家';
        if (dom.rabbitPill) dom.rabbitPill.classList.toggle('highlight', following > 0);
      }

      const keyStatus = state.gateOpen ? 2 : (state.key.collected ? 1 : 0);
      if (hudCache.keyStatus !== keyStatus) {
        hudCache.keyStatus = keyStatus;
        if (dom.statKey) dom.statKey.textContent = keyStatus === 2 ? '已开门' : (keyStatus === 1 ? '已拿到' : '未拿到');
        if (dom.keyPill) dom.keyPill.classList.toggle('highlight', keyStatus === 1);
      }

      const gemsTotal = state.gems.length;
      if (hudCache.gemsCount !== state.gemsCount || hudCache.gemsTotal !== gemsTotal) {
        hudCache.gemsCount = state.gemsCount;
        hudCache.gemsTotal = gemsTotal;
        if (dom.statGem) dom.statGem.textContent = state.gemsCount + ' / ' + gemsTotal;
      }

      for (let i = 0; i < dom.leaderBtns.length; i++) {
        const item = dom.leaderBtns[i];
        const r = item.role;
        const isAct = state.leader === r;
        if (hudCache.roleActive[r] !== isAct) {
          hudCache.roleActive[r] = isAct;
          item.btn.classList.toggle('active', isAct);
        }
        const cd = state.cooldowns[r];
        const cdSec = cd > 0.05 ? Math.ceil(cd) : 0;
        if (hudCache.roleCdSec[r] !== cdSec) {
          hudCache.roleCdSec[r] = cdSec;
          if (item.badge) {
            if (cdSec > 0) {
              item.badge.classList.add('on');
              item.badge.textContent = cdSec + 's';
            } else {
              item.badge.classList.remove('on');
            }
          }
        }
      }

      if (hudCache.leader !== state.leader) {
        hudCache.leader = state.leader;
        const info = ROLE_INFO[state.leader];
        if (dom.skillBtn) dom.skillBtn.dataset.role = state.leader;
        if (dom.skIco) dom.skIco.innerHTML = info.skillSvg;
        if (dom.skName) dom.skName.textContent = info.skillName;
      }

      const curCd = state.cooldowns[state.leader];
      const curCdSec = curCd > 0.05 ? Math.ceil(curCd) : 0;
      const isCooling = curCdSec > 0;
      if (hudCache.skillCooling !== isCooling) {
        hudCache.skillCooling = isCooling;
        if (dom.skillBtn) dom.skillBtn.classList.toggle('cooling', isCooling);
      }
      if (hudCache.skillCdSec !== curCdSec) {
        hudCache.skillCdSec = curCdSec;
        if (dom.skCdText) dom.skCdText.textContent = curCdSec > 0 ? curCdSec + 's' : '';
      }
    }

    function showVictoryModal() {
      const sec = Math.max(1, Math.round(state.elapsed));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      if (dom.winTime) dom.winTime.textContent = (m > 0 ? m + '分' : '') + s + '秒';
      if (dom.winRabbits) dom.winRabbits.textContent = '2 / 2';
      if (dom.winGems) dom.winGems.textContent = state.gemsCount + ' / ' + state.gems.length;
      if (dom.winModal) dom.winModal.classList.add('show');
    }

    // ============================================================================
    // 每帧逻辑更新
    // ============================================================================
    function update(dt) {
      state.elapsed += dt;

      // 1. 冷却与状态计时递减
      for (const r of ['yigao', 'yiyi', 'secretary']) {
        if (state.cooldowns[r] > 0) state.cooldowns[r] = Math.max(0, state.cooldowns[r] - dt);
      }
      if (state.scanTimer > 0) state.scanTimer = Math.max(0, state.scanTimer - dt);
      if (state.speedTimer > 0) state.speedTimer = Math.max(0, state.speedTimer - dt);
      if (state.invisTimer > 0) state.invisTimer = Math.max(0, state.invisTimer - dt);
      if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
      if (state.autoStaggerTimer > 0) state.autoStaggerTimer = Math.max(0, state.autoStaggerTimer - dt);
      if (state.warnHintCooldown > 0) state.warnHintCooldown = Math.max(0, state.warnHintCooldown - dt);
      if (state.gateHintCooldown > 0) state.gateHintCooldown = Math.max(0, state.gateHintCooldown - dt);

      // 2. 领队移动、开门与步伐音效节流
      const leader = state.girlsById[state.leader];
      const mv = getMoveVector();
      const baseSpeed = 166;
      const moveSpeed = baseSpeed * (state.speedTimer > 0 ? 1.54 : 1.0);

      if (mv.x !== 0 || mv.y !== 0) {
        const prevX = leader.x;
        const prevY = leader.y;
        leader.x += mv.x * moveSpeed * dt;
        leader.y += mv.y * moveSpeed * dt;

        const rg = world.roseGarden;
        const gateY = rg.y + rg.h;
        if (!state.gateOpen && Math.abs(leader.x - rg.gateX) < rg.gateW / 2 + 16 && Math.abs(leader.y - gateY) < 36) {
          if (state.key.collected) {
            state.gateOpen = true;
            playSound('gate');
            showBanner('★ 金钥匙咔哒一声打开了玫瑰园栅栏门！', state.leader);
          } else if (state.gateHintCooldown <= 0) {
            state.gateHintCooldown = 2.6;
            showBanner('! 玫瑰园栅栏门锁着呢，先去西边长椅旁拿金钥匙吧！', 'secretary');
          }
        }

        resolveEntityCollisions(world, state.gateOpen, leader, leader.r);
        const actualDist = Math.hypot(leader.x - prevX, leader.y - prevY);
        leader.speed = actualDist / Math.max(dt, 0.001);
        leader.facing = Math.atan2(mv.y, mv.x);

        const head = state.trail[0];
        if (!head || Math.hypot(leader.x - head.x, leader.y - head.y) >= 4) {
          state.trail.unshift({ x: leader.x, y: leader.y });
          if (state.trail.length > 700) state.trail.length = 700;
        }
      } else {
        leader.speed = 0;
        const rg = world.roseGarden;
        if (!state.gateOpen && state.key.collected &&
            Math.hypot(leader.x - rg.gateX, leader.y - (rg.y + rg.h)) < 58) {
          state.gateOpen = true;
          playSound('gate');
          showBanner('★ 金钥匙打开了玫瑰园栅栏门！', state.leader);
        }
      }

      advanceGait(leader, leader.speed * dt, dt, true);

      // 3. 两名伙伴沿领队路径平滑绕障跟随
      const followerSpeedMax = moveSpeed * 1.32;
      if (leader.speed > 0) state.atStart = false;
      for (let slot = 1; slot <= 2; slot++) {
        const comp = state.girlsById[state.order[slot]];
        if (state.atStart) continue;
        const target = sampleTrailAtDistance(slot * 44);
        const spread = 42 * Math.sin(target.facing) * (slot === 1 ? 1 : -1);
        if (!isPointBlocked(world, state.gateOpen, target.x + spread, target.y, comp.r + 2) &&
            isSegmentWalkable(world, state.gateOpen, target.x, target.y, target.x + spread, target.y, comp.r)) {
          target.x += spread;
        }
        const moved = steerAlongTrail(comp, target, followerSpeedMax * dt);
        comp.speed = moved / Math.max(dt, 0.001);
        advanceGait(comp, moved, dt, false);
      }

      // 4. 拾取金钥匙与可选宝石
      if (!state.key.collected && Math.hypot(leader.x - state.key.x, leader.y - state.key.y) < leader.r + state.key.r + 6) {
        state.key.collected = true;
        playSound('key');
        showBanner('★ 拿到金钥匙啦！去北边玫瑰园打开栅栏门救小兔子吧～', state.leader);
      }

      for (const gem of state.gems) {
        if (!gem.collected && Math.hypot(leader.x - gem.x, leader.y - gem.y) < leader.r + 18) {
          gem.collected = true;
          state.gemsCount += 1;
          playSound('gem');
          showBanner('✦ 捡到闪亮春日宝石（' + state.gemsCount + ' / ' + state.gems.length + '）！', state.leader);
        }
      }

      // 5. 兔子状态更新：
      //    - 仅兔子自身进入安全屋才计入获救数
      //    - 当领队停在安全屋门内时，跟随中的兔子自动沿无障轨迹并穿过拱门走入安全屋，不卡在门外
      let followSlot = 0;
      const leaderInSafe = isInSafeHouse(world, leader.x, leader.y);
      const sh = world.safeHouse;
      const doorCenterX = sh.x + sh.w / 2; // 900
      const doorInY = sh.y + 44;           // 1869（安全屋拱门内侧）
      const doorOutY = sh.y - 14;          // 1811（安全屋拱门外侧正中引导点）

      for (const b of state.bunnies) {
        if (b.pickupLock > 0) b.pickupLock = Math.max(0, b.pickupLock - dt);

        if (b.state === 'waiting' || b.state === 'roadside') {
          b.moving = false;
          b.homePull = 0;
          b.doorWaypoints = null;
          if (b.pickupLock <= 0 && Math.hypot(leader.x - b.x, leader.y - b.y) < 52) {
            b.state = 'following';
            playSound('rabbit');
            showBanner('♥ ' + b.name + '跟上队伍啦！安全屋已亮起回家箭头～', state.leader);
          }
        }

        if (b.state === 'following') {
          followSlot += 1;
          const baseDist = 90 + followSlot * 42;
          const bunnyMaxSpeed = (baseSpeed * (state.speedTimer > 0 ? 1.56 : 1.0)) * 1.28;

          if (leaderInSafe) {
            // 领队已进安全屋（即使停在门内不动），持续收拢跟随间距引导兔子进门
            b.homePull = Math.min(baseDist + 60, (b.homePull || 0) + bunnyMaxSpeed * dt);
          } else {
            b.homePull = Math.max(0, (b.homePull || 0) - bunnyMaxSpeed * dt);
            b.doorWaypoints = null;
          }

          const effDist = Math.max(0, baseDist - (b.homePull || 0));
          let moved = 0;

          if (leaderInSafe && effDist <= 2) {
            // 已沿轨迹收拢至领队位置但兔子自身仍在门外（如领队紧贴门槛停住或跨点测试），引导穿拱门入屋
            if (Math.abs(b.x - doorCenterX) <= 56 && b.y >= doorOutY - 12 &&
                isSegmentWalkable(world, state.gateOpen, b.x, b.y, doorCenterX, doorInY, b.r)) {
              b.doorWaypoints = null;
              moved = steerAlongTrail(b, { x: doorCenterX, y: doorInY, idx: 0 }, bunnyMaxSpeed * dt);
            } else if (isSegmentWalkable(world, state.gateOpen, b.x, b.y, doorCenterX, doorOutY, b.r)) {
              b.doorWaypoints = null;
              moved = steerAlongTrail(b, { x: doorCenterX, y: doorOutY, idx: 0 }, bunnyMaxSpeed * dt);
            } else {
              if (!b.doorWaypoints || b.doorWaypoints.length === 0) {
                const wps = findWalkableWaypoints(world, state.gateOpen, b.x, b.y, doorCenterX, doorInY, b.r);
                b.doorWaypoints = wps && wps.length > 1 ? wps.slice(1) : [{ x: doorCenterX, y: doorOutY }, { x: doorCenterX, y: doorInY }];
              }
              const wp = b.doorWaypoints[0];
              moved = steerAlongTrail(b, { x: wp.x, y: wp.y, idx: 0 }, bunnyMaxSpeed * dt);
              if (Math.hypot(b.x - wp.x, b.y - wp.y) < 10 && b.doorWaypoints.length > 1) {
                b.doorWaypoints.shift();
              }
            }
          } else {
            b.doorWaypoints = null;
            const target = sampleTrailAtDistance(effDist);
            moved = steerAlongTrail(b, target, bunnyMaxSpeed * dt);
          }
          b.moving = moved > 18 * dt;

          // 严格仅在兔子自身坐标进入安全屋时才计入获救数
          if (isInSafeHouse(world, b.x, b.y)) {
            b.state = 'rescued';
            b.homePull = 0;
            b.doorWaypoints = null;
            if (!state.rescuedIds[b.id]) {
              state.rescuedIds[b.id] = true;
              state.rescuedCount = Object.keys(state.rescuedIds).length;
              playSound('home');
              if (state.rescuedCount >= 2 && !state.won) {
                state.won = true;
                playSound('win');
                recordSpringRescueCompletion(state.gemsCount, state.elapsed);
                showBanner('★ 两只小兔子都平安回家啦！快看它们在院子里玩耍～', 'secretary');
                showVictoryModal();
              } else {
                showBanner('⌂ ' + b.name + '平安进屋（已救 ' + state.rescuedCount + ' / 2）！继续去救另一只吧～', 'secretary');
              }
            }
          }
        } else if (b.state === 'rescued') {
          b.playAngle += dt * 1.8;
          const homeCx = sh.x + (b.id === 1 ? sh.w * 0.34 : sh.w * 0.66);
          const homeCy = sh.y + sh.h * 0.56;
          const tx = homeCx + Math.cos(b.playAngle) * 32;
          const ty = homeCy + Math.sin(b.playAngle * 2) * 16;
          b.facing = Math.atan2(ty - b.y, tx - b.x);
          b.x += (tx - b.x) * Math.min(1, dt * 5);
          b.y += (ty - b.y) * Math.min(1, dt * 5);
          b.moving = true;
        }
      }

      // 6. 毛球怪巡逻、感叹号发现、追赶与树篱遮挡脱战
      //    注意：领队进屋时，仍留在屋外的伙伴和跟队兔子依然可被发现和追逐！
      const teamStealth = state.invisTimer > 0 || state.invulnTimer > 0;
      const outsideTargets = [];
      for (let i = 0; i < state.girls.length; i++) {
        const g = state.girls[i];
        if (!isInSafeHouse(world, g.x, g.y)) outsideTargets.push(g);
      }
      for (let i = 0; i < state.bunnies.length; i++) {
        const b = state.bunnies[i];
        if (b.state === 'following' && !isInSafeHouse(world, b.x, b.y)) outsideTargets.push(b);
      }
      const allInsideSafeHouse = outsideTargets.length === 0;

      for (const m of state.monsters) {
        if (m.lostTimer > 0) m.lostTimer = Math.max(0, m.lostTimer - dt);
        if (m.pauseTimer > 0) {
          m.pauseTimer = Math.max(0, m.pauseTimer - dt);
          m.speedNow = 0;
          continue;
        }

        let seenTarget = null;
        let seenDist = Infinity;
        if (!teamStealth && !allInsideSafeHouse) {
          for (let i = 0; i < outsideTargets.length; i++) {
            const t = outsideTargets[i];
            const dx = t.x - m.x;
            const dy = t.y - m.y;
            const d = Math.hypot(dx, dy);
            const maxRange = m.state === 'chase' ? m.sightRange * 1.25 : m.sightRange;
            if (d > maxRange) continue;

            if (m.state === 'patrol' && d > 78) {
              let diff = Math.atan2(dy, dx) - m.facing;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              if (Math.abs(diff) > m.fovHalf) continue;
            }

            if (hasLineOfSight(world, state.gateOpen, m.x, m.y, t.x, t.y)) {
              if (d < seenDist) {
                seenDist = d;
                seenTarget = t;
              }
            }
          }
        }

        if (m.state === 'patrol') {
          if (seenTarget) {
            m.state = 'alert';
            m.alertTimer = 0.42;
            m.facing = Math.atan2(seenTarget.y - m.y, seenTarget.x - m.x);
            m.speedNow = 0;
            playSound('alert');
            continue;
          }
          const wp = m.waypoints[m.wpIdx];
          const dx = wp[0] - m.x;
          const dy = wp[1] - m.y;
          const d = Math.hypot(dx, dy);
          if (d < 10) {
            m.wpIdx = (m.wpIdx + 1) % m.waypoints.length;
            m.speedNow = 0;
          } else {
            const prevX = m.x;
            const prevY = m.y;
            m.facing = Math.atan2(dy, dx);
            m.x += (dx / d) * m.patrolSpeed * dt;
            m.y += (dy / d) * m.patrolSpeed * dt;
            resolveEntityCollisions(world, state.gateOpen, m, m.r);
            m.speedNow = Math.hypot(m.x - prevX, m.y - prevY) / Math.max(dt, 0.001);
          }
        } else if (m.state === 'alert') {
          m.speedNow = 0;
          if (teamStealth || allInsideSafeHouse) {
            m.state = 'patrol';
            m.lostTimer = 1.4;
            continue;
          }
          if (seenTarget) m.facing = Math.atan2(seenTarget.y - m.y, seenTarget.x - m.x);
          m.alertTimer -= dt;
          if (m.alertTimer <= 0) {
            m.state = 'chase';
            m.chaseElapsed = 0;
            m.loseSightTimer = 0;
          }
        } else if (m.state === 'chase') {
          m.chaseElapsed += dt;
          if (teamStealth || allInsideSafeHouse) {
            m.state = 'patrol';
            m.lostTimer = 1.6;
            m.loseSightTimer = 0;
            m.speedNow = 0;
            continue;
          }

          if (seenTarget) {
            m.loseSightTimer = 0;
            m.lastSeenX = seenTarget.x;
            m.lastSeenY = seenTarget.y;
          } else {
            m.loseSightTimer += dt;
            if (m.loseSightTimer >= 0.65) {
              m.state = 'patrol';
              m.lostTimer = 1.6;
              m.loseSightTimer = 0;
              m.speedNow = 0;
              showBanner('✦ 巧妙绕过树篱挡住视线，甩开毛球怪啦！', state.leader);
              continue;
            }
          }

          const tx = seenTarget ? seenTarget.x : (m.lastSeenX || m.homeX);
          const ty = seenTarget ? seenTarget.y : (m.lastSeenY || m.homeY);
          const safeBoundaryY = world.safeHouse.y - 26;
          const clampedTy = Math.min(safeBoundaryY, Math.max(world.roseGarden.y + world.roseGarden.h + 18, ty));
          const dx = tx - m.x;
          const dy = clampedTy - m.y;
          const d = Math.hypot(dx, dy);
          if (d > 2) {
            const prevX = m.x;
            const prevY = m.y;
            m.facing = Math.atan2(dy, dx);
            m.x += (dx / d) * m.chaseSpeed * dt;
            m.y += (dy / d) * m.chaseSpeed * dt;
            resolveEntityCollisions(world, state.gateOpen, m, m.r);
            m.speedNow = Math.hypot(m.x - prevX, m.y - prevY) / Math.max(dt, 0.001);
          }
        }
      }

      // 7. 伙伴跟队自动保护（只要仍有队员或跟队兔子在屋外，即持续提供预警与错峰加速/隐身保护）
      if (!teamStealth && !allInsideSafeHouse) {
        if (state.leader !== 'yigao' && state.warnHintCooldown <= 0) {
          const refEnt = !leaderInSafe ? leader : outsideTargets[0];
          for (const m of state.monsters) {
            const d = Math.hypot(m.x - refEnt.x, m.y - refEnt.y);
            if (d < 295) {
              const dirText =
                Math.abs(m.x - refEnt.x) > Math.abs(m.y - refEnt.y)
                  ? (m.x < refEnt.x ? '西边' : '东边')
                  : (m.y < refEnt.y ? '北边' : '南边');
              state.warnHintCooldown = 9.0;
              showBanner('! 依高提醒：小心，' + dirText + '有毛球怪在巡逻！', 'yigao');
              break;
            }
          }
        }

        let minThreatDist = Infinity;
        for (const m of state.monsters) {
          if (m.state !== 'chase' && m.state !== 'alert') continue;
          for (let i = 0; i < outsideTargets.length; i++) {
            const t = outsideTargets[i];
            const d = Math.hypot(m.x - t.x, m.y - t.y);
            if (d < minThreatDist) minThreatDist = d;
          }
        }

        if (
          state.leader !== 'secretary' &&
          state.cooldowns.secretary <= 0 &&
          minThreatDist < 68 &&
          (state.autoStaggerTimer <= 0 || minThreatDist < 45)
        ) {
          castSkill('secretary', true);
        } else if (
          state.leader !== 'yiyi' &&
          state.cooldowns.yiyi <= 0 &&
          state.speedTimer <= 0 &&
          state.invisTimer <= 0 &&
          state.autoStaggerTimer <= 0 &&
          minThreatDist < 158
        ) {
          castSkill('yiyi', true);
        }
      }

      // 8. 接触判定（领队进屋时，仍留在安全屋外侧的队员和跟队兔子依然会被毛球怪接触！）
      if (!teamStealth && !allInsideSafeHouse) {
        let girlHit = false;
        for (const m of state.monsters) {
          if (m.pauseTimer > 0) continue;
          for (const g of state.girls) {
            if (isInSafeHouse(world, g.x, g.y)) continue;
            if (Math.hypot(m.x - g.x, m.y - g.y) < m.r + g.r + 2) {
              girlHit = true;
              break;
            }
          }
          if (girlHit) break;
        }

        if (girlHit) {
          recoverTeamAtFountain();
        } else {
          for (const m of state.monsters) {
            if (m.pauseTimer > 0) continue;
            for (const b of state.bunnies) {
              if (b.state !== 'following' || isInSafeHouse(world, b.x, b.y)) continue;
              if (Math.hypot(m.x - b.x, m.y - b.y) < m.r + b.r + 3) {
                playSound('hit');
                const spot = findNearestRoadsideSpot(b.x, b.y, m.x, m.y);
                b.x = spot.x;
                b.y = spot.y;
                b.state = 'roadside';
                b.pickupLock = 0.85;
                b.homePull = 0;
                b.doorWaypoints = null;
                m.state = 'patrol';
                m.pauseTimer = 1.0;
                m.lostTimer = 1.2;
                showBanner('! ' + b.name + '吓了一跳躲到路边啦，靠近就能重新接上它！', 'warn');
                break;
              }
            }
          }
        }
      }

      // 9. 平滑跟随镜头
      const targetCamX = leader.x;
      const targetCamY = leader.y - 26;
      const lerp = 1 - Math.exp(-dt * 6.5);
      state.camera.x += (targetCamX - state.camera.x) * lerp;
      state.camera.y += (targetCamY - state.camera.y) * lerp;

      updateHUD();
    }

    // ============================================================================
    // 2.5D Y-Sorting 深度排序渲染（零每帧闭包分配）
    // ============================================================================
    function render() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || window.innerWidth;
      const cssH = canvas.clientHeight || window.innerHeight;
      const targetW = Math.round(cssW * dpr);
      const targetH = Math.round(cssH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const minWorldW = cssW < 600 ? 505 : 900;
      const minWorldH = cssW < 600 ? 880 : 650;
      const zoom = Math.max(cssW / world.width, cssH / world.height, Math.min(cssW / minWorldW, cssH / minWorldH));
      const viewW = cssW / zoom;
      const viewH = cssH / zoom;

      const camX = Math.max(viewW / 2, Math.min(world.width - viewW / 2, state.camera.x));
      const camY = Math.max(viewH / 2, Math.min(world.height - viewH / 2, state.camera.y));

      ctx.save();
      ctx.scale(dpr * zoom, dpr * zoom);
      ctx.translate(-camX + viewW / 2, -camY + viewH / 2);

      // 1. 绘制花园地面
      Art.drawGround(ctx, world);

      // 2. 复用预分配描述项按底部 y 坐标排序并分派绘制（0 闭包创建）
      drawList.length = 0;
      for (let i = 0; i < staticDrawItems.length; i++) {
        drawList.push(staticDrawItems[i]);
      }
      if (!state.key.collected) {
        keyDrawItem.y = state.key.y;
        drawList.push(keyDrawItem);
      }
      for (let i = 0; i < gemDrawItems.length; i++) {
        const item = gemDrawItems[i];
        if (!item.ref.collected) {
          item.y = item.ref.y;
          drawList.push(item);
        }
      }
      for (let i = 0; i < bunnyDrawItems.length; i++) {
        const item = bunnyDrawItems[i];
        item.y = item.ref.y;
        drawList.push(item);
      }
      for (let i = 0; i < monsterDrawItems.length; i++) {
        const item = monsterDrawItems[i];
        item.y = item.ref.y;
        drawList.push(item);
      }
      for (let i = 0; i < girlDrawItems.length; i++) {
        const item = girlDrawItems[i];
        item.y = item.ref.y;
        drawList.push(item);
      }

      drawList.sort(compareByY);

      const time = state.elapsed;
      let hasFollowBunny = false;
      for (let i = 0; i < state.bunnies.length; i++) {
        if (state.bunnies[i].state === 'following') {
          hasFollowBunny = true;
          break;
        }
      }
      const isInvis = state.invisTimer > 0;
      const isSpeed = state.speedTimer > 0;
      const isInvuln = state.invulnTimer > 0;
      const isScan = state.scanTimer > 0;

      girlDrawOpts.time = time;
      girlDrawOpts.invisible = isInvis;
      girlDrawOpts.speedBoost = isSpeed;
      girlDrawOpts.invuln = isInvuln;

      for (let i = 0; i < drawList.length; i++) {
        const item = drawList[i];
        switch (item.kind) {
          case DRAW_HEDGE:
            Art.drawHedgeBlock(ctx, item.ref);
            break;
          case DRAW_FOUNTAIN:
            Art.drawFountain(ctx, item.ref, time);
            break;
          case DRAW_BENCH:
            Art.drawBench(ctx, item.ref);
            break;
          case DRAW_ROSE_GATE:
            Art.drawRoseFenceAndGate(ctx, item.ref, state.gateOpen, state.key.collected, time);
            break;
          case DRAW_LANTERN:
            Art.drawLanternPillar(ctx, item.ref, time);
            break;
          case DRAW_TREE:
            Art.drawCherryTree(ctx, item.ref, state.girls);
            break;
          case DRAW_SIGNPOST:
            Art.drawSignpost(ctx, item.ref.x, item.ref.y);
            break;
          case DRAW_SAFE_ARCH:
            Art.drawSafeHouseArch(ctx, item.ref, hasFollowBunny, time);
            break;
          case DRAW_SAFE_ROOF:
            Art.drawSafeHouseSouthRoof(ctx, item.ref);
            break;
          case DRAW_KEY:
            Art.drawGoldenKey(ctx, item.ref, time);
            break;
          case DRAW_GEM:
            Art.drawGem(ctx, item.ref, time);
            break;
          case DRAW_BUNNY:
            Art.drawBunny(ctx, item.ref, time, isInvis);
            break;
          case DRAW_MONSTER:
            Art.drawFuzzMonster(ctx, item.ref, time, isScan);
            break;
          case DRAW_GIRL:
            girlDrawOpts.isLeader = state.leader === item.ref.id;
            Art.drawGirl(ctx, item.ref, girlDrawOpts);
            break;
        }
      }

      // 3. 飘落的春日樱花花瓣前景氛围
      ctx.fillStyle = 'rgba(255, 198, 214, 0.78)';
      for (let i = 0; i < 16; i++) {
        const px = ((i * 233 + time * 26 + Math.sin(time * 1.6 + i) * 17) % (viewW - 40)) + (camX - viewW / 2 + 20);
        const py = ((i * 179 + time * 38) % (viewH - 40)) + (camY - viewH / 2 + 20);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(time * 1.5 + i);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.5, 1.6 + Math.sin(time * 3 + i), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. 战术辅助层
      camViewObj.x = camX;
      camViewObj.y = camY;
      Art.drawTacticalOverlays(ctx, state, world, camViewObj, viewW, viewH, time);

      ctx.restore();
    }

    resetGame();

    let lastTs = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      update(dt);
      render();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    // 保留已有只读/实测辅助句柄
    window.__SPRING_RESCUE__ = {
      world,
      getState: () => state,
      switchLeader,
      castSkill: (r) => castSkill(r || state.leader, false),
      resetGame,
      stepSim: (seconds) => {
        const steps = Math.ceil(seconds / 0.02);
        for (let i = 0; i < steps; i++) update(0.02);
        render();
      },
      hasLineOfSight: (x1, y1, x2, y2) => hasLineOfSight(world, state.gateOpen, x1, y1, x2, y2),
      isInSafeHouse: (x, y) => isInSafeHouse(world, x, y)
    };
  }

  window.addEventListener('load', startGame);
})();
