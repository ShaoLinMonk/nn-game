(function () {
  // ============================================================================
  // 春季花园 · 兔子回家 —— 核心玩法、队伍跟随、视线遮挡与自动保护逻辑
  // 设计依据：docs/SPRING_RESCUE.md
  // ============================================================================

  const Art = window.SpringRescueArt;
  const PROGRESS_KEY = 'nn_game_progress_v1';
  const COOLDOWN_SEC = 12.0;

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
    // 玫瑰园大门动态门锁碰撞体（gateOnly: true）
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
    for (const [p, q] of checks) {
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
    // 世界边界限制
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
              // 实体中心落入矩形内部，向最近边推出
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
    if (x < 85 || x > world.width - 85 || y < 190 || y > world.height - 90) return true;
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

  function isInSafeHouse(world, x, y) {
    const sh = world.safeHouse;
    return x >= sh.x + 16 && x <= sh.x + sh.w - 16 && y >= sh.y + 12 && y <= sh.y + sh.h - 14;
  }

  function recordSpringRescueCompletion(gemsCount) {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      const p = raw ? JSON.parse(raw) : { badges: {} };
      p.badges = p.badges || {};
      const prevGems = (p.badges['spring-rescue'] && p.badges['spring-rescue'].gems) || 0;
      p.badges['spring-rescue'] = {
        name: '兔子回家徽章',
        levelTitle: '春季花园 · 兔子回家',
        gems: Math.max(prevGems, gemsCount),
        unlockedAt: Date.now()
      };
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
    } catch (_) {}
  }

  // ============================================================================
  // 主游戏控制器初始化
  // ============================================================================
  function startGame() {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const world = createWorld();


    const $ = (id) => document.getElementById(id);
    let toastTimer = null;

    function showBanner(text, roleOrStyle) {
      const el = $('bannerToast');
      const img = $('bannerAvatar');
      const txt = $('bannerText');
      el.className = 'banner-toast show';
      if (roleOrStyle === 'protect-yiyi') {
        el.classList.add('protect-yiyi');
        img.src = ROLE_INFO.yiyi.avatar;
        img.style.display = '';
      } else if (roleOrStyle === 'protect-secretary') {
        el.classList.add('protect-secretary');
        img.src = ROLE_INFO.secretary.avatar;
        img.style.display = '';
      } else if (ROLE_INFO[roleOrStyle]) {
        img.src = ROLE_INFO[roleOrStyle].avatar;
        img.style.display = '';
      } else {
        if (roleOrStyle === 'warn') el.classList.add('warn');
        img.style.display = 'none';
      }
      txt.textContent = text;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
    }

    // 初始游戏状态
    let state = null;

    function createInitialMonsters() {
      return [
        {
          id: 1,
          name: '北门毛球怪',
          // 在玫瑰园门外岔路下方巡逻：玩家在岔路口(900,560)可直接看到它及中央/东侧两条路入口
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
          state: 'patrol', // 'patrol' | 'alert' | 'chase'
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
          // 在西侧树篱岛与喷泉西侧之间巡逻：方便测试绕树篱遮挡视线，且不干扰南边安全点(900,1435)与第一只兔子(1015,1315)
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
      girls.forEach((g) => { girlsById[g.id] = g; });

      state = {
        elapsed: 0,
        leader: 'yigao', // 开局操控橙衣依高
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
          // 第一只兔子：中央喷泉东南侧花边，靠近即跟队
          { id: 1, name: '樱花兔', x: 1018, y: 1315, r: 14, facing: Math.PI, moving: false, state: 'waiting', pickupLock: 0, playAngle: 0 },
          // 第二只兔子：北边玫瑰园栅栏门内
          { id: 2, name: '玫瑰兔', x: 900, y: 332, r: 14, facing: Math.PI / 2, moving: false, state: 'waiting', pickupLock: 0, playAngle: Math.PI }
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

      $('winModal').classList.remove('show');
      updateHUD();
      showBanner('沿花瓣小径去中央喷泉找第一只小兔子吧！', 'yigao');
    }

    // 切换领队：保留队伍、冷却、钥匙、兔子与全部任务状态，平滑衔接轨迹
    function switchLeader(role) {
      if (!ROLE_INFO[role] || state.leader === role) return;
      const prevLeader = state.girlsById[state.leader];
      const nextLeader = state.girlsById[role];

      // 将旧领队到新领队之间的连线补入路径头部，确保身后伙伴和兔子平滑绕行不瞬移穿墙
      const dx = nextLeader.x - prevLeader.x;
      const dy = nextLeader.y - prevLeader.y;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 5));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        state.trail.unshift({ x: prevLeader.x + dx * t, y: prevLeader.y + dy * t });
      }
      if (state.trail.length > 700) state.trail.length = 700;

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

      if (role === 'yigao') {
        state.scanTimer = 5.0;
        state.lastHelper = isAuto ? 'yigao-auto' : 'yigao-manual';
        showBanner('✦ 依高举起放大镜：已标出钥匙、兔子与附近毛球怪！', 'yigao');
      } else if (role === 'yiyi') {
        state.speedTimer = 3.0;
        state.autoStaggerTimer = 0.95; // 与隐身错开触发
        state.lastHelper = isAuto ? 'yiyi-auto' : 'yiyi-manual';
        showBanner(
          isAuto ? '✦ 希林娜依依自动保护：全队加速 3 秒！' : '✦ 希林娜依依举起向日葵：全队加速 3 秒！',
          isAuto ? 'protect-yiyi' : 'yiyi'
        );
      } else if (role === 'secretary') {
        state.invisTimer = 3.0;
        state.autoStaggerTimer = 0.95;
        state.lastHelper = isAuto ? 'secretary-auto' : 'secretary-manual';
        // 隐身立即让所有追击/警戒中的毛球怪失去目标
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

    // 沿领队历史轨迹采样弧长位置（确保伙伴和兔子沿领队走过的路绕过花坛与树篱）
    function sampleTrailAtDistance(targetDist) {
      const tr = state.trail;
      if (tr.length === 0) return { x: 900, y: 1885, facing: -Math.PI / 2 };
      let acc = 0;
      for (let i = 0; i < tr.length - 1; i++) {
        const a = tr[i];
        const b = tr[i + 1];
        const seg = Math.hypot(a.x - b.x, a.y - b.y);
        if (acc + seg >= targetDist) {
          const t = seg > 0.001 ? (targetDist - acc) / seg : 0;
          return {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            facing: Math.atan2(a.y - b.y, a.x - b.x)
          };
        }
        acc += seg;
      }
      const last = tr[tr.length - 1];
      return { x: last.x, y: last.y, facing: -Math.PI / 2 };
    }

    // 寻找最近的安全路边草丛点（碰到兔子时仅该兔子就近躲到路边，靠近可重新带走）
    function findNearestRoadsideSpot(bx, by, mx, my) {
      const awayAngle = Math.atan2(by - my, bx - mx);
      const offsets = [0, 0.55, -0.55, 1.1, -1.1, 1.65, -1.65, Math.PI];
      for (const dist of [78, 102, 58, 126]) {
        for (const da of offsets) {
          const ang = awayAngle + da;
          const tx = bx + Math.cos(ang) * dist;
          const ty = by + Math.sin(ang) * dist;
          // 不能落入未开启的玫瑰园内或障碍物内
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

    // 碰到姑娘：全队连同跟随的兔子退回中央喷泉旁安全点，短暂无敌，怪物归位，保留钥匙/开门/已救数/宝石
    function recoverTeamAtFountain() {
      const sp = world.fountainSafeSpot;
      const leader = state.girlsById[state.leader];
      leader.x = sp.x;
      leader.y = sp.y;
      leader.facing = -Math.PI / 2;
      leader.speed = 0;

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
        }
      }

      // 全部怪物归位恢复巡逻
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

    // 虚拟摇杆指针事件（兼容触摸屏与鼠标拖拽）
    const joyZone = $('joyZone');
    const joyKnob = $('joyKnob');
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
      joyKnob.style.transform = 'translate(0px,0px)';
    }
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

    // 底部角色卡与技能按钮绑定
    document.querySelectorAll('.leader-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchLeader(btn.dataset.role));
    });
    $('skillBtn').addEventListener('click', () => castSkill(state.leader, false));
    $('replayTopBtn').addEventListener('click', resetGame);
    $('winReplayBtn').addEventListener('click', resetGame);
    $('winWatchBtn').addEventListener('click', () => {
      state.winModalDismissed = true;
      $('winModal').classList.remove('show');
      showBanner('两只小兔子正在安全屋小院里开心地玩耍呢！随时可点右上「重玩」再来一局～', 'yiyi');
    });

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

    // HUD 状态刷新
    function updateHUD() {
      const following = state.bunnies.filter((b) => b.state === 'following').length;
      $('statRabbit').textContent = state.rescuedCount + ' / 2';
      $('statRabbitNote').textContent = following > 0 ? '（跟队 ' + following + '）' : '已回家';
      $('rabbitPill').classList.toggle('highlight', following > 0);

      $('statKey').textContent = state.gateOpen ? '已开门' : (state.key.collected ? '已拿到' : '未拿到');
      $('keyPill').classList.toggle('highlight', state.key.collected && !state.gateOpen);

      $('statGem').textContent = state.gemsCount + ' / ' + state.gems.length;

      document.querySelectorAll('.leader-btn').forEach((btn) => {
        const r = btn.dataset.role;
        btn.classList.toggle('active', state.leader === r);
        const cd = state.cooldowns[r];
        const badge = btn.querySelector('.cd-badge');
        if (cd > 0.05) {
          badge.classList.add('on');
          badge.textContent = Math.ceil(cd) + 's';
        } else {
          badge.classList.remove('on');
        }
      });

      const skBtn = $('skillBtn');
      const info = ROLE_INFO[state.leader];
      const curCd = state.cooldowns[state.leader];
      skBtn.dataset.role = state.leader;
      skBtn.classList.toggle('cooling', curCd > 0.05);
      $('skIco').innerHTML = info.skillSvg;
      $('skName').textContent = info.skillName;
      $('skCdText').textContent = curCd > 0.05 ? Math.ceil(curCd) + 's' : '';
    }

    function showVictoryModal() {
      const sec = Math.max(1, Math.round(state.elapsed));
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      $('winTime').textContent = (m > 0 ? m + '分' : '') + s + '秒';
      $('winRabbits').textContent = '2 / 2';
      $('winGems').textContent = state.gemsCount + ' / ' + state.gems.length;
      $('winModal').classList.add('show');
    }

    // ============================================================================
    // 每帧逻辑更新
    // ============================================================================
    function update(dt) {
      state.elapsed += dt;

      // 1. 冷却与状态计时递减（按角色独立冷却，切换不重置）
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

      // 2. 领队移动与碰撞处理
      const leader = state.girlsById[state.leader];
      const mv = getMoveVector();
      const baseSpeed = 166;
      const moveSpeed = baseSpeed * (state.speedTimer > 0 ? 1.54 : 1.0);

      if (mv.x !== 0 || mv.y !== 0) {
        const prevX = leader.x;
        const prevY = leader.y;
        leader.x += mv.x * moveSpeed * dt;
        leader.y += mv.y * moveSpeed * dt;

        // 检测是否撞上未解锁的玫瑰园大门并给予友好提示
        const rg = world.roseGarden;
        const gateY = rg.y + rg.h;
        if (!state.gateOpen && Math.abs(leader.x - rg.gateX) < rg.gateW / 2 + 16 && Math.abs(leader.y - gateY) < 36) {
          if (state.key.collected) {
            state.gateOpen = true;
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

        // 记录面包屑路径点
        const head = state.trail[0];
        if (!head || Math.hypot(leader.x - head.x, leader.y - head.y) >= 4) {
          state.trail.unshift({ x: leader.x, y: leader.y });
          if (state.trail.length > 700) state.trail.length = 700;
        }
      } else {
        leader.speed = 0;
        // 即使静止靠近栅栏门也能用钥匙开门
        const rg = world.roseGarden;
        if (!state.gateOpen && state.key.collected &&
            Math.hypot(leader.x - rg.gateX, leader.y - (rg.y + rg.h)) < 58) {
          state.gateOpen = true;
          showBanner('★ 金钥匙打开了玫瑰园栅栏门！', state.leader);
        }
      }

      // 3. 两名伙伴沿领队路径平滑跟随，绕过花坛与树篱
      const followerSpeedMax = moveSpeed * 1.32;
      if (leader.speed > 0) state.atStart = false;
      [1, 2].forEach((slot) => {
        const comp = state.girlsById[state.order[slot]];
        if (state.atStart) return;
        const target = sampleTrailAtDistance(slot * 44);
        // 南北行进时错开头部，障碍附近沿原路径单列通过。
        const spread = 42 * Math.sin(target.facing) * (slot === 1 ? 1 : -1);
        if (!isPointBlocked(world, state.gateOpen, target.x, target.y, comp.r + Math.abs(spread))) {
          target.x += spread;
        }
        const dx = target.x - comp.x;
        const dy = target.y - comp.y;
        const d = Math.hypot(dx, dy);
        if (d > 2.5) {
          const step = Math.min(d, followerSpeedMax * dt);
          comp.x += (dx / d) * step;
          comp.y += (dy / d) * step;
          resolveEntityCollisions(world, state.gateOpen, comp, comp.r);
          comp.speed = step / Math.max(dt, 0.001);
          comp.facing = Math.atan2(dy, dx);
        } else {
          comp.speed = 0;
        }
      });

      // 4. 拾取金钥匙与可选宝石（重复接触不重复计数）
      if (!state.key.collected && Math.hypot(leader.x - state.key.x, leader.y - state.key.y) < leader.r + state.key.r + 6) {
        state.key.collected = true;
        showBanner('★ 拿到金钥匙啦！去北边玫瑰园打开栅栏门救小兔子吧～', state.leader);
      }

      for (const gem of state.gems) {
        if (!gem.collected && Math.hypot(leader.x - gem.x, leader.y - gem.y) < leader.r + 18) {
          gem.collected = true;
          state.gemsCount += 1;
          showBanner('✦ 捡到闪亮春日宝石（' + state.gemsCount + ' / ' + state.gems.length + '）！', state.leader);
        }
      }

      // 5. 兔子状态更新（靠近跟队、排在队尾、进安全屋才计入获救、院内玩耍）
      let followSlot = 0;
      const leaderInSafe = isInSafeHouse(world, leader.x, leader.y);

      for (const b of state.bunnies) {
        if (b.pickupLock > 0) b.pickupLock = Math.max(0, b.pickupLock - dt);

        if (b.state === 'waiting' || b.state === 'roadside') {
          b.moving = false;
          if (b.pickupLock <= 0 && Math.hypot(leader.x - b.x, leader.y - b.y) < 52) {
            b.state = 'following';
            showBanner('♥ ' + b.name + '跟上队伍啦！安全屋已亮起回家箭头～', state.leader);
          }
        }

        if (b.state === 'following') {
          followSlot += 1;
          // 排在两名伙伴后面（132px / 172px），带两只时队尾更长更容易被追上
          const target = sampleTrailAtDistance(90 + followSlot * 42);
          const dx = target.x - b.x;
          const dy = target.y - b.y;
          const d = Math.hypot(dx, dy);
          // 加速与隐身效果均覆盖跟随兔子
          const bunnyMaxSpeed = (baseSpeed * (state.speedTimer > 0 ? 1.56 : 1.0)) * 1.28;
          if (d > 2.5) {
            const step = Math.min(d, bunnyMaxSpeed * dt);
            b.x += (dx / d) * step;
            b.y += (dy / d) * step;
            resolveEntityCollisions(world, state.gateOpen, b, b.r);
            b.moving = step > 18 * dt;
            b.facing = Math.atan2(dy, dx);
          } else {
            b.moving = false;
          }

          // 只有进安全屋的兔子才计入获救数，且绝不重复计数
          if (leaderInSafe || isInSafeHouse(world, b.x, b.y)) {
            b.state = 'rescued';
            if (!state.rescuedIds[b.id]) {
              state.rescuedIds[b.id] = true;
              state.rescuedCount = Object.keys(state.rescuedIds).length;
              if (state.rescuedCount >= 2 && !state.won) {
                state.won = true;
                recordSpringRescueCompletion(state.gemsCount);
                showBanner('★ 两只小兔子都平安回家啦！快看它们在院子里玩耍～', 'secretary');
                showVictoryModal();
              } else {
                showBanner('⌂ ' + b.name + '平安进屋（已救 ' + state.rescuedCount + ' / 2）！继续去救另一只吧～', 'secretary');
              }
            }
          }
        } else if (b.state === 'rescued') {
          // 在南边安全屋小院草垫上欢快绕圈跳跃玩耍
          b.playAngle += dt * 1.8;
          const sh = world.safeHouse;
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
      const activeTargets = state.girls.concat(state.bunnies.filter((b) => b.state === 'following'));
      const teamHidden = state.invisTimer > 0 || state.invulnTimer > 0 || leaderInSafe;

      for (const m of state.monsters) {
        if (m.lostTimer > 0) m.lostTimer = Math.max(0, m.lostTimer - dt);
        if (m.pauseTimer > 0) {
          m.pauseTimer = Math.max(0, m.pauseTimer - dt);
          m.speedNow = 0;
          continue;
        }

        // 检查当前是否看得到任一非安全屋内的队员或跟队兔子
        let seenTarget = null;
        let seenDist = Infinity;
        if (!teamHidden) {
          for (const t of activeTargets) {
            if (isInSafeHouse(world, t.x, t.y)) continue;
            const dx = t.x - m.x;
            const dy = t.y - m.y;
            const d = Math.hypot(dx, dy);
            const maxRange = m.state === 'chase' ? m.sightRange * 1.25 : m.sightRange;
            if (d > maxRange) continue;

            // 巡逻时检查视野扇区（或极近身 78px 感知）；追逐时只要没被树篱挡住视线就能持续追踪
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
            // 发现队伍后先冒出感叹号，再追赶！
            m.state = 'alert';
            m.alertTimer = 0.42;
            m.facing = Math.atan2(seenTarget.y - m.y, seenTarget.x - m.x);
            m.speedNow = 0;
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
          if (teamHidden) {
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
          if (teamHidden) {
            // 进入安全屋或开启手账隐身立即甩开毛球怪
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
            // 被树篱挡住视线后累计脱战计时（约 0.65 秒干脆甩开）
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
          // 追逐也不进入玫瑰园门内或南边安全屋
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

      // 7. 伙伴跟队自动保护（依高方向预警、依依逼近队尾自动加速、秘书即将被碰到时自动隐身，错峰触发！）
      if (!teamHidden) {
        // 依高跟队时提前语音/横幅提醒附近毛球怪方位
        if (state.leader !== 'yigao' && state.warnHintCooldown <= 0) {
          for (const m of state.monsters) {
            const d = Math.hypot(m.x - leader.x, m.y - leader.y);
            if (d < 295) {
              const dirText =
                Math.abs(m.x - leader.x) > Math.abs(m.y - leader.y)
                  ? (m.x < leader.x ? '西边' : '东边')
                  : (m.y < leader.y ? '北边' : '南边');
              state.warnHintCooldown = 9.0;
              showBanner('! 依高提醒：小心，' + dirText + '有毛球怪在巡逻！', 'yigao');
              break;
            }
          }
        }

        // 计算追击或逼近怪物到全队（含跟队兔子）的最短距离
        let minThreatDist = Infinity;
        for (const m of state.monsters) {
          if (m.state !== 'chase' && m.state !== 'alert') continue;
          for (const t of activeTargets) {
            if (isInSafeHouse(world, t.x, t.y)) continue;
            const d = Math.hypot(m.x - t.x, m.y - t.y);
            if (d < minThreatDist) minThreatDist = d;
          }
        }

        // 秘书自动隐身：即将被碰到时（< 68px）触发；若依依刚触发加速，则错峰等待除非已贴身 (< 45px)
        if (
          state.leader !== 'secretary' &&
          state.cooldowns.secretary <= 0 &&
          minThreatDist < 68 &&
          (state.autoStaggerTimer <= 0 || minThreatDist < 45)
        ) {
          castSkill('secretary', true);
        } else if (
          // 依依自动加速：怪物逼近队尾时（< 158px）提前触发，与隐身错开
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

      // 8. 接触判定（无攻击无伤害：碰到姑娘全队连同跟队兔子退回中央喷泉安全点；仅碰到队尾兔子时该兔子躲路边）
      if (state.invisTimer <= 0 && state.invulnTimer <= 0 && !leaderInSafe) {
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
              if (b.state !== 'following') continue;
              if (Math.hypot(m.x - b.x, m.y - b.y) < m.r + b.r + 3) {
                const spot = findNearestRoadsideSpot(b.x, b.y, m.x, m.y);
                b.x = spot.x;
                b.y = spot.y;
                b.state = 'roadside';
                b.pickupLock = 0.85;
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

      // 9. 平滑跟随镜头（玩家无需转镜头，视野始终覆盖全队、周边岔路与来袭毛球怪）
      const targetCamX = leader.x;
      const targetCamY = leader.y - 26;
      const lerp = 1 - Math.exp(-dt * 6.5);
      state.camera.x += (targetCamX - state.camera.x) * lerp;
      state.camera.y += (targetCamY - state.camera.y) * lerp;

      updateHUD();
    }

    // ============================================================================
    // 2.5D Y-Sorting 深度排序渲染
    // ============================================================================
    function render() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || window.innerWidth;
      const cssH = canvas.clientHeight || window.innerHeight;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      // 自适应缩放：确保桌面与窄屏均能看到至少 ~800x660 世界范围（看清三角色、岔路双入口与巡逻怪）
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

      // 1. 绘制预烘焙花园地面
      Art.drawGround(ctx, world);

      // 2. 组装所有 2.5D 立体物件与角色按底部 y 坐标深度排序
      const drawList = [];
      const time = state.elapsed;
      const hasFollowBunny = state.bunnies.some((b) => b.state === 'following');

      for (const h of world.hedges) {
        drawList.push({ y: h.y + h.h, fn: () => Art.drawHedgeBlock(ctx, h) });
      }
      drawList.push({ y: world.fountain.y + 18, fn: () => Art.drawFountain(ctx, world.fountain, time) });
      drawList.push({ y: world.bench.y + 8, fn: () => Art.drawBench(ctx, world.bench) });
      drawList.push({
        y: world.roseGarden.y + world.roseGarden.h,
        fn: () => Art.drawRoseFenceAndGate(ctx, world.roseGarden, state.gateOpen, state.key.collected, time)
      });
      for (const p of world.lanterns) {
        drawList.push({ y: p.y + 4, fn: () => Art.drawLanternPillar(ctx, p, time) });
      }
      for (const t of world.trees) {
        drawList.push({ y: t.y + 6, fn: () => Art.drawCherryTree(ctx, t, Object.values(state.girlsById)) });
      }
      for (const sp of world.signposts) {
        drawList.push({ y: sp.y + 4, fn: () => Art.drawSignpost(ctx, sp.x, sp.y) });
      }
      drawList.push({
        y: world.safeHouse.y + 24,
        fn: () => Art.drawSafeHouseArch(ctx, world.safeHouse, hasFollowBunny, time)
      });
      drawList.push({
        y: world.safeHouse.y + world.safeHouse.h + 10,
        fn: () => Art.drawSafeHouseSouthRoof(ctx, world.safeHouse)
      });

      if (!state.key.collected) {
        drawList.push({ y: state.key.y, fn: () => Art.drawGoldenKey(ctx, state.key, time) });
      }
      for (const gem of state.gems) {
        if (!gem.collected) {
          drawList.push({ y: gem.y, fn: () => Art.drawGem(ctx, gem, time) });
        }
      }
      for (const b of state.bunnies) {
        drawList.push({ y: b.y, fn: () => Art.drawBunny(ctx, b, time, state.invisTimer > 0) });
      }
      for (const m of state.monsters) {
        drawList.push({ y: m.y, fn: () => Art.drawFuzzMonster(ctx, m, time, state.scanTimer > 0) });
      }
      for (const g of state.girls) {
        drawList.push({
          y: g.y,
          fn: () => Art.drawGirl(ctx, g, {
            time,
            isLeader: state.leader === g.id,
            invisible: state.invisTimer > 0,
            speedBoost: state.speedTimer > 0,
            invuln: state.invulnTimer > 0
          })
        });
      }

      drawList.sort((a, b) => a.y - b.y);
      for (const item of drawList) item.fn();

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

      // 4. 战术辅助层（放大镜扫描脉冲、依高怪物方向预警、安全屋屏边回家引导）
      Art.drawTacticalOverlays(ctx, state, world, { x: camX, y: camY }, viewW, viewH, time);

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

    // 暴露只读/实测辅助句柄，方便自动化浏览器验收校验内部精确状态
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
