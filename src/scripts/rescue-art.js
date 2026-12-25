(function () {
  // ============================================================================
  // 春季花园 · 兔子回家 —— 2.5D 斜俯视美术与场景渲染模块
  // 视角参考：~48° 斜俯视跟随镜头（参考图 A）；角色严格遵循 docs/settings/ 春装设定
  // ============================================================================

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // 预烘焙静态地面（草坪、石板花瓣路、安全屋小院地砖、喷泉广场纹理），保证 60fps 丝滑运行
  function bakeGroundCanvas(world) {
    const c = document.createElement('canvas');
    c.width = world.width;
    c.height = world.height;
    const g = c.getContext('2d');

    // 1. 温暖阳光草坪底色
    const bg = g.createLinearGradient(0, 0, 0, world.height);
    bg.addColorStop(0, '#78af5c');
    bg.addColorStop(0.5, '#82b963');
    bg.addColorStop(1, '#73aa58');
    g.fillStyle = bg;
    g.fillRect(0, 0, world.width, world.height);

    // 草坪柔光斑驳与小三叶草点缀
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 380; i++) {
      const x = rand() * world.width;
      const y = rand() * world.height;
      const r = 18 + rand() * 44;
      g.fillStyle = rand() > 0.5 ? 'rgba(164, 214, 118, 0.22)' : 'rgba(92, 146, 68, 0.16)';
      g.beginPath();
      g.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
      g.fill();
    }

    // 2. 绘制弯曲的奶油暖石板小径（先画路缘深色边，再画暖米石板面）
    function strokePathBands(color, extraWidth) {
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.strokeStyle = color;
      for (const seg of world.roadPolylines) {
        g.lineWidth = seg.width + extraWidth;
        g.beginPath();
        seg.pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
        g.stroke();
      }
      for (const plaza of world.plazas) {
        g.fillStyle = color;
        if (plaza.shape === 'circle') {
          g.beginPath();
          g.ellipse(plaza.x, plaza.y, plaza.rx + extraWidth / 2, plaza.ry + extraWidth / 2, 0, 0, Math.PI * 2);
          g.fill();
        } else {
          roundRectPath(
            g,
            plaza.x - extraWidth / 2,
            plaza.y - extraWidth / 2,
            plaza.w + extraWidth,
            plaza.h + extraWidth,
            (plaza.r || 24) + extraWidth / 2
          );
          g.fill();
        }
      }
    }

    strokePathBands('#658f4f', 22); // 草坪压边阴影
    strokePathBands('#cbb99d', 10); // 石板路牙石
    strokePathBands('#efe3cd', 0);  // 奶油石板路面

    // 3. 在石板路区域内铺设自然交错的石砖纹理（用 source-atop 或坐标采样）
    const mask = document.createElement('canvas');
    mask.width = world.width;
    mask.height = world.height;
    const mg = mask.getContext('2d');
    mg.lineCap = 'round';
    mg.lineJoin = 'round';
    mg.strokeStyle = '#fff';
    mg.fillStyle = '#fff';
    for (const seg of world.roadPolylines) {
      mg.lineWidth = seg.width - 4;
      mg.beginPath();
      seg.pts.forEach((p, idx) => (idx === 0 ? mg.moveTo(p[0], p[1]) : mg.lineTo(p[0], p[1])));
      mg.stroke();
    }
    for (const plaza of world.plazas) {
      if (plaza.shape === 'circle') {
        mg.beginPath();
        mg.ellipse(plaza.x, plaza.y, plaza.rx - 2, plaza.ry - 2, 0, 0, Math.PI * 2);
        mg.fill();
      } else {
        roundRectPath(mg, plaza.x + 2, plaza.y + 2, plaza.w - 4, plaza.h - 4, plaza.r || 22);
        mg.fill();
      }
    }

    mg.globalCompositeOperation = 'source-atop';
    for (let y = 120; y < world.height - 60; y += 22) {
      const rowOffset = (Math.floor(y / 22) % 2) * 16;
      for (let x = 140; x < world.width - 140; x += 32) {
        const sx = x + rowOffset + (rand() - 0.5) * 5;
        const sy = y + (rand() - 0.5) * 4;
        const sw = 25 + rand() * 5;
        const sh = 15 + rand() * 3;
        mg.fillStyle = rand() > 0.5 ? 'rgba(227, 211, 186, 0.55)' : 'rgba(255, 250, 240, 0.55)';
        mg.strokeStyle = 'rgba(188, 168, 140, 0.48)';
        mg.lineWidth = 1.2;
        roundRectPath(mg, sx, sy, sw, sh, 5);
        mg.fill();
        mg.stroke();
      }
    }
    // 路面散落的樱花花瓣
    for (let i = 0; i < 240; i++) {
      const px = 200 + rand() * (world.width - 400);
      const py = 180 + rand() * (world.height - 260);
      mg.save();
      mg.translate(px, py);
      mg.rotate(rand() * Math.PI * 2);
      mg.fillStyle = rand() > 0.35 ? 'rgba(247, 178, 196, 0.85)' : 'rgba(255, 215, 226, 0.9)';
      mg.beginPath();
      mg.ellipse(0, 0, 4.5, 2.5, 0, 0, Math.PI * 2);
      mg.fill();
      mg.restore();
    }
    g.drawImage(mask, 0, 0);

    // 4. 草地上的春日雏菊与粉白小花丛（非碰撞装饰）
    const maskCtx = mask.getContext('2d');
    for (let i = 0; i < 320; i++) {
      const fx = 90 + rand() * (world.width - 180);
      const fy = 140 + rand() * (world.height - 220);
      const pix = maskCtx.getImageData(Math.floor(fx), Math.floor(fy), 1, 1).data;
      if (pix[3] > 10) continue; // 不画在石板路上
      g.fillStyle = '#5d9347';
      g.beginPath();
      g.arc(fx, fy + 2, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rand() > 0.45 ? '#fff9eb' : '#f9b8ca';
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + 0.3;
        g.beginPath();
        g.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 2.5, 2.2, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f3c64f';
      g.beginPath();
      g.arc(fx, fy, 1.7, 0, Math.PI * 2);
      g.fill();
    }

    // 5. 北边别墅主楼石阶背景（参考图 A 顶部奶油白墙+红陶瓦+花拱门廊）
    drawNorthVillaBackdrop(g, world.northVillaX, world.northVillaY);

    // 6. 中央喷泉南侧「安全恢复点」暖金花纹地砖标记
    const sp = world.fountainSafeSpot;
    g.save();
    g.translate(sp.x, sp.y);
    g.fillStyle = 'rgba(255, 248, 226, 0.85)';
    g.strokeStyle = '#d6ae67';
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(0, 0, 44, 32, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = 'rgba(214, 174, 103, 0.55)';
    g.setLineDash([5, 4]);
    g.beginPath();
    g.ellipse(0, 0, 35, 25, 0, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    // 四瓣春花徽记
    g.fillStyle = 'rgba(229, 174, 78, 0.45)';
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI / 4;
      g.beginPath();
      g.ellipse(Math.cos(a) * 9, Math.sin(a) * 7, 7, 5, a, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // 7. 南边安全屋院子（温暖暖石拼花地坪 + 小草坪玩耍区）
    const sh = world.safeHouse;
    g.save();
    roundRectPath(g, sh.x + 14, sh.y + 18, sh.w - 28, sh.h - 32, 24);
    g.fillStyle = '#f6ebd6';
    g.fill();
    g.strokeStyle = '#d4b88c';
    g.lineWidth = 3;
    g.stroke();
    // 院内兔子软草垫
    g.fillStyle = '#97cb74';
    g.beginPath();
    g.ellipse(sh.x + sh.w * 0.34, sh.y + sh.h * 0.56, 62, 40, 0, 0, Math.PI * 2);
    g.ellipse(sh.x + sh.w * 0.66, sh.y + sh.h * 0.56, 62, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();

    return c;
  }

  function drawNorthVillaBackdrop(ctx, cx, topY) {
    ctx.save();
    // 别墅奶油白外墙
    ctx.fillStyle = '#f5ead6';
    ctx.strokeStyle = '#bba384';
    ctx.lineWidth = 3;
    roundRectPath(ctx, cx - 260, topY, 520, 118, 10);
    ctx.fill();
    ctx.stroke();

    // 红陶瓦坡屋顶
    ctx.fillStyle = '#d66e4e';
    ctx.beginPath();
    ctx.moveTo(cx - 280, topY + 12);
    ctx.lineTo(cx - 230, topY - 42);
    ctx.lineTo(cx + 230, topY - 42);
    ctx.lineTo(cx + 280, topY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9e472d';
    ctx.stroke();

    // 中央山墙与圆拱门廊
    ctx.fillStyle = '#fbf3e4';
    ctx.beginPath();
    ctx.moveTo(cx - 95, topY + 118);
    ctx.lineTo(cx - 95, topY - 8);
    ctx.lineTo(cx, topY - 62);
    ctx.lineTo(cx + 95, topY - 8);
    ctx.lineTo(cx + 95, topY + 118);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#c2aa8b';
    ctx.stroke();

    // 左右拱形高窗
    for (const wx of [cx - 195, cx - 135, cx + 135, cx + 195]) {
      ctx.fillStyle = '#9ab9cc';
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 3;
      roundRectPath(ctx, wx - 20, topY + 28, 40, 56, 18);
      ctx.fill();
      ctx.stroke();
    }

    // 木门与门前石阶
    ctx.fillStyle = '#8b5e3b';
    roundRectPath(ctx, cx - 28, topY + 34, 56, 78, 26);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#efe3cf' : '#e4d4bc';
      ctx.strokeStyle = '#bfa98c';
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - 64 - i * 4, topY + 106 + i * 8, 128 + i * 8, 9);
      ctx.strokeRect(cx - 64 - i * 4, topY + 106 + i * 8, 128 + i * 8, 9);
    }

    // 花藤拱门花环
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      const fx = cx + Math.cos(a) * 58;
      const fy = topY + 68 + Math.sin(a) * 54;
      ctx.fillStyle = '#5a9449';
      ctx.beginPath();
      ctx.arc(fx, fy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = i % 2 === 0 ? '#f6a7be' : '#fff7ea';
      ctx.beginPath();
      ctx.arc(fx + 2, fy - 1, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 2.5D 立体修剪树篱（有顶部亮叶面、正面深色立面和繁花点缀，阻挡视线）
  function drawHedgeBlock(ctx, h) {
    const wallH = h.wallH || 30;
    ctx.save();
    // 地面投影
    ctx.fillStyle = 'rgba(38, 66, 30, 0.24)';
    roundRectPath(ctx, h.x + 6, h.y + 8, h.w, h.h, 16);
    ctx.fill();

    // 树篱正面厚度立面
    const frontGrad = ctx.createLinearGradient(0, h.y + h.h - wallH, 0, h.y + h.h);
    frontGrad.addColorStop(0, '#3f7536');
    frontGrad.addColorStop(1, '#2d5927');
    ctx.fillStyle = frontGrad;
    roundRectPath(ctx, h.x, h.y - wallH + 12, h.w, h.h + wallH - 12, 16);
    ctx.fill();
    ctx.strokeStyle = '#254a20';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 树篱顶部受光叶冠
    const topGrad = ctx.createLinearGradient(0, h.y - wallH, 0, h.y + h.h - wallH);
    topGrad.addColorStop(0, '#7cc05b');
    topGrad.addColorStop(1, '#589b44');
    ctx.fillStyle = topGrad;
    roundRectPath(ctx, h.x + 2, h.y - wallH, h.w - 4, h.h, 15);
    ctx.fill();

    // 顶部高光叶丛与春季小花
    const cols = Math.max(2, Math.floor(h.w / 38));
    const rows = Math.max(1, Math.floor(h.h / 38));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = h.x + 18 + c * ((h.w - 36) / Math.max(1, cols - 1 || 1));
        const py = h.y - wallH + 16 + r * ((h.h - 32) / Math.max(1, rows - 1 || 1));
        ctx.fillStyle = 'rgba(166, 224, 118, 0.42)';
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
        if ((r + c) % 2 === 0) {
          ctx.fillStyle = (r * 3 + c) % 3 === 0 ? '#fff6e5' : '#f7a8bf';
          ctx.beginPath();
          ctx.arc(px + 3, py - 2, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // 中央双层石雕喷泉（参考图 A 左上双层圆池水柱喷泉）
  function drawFountain(ctx, f, time) {
    ctx.save();
    ctx.translate(f.x, f.y);

    // 阴影
    ctx.fillStyle = 'rgba(45, 55, 42, 0.22)';
    ctx.beginPath();
    ctx.ellipse(5, 10, f.r + 6, f.r * 0.76 + 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 外石池底座立面
    ctx.fillStyle = '#c8bca9';
    ctx.strokeStyle = '#8e816e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 6, f.r, f.r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 外池顶沿
    ctx.fillStyle = '#ece2d1';
    ctx.beginPath();
    ctx.ellipse(0, -6, f.r, f.r * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 碧蓝池水与波纹
    const waterGrad = ctx.createRadialGradient(0, -8, 10, 0, -6, f.r * 0.86);
    waterGrad.addColorStop(0, '#8ad7ee');
    waterGrad.addColorStop(1, '#4ca2c4');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.ellipse(0, -6, f.r - 11, (f.r - 11) * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    const ripple = (time * 0.9) % 1;
    ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.65 - ripple * 0.55) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -6, 18 + ripple * (f.r - 34), (18 + ripple * (f.r - 34)) * 0.7, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 中央石柱与上层水盘
    ctx.fillStyle = '#d7cbb8';
    ctx.fillRect(-13, -38, 26, 32);
    ctx.fillStyle = '#efe6d6';
    ctx.beginPath();
    ctx.ellipse(0, -38, 34, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9a8c78';
    ctx.stroke();

    ctx.fillStyle = '#74c8e5';
    ctx.beginPath();
    ctx.ellipse(0, -39, 27, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // 顶部水柱与水花
    ctx.fillStyle = '#e7dfd0';
    ctx.fillRect(-6, -56, 12, 18);
    ctx.strokeStyle = 'rgba(225, 250, 255, 0.92)';
    ctx.lineWidth = 2.6;
    for (let k = -2; k <= 2; k++) {
      if (k === 0) continue;
      const sway = Math.sin(time * 5 + k) * 2;
      ctx.beginPath();
      ctx.moveTo(0, -58);
      ctx.quadraticCurveTo(k * 9 + sway, -74, k * 16, -40);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 西边木长椅（参考图 A 喷泉下方木长椅）
  function drawBench(ctx, b) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.fillStyle = 'rgba(40, 52, 30, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 10, 44, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // 铸铁椅腿
    ctx.fillStyle = '#47433f';
    ctx.fillRect(-34, -4, 6, 16);
    ctx.fillRect(28, -4, 6, 16);

    // 木坐板与靠背
    ctx.fillStyle = '#b9824f';
    ctx.strokeStyle = '#6f4825';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -38, -8, 76, 13, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ca925d';
    roundRectPath(ctx, -38, -26, 76, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 石柱暖黄庭院灯（参考图 A 路边石柱小壁灯）
  function drawLanternPillar(ctx, p, time) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(40, 55, 32, 0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // 奶油白石墩
    ctx.fillStyle = '#ede3d1';
    ctx.strokeStyle = '#9d8e78';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -12, -26, 24, 30, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8f1e4';
    roundRectPath(ctx, -14, -30, 28, 7, 3);
    ctx.fill();
    ctx.stroke();

    // 暖光灯头
    const glow = 0.24 + Math.sin(time * 3 + p.x) * 0.05;
    ctx.fillStyle = 'rgba(255, 222, 128, ' + glow + ')';
    ctx.beginPath();
    ctx.arc(0, -40, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4c433c';
    ctx.fillRect(-3, -34, 6, 5);
    ctx.fillStyle = '#ffe596';
    ctx.strokeStyle = '#4c433c';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -7, -48, 14, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4c433c';
    ctx.beginPath();
    ctx.moveTo(-10, -48);
    ctx.lineTo(0, -56);
    ctx.lineTo(10, -48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 盛开的樱花树（树干有小碰撞半径，粉红树冠带柔和立体球团）
  function drawCherryTree(ctx, t) {
    ctx.save();
    ctx.translate(t.x, t.y);
    // 地面树冠投影
    ctx.fillStyle = 'rgba(42, 70, 34, 0.22)';
    ctx.beginPath();
    ctx.ellipse(8, 8, 56, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // 树干
    ctx.fillStyle = '#73503b';
    ctx.strokeStyle = '#4b3122';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, 4);
    ctx.quadraticCurveTo(-7, -24, -13, -48);
    ctx.lineTo(13, -48);
    ctx.quadraticCurveTo(7, -24, 11, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 粉樱树冠团簇
    const puffs = [
      [-28, -58, 28, '#f39ab3'],
      [28, -56, 27, '#f39ab3'],
      [0, -48, 30, '#f5a6bd'],
      [-18, -78, 29, '#f9bccd'],
      [18, -76, 28, '#f9bccd'],
      [0, -72, 34, '#fcd0dd']
    ];
    for (const [px, py, pr, col] of puffs) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 北边玫瑰园铁艺围栏与可开启栅栏门
  function drawRoseFenceAndGate(ctx, rg, gateOpen, hasKey, time) {
    ctx.save();
    const { x, y, w, h, gateX, gateW } = rg;
    const botY = y + h;
    const leftEnd = gateX - gateW / 2;
    const rightStart = gateX + gateW / 2;

    function drawFenceSpan(x1, y1, x2, y2) {
      ctx.strokeStyle = '#46414a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1 - 24);
      ctx.lineTo(x2, y2 - 24);
      ctx.moveTo(x1, y1 - 8);
      ctx.lineTo(x2, y2 - 8);
      ctx.stroke();

      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(2, Math.floor(dist / 18));
      ctx.lineWidth = 2.4;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 30);
        ctx.stroke();
        // 玫瑰花丛缠绕
        if (i % 3 === 1) {
          ctx.fillStyle = '#4f8942';
          ctx.beginPath();
          ctx.arc(px, py - 14, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = i % 2 === 0 ? '#eb6d89' : '#f9b3c4';
          ctx.beginPath();
          ctx.arc(px + 1, py - 15, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    drawFenceSpan(x, y, x + w, y);           // 北边横栏
    drawFenceSpan(x, y, x, botY);            // 西边竖栏
    drawFenceSpan(x + w, y, x + w, botY);    // 东边竖栏
    drawFenceSpan(x, botY, leftEnd, botY);   // 南左栏
    drawFenceSpan(rightStart, botY, x + w, botY); // 南右栏

    // 门柱石墩
    for (const px of [leftEnd, rightStart]) {
      ctx.fillStyle = '#efe4d2';
      ctx.strokeStyle = '#8f7f6a';
      ctx.lineWidth = 2;
      roundRectPath(ctx, px - 10, botY - 36, 20, 40, 4);
      ctx.fill();
      ctx.stroke();
    }

    // 双扇铁艺栅栏门（开门后向两侧旋转敞开）
    const leafW = gateW / 2 - 6;
    ctx.strokeStyle = '#4c4452';
    ctx.lineWidth = 3.2;
    if (!gateOpen) {
      // 闭合状态
      roundRectPath(ctx, leftEnd + 4, botY - 30, leafW, 28, 3);
      ctx.stroke();
      roundRectPath(ctx, gateX + 2, botY - 30, leafW, 28, 3);
      ctx.stroke();
      for (let gx = leftEnd + 14; gx < rightStart - 8; gx += 13) {
        ctx.beginPath();
        ctx.moveTo(gx, botY - 2);
        ctx.lineTo(gx, botY - 30);
        ctx.stroke();
      }
      // 金色挂锁提示
      const pulse = hasKey ? Math.sin(time * 6) * 3 : 0;
      ctx.fillStyle = hasKey ? '#ffd24d' : '#d5a340';
      ctx.strokeStyle = '#6f4c12';
      ctx.lineWidth = 2;
      roundRectPath(ctx, gateX - 11, botY - 22 - pulse, 22, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(gateX, botY - 22 - pulse, 6, Math.PI, 0);
      ctx.stroke();
    } else {
      // 敞开状态（向北内侧打开）
      ctx.save();
      ctx.strokeStyle = '#5c7c54';
      ctx.beginPath();
      ctx.moveTo(leftEnd + 4, botY - 4);
      ctx.lineTo(leftEnd + 4, botY - 44);
      ctx.lineTo(leftEnd + 18, botY - 52);
      ctx.moveTo(rightStart - 4, botY - 4);
      ctx.lineTo(rightStart - 4, botY - 44);
      ctx.lineTo(rightStart - 18, botY - 52);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 岔路口木指示牌（帮助玩家在岔路口直观看到东侧安全树篱小径 vs 中央广场捷径）
  function drawSignpost(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(40, 52, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7d5636';
    ctx.fillRect(-4, -36, 8, 40);
    // 向右指：安全树篱径
    ctx.fillStyle = '#f6ebd4';
    ctx.strokeStyle = '#8b6340';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-42, -35);
    ctx.lineTo(34, -35);
    ctx.lineTo(46, -25);
    ctx.lineTo(34, -15);
    ctx.lineTo(-42, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4e7740';
    ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('树篱安全径 →', -1, -21);
    ctx.restore();
  }

  // 南边安全屋花拱门与温暖屋檐
  function drawSafeHouseArch(ctx, sh, hasFollowingBunny, time) {
    const cx = sh.x + sh.w / 2;
    const archY = sh.y + 18;
    ctx.save();

    // 两侧矮石围栏
    ctx.fillStyle = '#efe3cf';
    ctx.strokeStyle = '#a39076';
    ctx.lineWidth = 2.2;
    roundRectPath(ctx, sh.x + 10, archY - 14, sh.w * 0.31, 22, 6);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, sh.x + sh.w * 0.69 - 10, archY - 14, sh.w * 0.31, 22, 6);
    ctx.fill();
    ctx.stroke();

    // 花拱门双石柱与花环拱顶
    for (const px of [cx - 74, cx + 74]) {
      ctx.fillStyle = '#f7efe1';
      roundRectPath(ctx, px - 13, archY - 42, 26, 50, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#5c9549';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(cx, archY - 34, 74, Math.PI, 0);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const fx = cx + Math.cos(a) * 74;
      const fy = archY - 34 + Math.sin(a) * 74;
      ctx.fillStyle = i % 2 === 0 ? '#f7a5bd' : '#fff7e8';
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 门牌胶囊
    ctx.fillStyle = '#fffaf0';
    ctx.strokeStyle = '#cfa76b';
    ctx.lineWidth = 2;
    roundRectPath(ctx, cx - 46, archY - 118, 92, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b572a';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⌂ 南边安全屋', cx, archY - 102);

    // 当有兔子跟队时，亮起醒目的金色「回家箭头」！（严格对应文档：此时安全屋亮起回家箭头）
    if (hasFollowingBunny) {
      const bob = Math.sin(time * 6) * 7;
      const glowA = 0.25 + Math.sin(time * 5) * 0.12;
      ctx.fillStyle = 'rgba(255, 214, 74, ' + glowA + ')';
      ctx.beginPath();
      ctx.ellipse(cx, archY + 34, 62, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(cx, archY - 56 + bob);
      ctx.fillStyle = '#ffcf3d';
      ctx.strokeStyle = '#7a4b0c';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-14, -18);
      ctx.lineTo(14, -18);
      ctx.lineTo(14, 0);
      ctx.lineTo(26, 0);
      ctx.lineTo(0, 24);
      ctx.lineTo(-26, 0);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6c3f05';
      ctx.font = 'bold 11px "Microsoft YaHei", sans-serif';
      ctx.fillText('送兔回家', 0, -24);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSafeHouseSouthRoof(ctx, sh) {
    const cx = sh.x + sh.w / 2;
    const ry = sh.y + sh.h - 10;
    ctx.save();
    ctx.fillStyle = '#d97252';
    ctx.strokeStyle = '#9b462c';
    ctx.lineWidth = 3;
    roundRectPath(ctx, sh.x + 20, ry - 20, sh.w - 40, 62, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8efe0';
    roundRectPath(ctx, cx - 70, ry - 30, 140, 32, 10);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 闪耀金钥匙（完全还原参考图 A 中悬浮发光的华丽金钥匙）
  function drawGoldenKey(ctx, k, time) {
    if (k.collected) return;
    const bob = Math.sin(time * 4.2) * 5;
    ctx.save();
    ctx.translate(k.x, k.y);

    // 地面金光圈
    const pulse = 0.34 + Math.sin(time * 4.2) * 0.12;
    ctx.fillStyle = 'rgba(255, 215, 75, ' + pulse + ')';
    ctx.beginPath();
    ctx.ellipse(0, 6, 24, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -16 + bob);
    ctx.rotate(-0.35);

    // 外发光光晕
    ctx.fillStyle = 'rgba(255, 232, 120, 0.38)';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffd54a';
    ctx.strokeStyle = '#8e5a0a';
    ctx.lineWidth = 2.4;
    // 三叶花钥匙柄
    ctx.beginPath();
    ctx.arc(0, -11, 8.5, 0, Math.PI * 2);
    ctx.arc(-6, -6, 5.5, 0, Math.PI * 2);
    ctx.arc(6, -6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff5c0';
    ctx.beginPath();
    ctx.arc(0, -11, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // 钥匙杆与齿
    ctx.fillStyle = '#ffd54a';
    roundRectPath(ctx, -3, -3, 6, 22, 2);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 2, 9, 7, 4, 1.5);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, 2, 15, 9, 4, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 可选收集宝石（菱形晶莹宝石）
  function drawGem(ctx, gem, time) {
    if (gem.collected) return;
    const bob = Math.sin(time * 4.8 + gem.x * 0.05) * 3.5;
    ctx.save();
    ctx.translate(gem.x, gem.y);
    ctx.fillStyle = 'rgba(60, 95, 110, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 11, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -10 + bob);
    ctx.fillStyle = gem.color || '#5fd3f3';
    ctx.strokeStyle = '#1f6482';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(10, -2);
    ctx.lineTo(0, 11);
    ctx.lineTo(-10, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(5, -2);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, -2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 2.5D 春日小兔子（支持待救、跟队、路边躲藏、安全屋玩耍 4 种姿态）
  function drawBunny(ctx, b, time, teamInvisible) {
    const hop = (b.moving || b.state === 'rescued') ? Math.abs(Math.sin(time * 10 + b.id * 2)) * 7 : Math.sin(time * 3 + b.id) * 1.5;
    ctx.save();
    ctx.translate(b.x, b.y);
    if (teamInvisible && b.state === 'following') ctx.globalAlpha = 0.46;

    // 投影
    ctx.fillStyle = 'rgba(42, 62, 32, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 13 - hop * 0.3, 8 - hop * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -hop);
    const faceLeft = Math.cos(b.facing || 0) < -0.25;
    if (faceLeft) ctx.scale(-1, 1);

    // 绒球尾巴
    ctx.fillStyle = '#fffaf2';
    ctx.strokeStyle = '#8b7362';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-10, -6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 圆润身体
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.ellipse(0, -9, 12, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 脑袋
    ctx.beginPath();
    ctx.arc(6, -17, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 长兔耳
    const earWiggle = Math.sin(time * 6 + b.id) * 0.12;
    for (const [ex, rot] of [[3, -0.22 + earWiggle], [8, 0.08 - earWiggle]]) {
      ctx.save();
      ctx.translate(ex, -23);
      ctx.rotate(rot);
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.ellipse(0, -7, 3.3, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f5a9bc';
      ctx.beginPath();
      ctx.ellipse(0, -7, 1.6, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 耳朵旁春日小花饰（1号粉樱花，2号小玫瑰）
    ctx.fillStyle = b.id === 1 ? '#f69ab4' : '#eb5e7d';
    ctx.beginPath();
    ctx.arc(2, -23, 3.4, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛与红脸蛋
    ctx.fillStyle = '#4a3228';
    ctx.beginPath();
    ctx.arc(10, -18, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(245, 148, 168, 0.65)';
    ctx.beginPath();
    ctx.arc(9, -15, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 头顶状态小标（待救/路边躲藏提示）
    if (b.state === 'waiting' || b.state === 'roadside') {
      const floatY = b.y - 38 + Math.sin(time * 5 + b.id) * 3;
      ctx.save();
      ctx.fillStyle = b.state === 'roadside' ? '#fff3d6' : '#fff9f2';
      ctx.strokeStyle = b.state === 'roadside' ? '#d99538' : '#e0899f';
      ctx.lineWidth = 1.8;
      roundRectPath(ctx, b.x - 24, floatY - 10, 48, 18, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = b.state === 'roadside' ? '#9a5a10' : '#b84c69';
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.state === 'roadside' ? '躲路边' : '带我回家', b.x, floatY + 3);
      ctx.restore();
    } else if (b.state === 'rescued') {
      const heartY = b.y - 36 - ((time * 18 + b.id * 9) % 14);
      ctx.save();
      ctx.fillStyle = '#ef6e8b';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♥', b.x, heartY);
      ctx.restore();
    }
  }

  // 紫色毛球怪（完全还原参考图 A 下方带炸毛绒刺、琥珀黄眼、脚底噗噗烟尘的紫色毛球怪！）
  function drawFuzzMonster(ctx, m, time, highlighted) {
    ctx.save();
    ctx.translate(m.x, m.y);

    // 扇形视线预警区（柔和半透，帮助孩子预判巡逻怪朝向与风险）
    const coneCol = m.state === 'chase' || m.state === 'alert'
      ? 'rgba(232, 96, 78, 0.17)'
      : 'rgba(138, 98, 188, 0.12)';
    ctx.fillStyle = coneCol;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, m.sightRange, m.facing - m.fovHalf, m.facing + m.fovHalf);
    ctx.closePath();
    ctx.fill();

    if (highlighted) {
      ctx.strokeStyle = 'rgba(245, 178, 66, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 32, 22, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 追赶脚底小尘土团（参考图 A 紫色怪身后的奶油色噗噗烟尘）
    if (m.speedNow > 20) {
      for (let i = 1; i <= 2; i++) {
        const phase = ((time * 3.5 + i * 0.45) % 1);
        const dx = -Math.cos(m.facing) * (14 + phase * 24);
        const dy = -Math.sin(m.facing) * (12 + phase * 20);
        ctx.fillStyle = 'rgba(248, 238, 216, ' + (0.7 * (1 - phase)) + ')';
        ctx.beginPath();
        ctx.arc(dx, dy + 3, 6 + phase * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const bounce = Math.abs(Math.sin(time * (m.state === 'chase' ? 12 : 6) + m.id)) * (m.state === 'chase' ? 7 : 3.5);

    // 阴影
    ctx.fillStyle = 'rgba(42, 30, 56, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 5, 22 - bounce * 0.3, 13 - bounce * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 小短脚
    const step = Math.sin(time * 11 + m.id) * 4;
    ctx.fillStyle = '#4f386e';
    ctx.beginPath();
    ctx.ellipse(-8, 2 + step * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(8, 2 - step * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(0, -18 - bounce);

    // 毛茸茸炸毛轮廓（14 簇毛尖）
    ctx.fillStyle = '#7b5ba6';
    ctx.strokeStyle = '#483168';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    const spikes = 16;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes;
      const rad = i % 2 === 0 ? 24 : 19.5;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad * 0.88;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 肚子高光绒毛
    ctx.fillStyle = '#9474bf';
    ctx.beginPath();
    ctx.ellipse(0, -3, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // 小绒手
    ctx.fillStyle = '#6f4f99';
    ctx.beginPath();
    ctx.ellipse(-21, 1, 5.5, 4, -0.4, 0, Math.PI * 2);
    ctx.ellipse(21, 1, 5.5, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();

    // 琥珀黄眼睛与微皱眉（呆萌不吓人，符合儿童治愈悬疑调性）
    const lookX = Math.cos(m.facing) * 3.5;
    const lookY = Math.sin(m.facing) * 2.2;
    for (const sx of [-7, 7]) {
      ctx.fillStyle = '#ffd859';
      ctx.strokeStyle = '#3e2759';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx + lookX * 0.6, -1 + lookY * 0.6, 4.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2d1a42';
      ctx.beginPath();
      ctx.arc(sx + lookX, -1 + lookY, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
    // 眉毛
    ctx.strokeStyle = '#3d2559';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12 + lookX * 0.5, -7);
    ctx.lineTo(-4 + lookX * 0.5, -4.5);
    ctx.moveTo(12 + lookX * 0.5, -7);
    ctx.lineTo(4 + lookX * 0.5, -4.5);
    ctx.stroke();

    // 头顶发现感叹号 `!` 或丢失目标问号 `?`（严格对应文档：发现队伍后先冒出感叹号，再追赶）
    if (m.state === 'alert' || (m.state === 'chase' && m.chaseElapsed < 0.9)) {
      const pop = m.state === 'alert' ? 1.15 : 1.0;
      ctx.save();
      ctx.translate(0, -34);
      ctx.scale(pop, pop);
      ctx.fillStyle = '#ff5b49';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      roundRectPath(ctx, -12, -16, 24, 24, 12);
      ctx.stroke();
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '900 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, 2);
      ctx.restore();
    } else if (m.lostTimer > 0) {
      ctx.save();
      ctx.translate(0, -34);
      ctx.fillStyle = '#fff9e8';
      ctx.strokeStyle = '#8b6fb3';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, -12, -15, 24, 22, 11);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#684c91';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', 0, 1);
      ctx.restore();
    }

    ctx.restore();
  }

  // ============================================================================
  // 三位 19 岁姑娘的 2.5D 春装角色绘制（严格对应 docs/settings/*/README.md 与 turnaround.png）
  // - 依高略矮(0.95)、秘书居中(1.00)、依依略高(1.04)
  // - 依高：橘棕外翘短发+左侧双黄发卡、珊瑚橘连帽夹克+左胸四瓣花徽章、条纹衣、蓝绿腰包、深蓝翻边短裤、橙白运动鞋
  // - 秘书：灰紫齐肩内扣发+左侧金发卡+金圆框眼镜、浅紫开衫+白衬衫深紫领结、藏蓝百褶裙、棕色乐福鞋
  // - 依依：黑色高马尾+黄发圈、浅绿宽松连帽卫衣、卷边阔腿牛仔裤、奶白运动鞋
  // ============================================================================
  const GIRL_STYLE = {
    yigao: {
      scale: 0.95,
      hair: '#d96e3e', hairDark: '#9e4722',
      top: '#ec7c4e', topDark: '#b9532b', inner: '#fff5e6',
      bottom: '#3d486b', shoe: '#e46f40',
      accent: '#2c828c' // 蓝绿色腰包
    },
    secretary: {
      scale: 1.0,
      hair: '#9f8fb5', hairDark: '#6e5e85',
      top: '#c9aee0', topDark: '#9478b0', inner: '#fffdf9',
      bottom: '#363b61', shoe: '#785038',
      accent: '#6a4b8c' // 深紫领结与手账
    },
    yiyi: {
      scale: 1.04,
      hair: '#2a2e3a', hairDark: '#171a22',
      top: '#b7c79c', topDark: '#829568', inner: '#dce6cb',
      bottom: '#364a6e', shoe: '#f5eedf',
      accent: '#f3c33c' // 黄发圈与向日葵
    }
  };

  function drawGirl(ctx, g, opts) {
    const st = GIRL_STYLE[g.id];
    const time = opts.time;
    const isLeader = opts.isLeader;
    const invisible = opts.invisible;
    const speedBoost = opts.speedBoost;
    const invuln = opts.invuln;

    if (invuln && Math.floor(time * 12) % 2 === 0) return; // 短暂无敌闪烁反馈

    const moving = g.speed > 12;
    const stride = moving ? Math.sin(time * (speedBoost ? 17 : 12) + g.phase) : 0;
    const bob = moving ? Math.abs(stride) * 3.5 : Math.sin(time * 2.5 + g.phase) * 1.0;

    // 判断朝向：北（背对镜头，与参考图 A 一致）、南（正对镜头）、西/东（侧面）
    const dx = Math.cos(g.facing);
    const dy = Math.sin(g.facing);
    const isBack = dy < -0.38;
    const isFront = dy > 0.38;
    const isSide = !isBack && !isFront;
    const flipX = isSide && dx < 0;

    ctx.save();
    ctx.translate(g.x, g.y);

    // 加速花瓣残影光环
    if (speedBoost) {
      ctx.fillStyle = 'rgba(250, 208, 76, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 22, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 隐身星光护盾圈
    if (invisible) {
      ctx.strokeStyle = 'rgba(182, 152, 224, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 2, 21, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.46;
    }

    // 脚底阴影
    ctx.fillStyle = 'rgba(38, 56, 28, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 15, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(st.scale, st.scale);
    ctx.translate(0, -bob);

    if (flipX) ctx.scale(-1, 1);

    // 1. 双腿与鞋袜摆动
    const legL = stride * 5.5;
    const legR = -stride * 5.5;
    for (const [lx, ly] of [[-5.5, legL], [5.5, legR]]) {
      if (g.id === 'yiyi') {
        // 依依：宽松阔腿牛仔裤 + 浅色卷边 + 奶白运动鞋
        ctx.fillStyle = st.bottom;
        ctx.strokeStyle = '#23314b';
        ctx.lineWidth = 1.6;
        roundRectPath(ctx, lx - 4.5, -18 + ly * 0.4, 9, 15, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#9fb2cc';
        ctx.fillRect(lx - 4.5, -6 + ly * 0.4, 9, 3);
      } else {
        // 依高 & 秘书：肤色小腿 + 白短袜
        ctx.fillStyle = '#fde0c8';
        ctx.fillRect(lx - 2.6, -15 + ly * 0.4, 5.2, 8);
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(lx - 2.8, -8 + ly * 0.4, 5.6, 5);
      }
      // 鞋子
      ctx.fillStyle = st.shoe;
      ctx.strokeStyle = '#3d2c22';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, lx - 4, -4 + ly * 0.5, 8, 5.5, 2.5);
      ctx.fill();
      ctx.stroke();
    }

    // 2. 下装（依高翻边工装短裤 / 秘书藏蓝百褶裙）
    if (g.id === 'yigao') {
      ctx.fillStyle = st.bottom;
      ctx.strokeStyle = '#252d47';
      ctx.lineWidth = 1.6;
      roundRectPath(ctx, -10.5, -24, 21, 11, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7e8db5';
      ctx.fillRect(-10.5, -15.5, 21, 2.5);
    } else if (g.id === 'secretary') {
      ctx.fillStyle = st.bottom;
      ctx.strokeStyle = '#232745';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-9, -25);
      ctx.lineTo(9, -25);
      ctx.lineTo(13, -11);
      ctx.lineTo(-13, -11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. 上衣与双臂摆动
    const armSwing = -stride * 5;
    // 左臂
    ctx.fillStyle = st.top;
    ctx.strokeStyle = st.topDark;
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -15, -38 + armSwing * 0.5, 5.5, 14, 3);
    ctx.fill();
    ctx.stroke();
    // 右臂
    roundRectPath(ctx, 9.5, -38 - armSwing * 0.5, 5.5, 14, 3);
    ctx.fill();
    ctx.stroke();

    // 躯干外套
    roundRectPath(ctx, -11, -40, 22, 18, 6);
    ctx.fill();
    ctx.stroke();

    // 角色服装专属细节
    if (g.id === 'yigao') {
      if (!isBack) {
        // 细条纹内搭 + 左胸四瓣花徽章
        ctx.fillStyle = '#fff8ee';
        ctx.fillRect(-4.5, -39, 9, 15);
        ctx.fillStyle = '#ef9362';
        for (let sy = -36; sy < -25; sy += 4) ctx.fillRect(-4.5, sy, 9, 1.6);
        ctx.fillStyle = '#ffd54f';
        ctx.beginPath();
        ctx.arc(6.5, -34, 2.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // 背后连帽（参考图 A 橙色连帽夹克背影）
        ctx.fillStyle = '#f28d61';
        ctx.beginPath();
        ctx.arc(0, -37, 8, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
      // 蓝绿色腰包（参考图 A 依高腰后的蓝绿小挎包！）
      ctx.fillStyle = st.accent;
      ctx.strokeStyle = '#1b4f56';
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, isBack ? -2 : -8, -26, 11, 6.5, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd454';
      ctx.fillRect(isBack ? 2 : -4, -24, 3.5, 1.6);
    } else if (g.id === 'secretary') {
      if (!isBack) {
        ctx.fillStyle = '#fffdf8';
        ctx.fillRect(-4, -39, 8, 14);
        // 深紫领结
        ctx.fillStyle = '#624387';
        ctx.beginPath();
        ctx.moveTo(0, -36);
        ctx.lineTo(-4, -33);
        ctx.lineTo(-1, -33);
        ctx.lineTo(0, -35);
        ctx.lineTo(1, -33);
        ctx.lineTo(4, -33);
        ctx.closePath();
        ctx.fill();
      }
    } else if (g.id === 'yiyi') {
      if (isBack) {
        ctx.fillStyle = '#c8d6af';
        ctx.beginPath();
        ctx.arc(0, -37, 8, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 4. 头部与发型
    // 背影时先画脸底圆再盖后脑勺头发；正面时先画后发再画脸和刘海
    if (!isBack) {
      ctx.fillStyle = st.hair;
      ctx.strokeStyle = st.hairDark;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(0, -51, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 脸庞
      ctx.fillStyle = '#ffe3cc';
      ctx.beginPath();
      ctx.arc(isSide ? 2 : 0, -49.5, 10, 0, Math.PI * 2);
      ctx.fill();

      // 眼睛
      const eyeCol = g.id === 'yigao' ? '#b86a24' : g.id === 'yiyi' ? '#2c7e88' : '#6c5394';
      if (isSide) {
        ctx.fillStyle = eyeCol;
        ctx.beginPath();
        ctx.arc(6.5, -49, 2.0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = eyeCol;
        ctx.beginPath();
        ctx.arc(-4, -49, 2.0, 0, Math.PI * 2);
        ctx.arc(4, -49, 2.0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 秘书金色圆框眼镜
      if (g.id === 'secretary') {
        ctx.strokeStyle = '#d4a63e';
        ctx.lineWidth = 1.4;
        if (isSide) {
          ctx.beginPath();
          ctx.arc(6.5, -49, 3.2, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(-4, -49, 3.3, 0, Math.PI * 2);
          ctx.arc(4, -49, 3.3, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 前刘海与发卡
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.arc(0, -53, 11.5, Math.PI * 1.08, Math.PI * 1.92);
      ctx.fill();

      if (g.id === 'yigao') {
        // 角色左侧两枚黄色发卡（画面右侧）
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(5, -56, 5, 1.8);
        ctx.fillRect(5.5, -53.5, 5, 1.8);
      } else if (g.id === 'secretary') {
        ctx.fillStyle = '#f2c957';
        ctx.fillRect(5, -55, 5, 1.8);
      }
    } else {
      // 背向镜头后脑勺头发（参考图 A 经典斜俯视背影）
      ctx.fillStyle = st.hair;
      ctx.strokeStyle = st.hairDark;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(0, -51, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (g.id === 'yigao') {
        // 外翘短发发梢 + 左侧黄发卡
        ctx.beginPath();
        ctx.moveTo(-12, -48);
        ctx.lineTo(-16, -44);
        ctx.lineTo(-10, -43);
        ctx.moveTo(12, -48);
        ctx.lineTo(16, -44);
        ctx.lineTo(10, -43);
        ctx.fill();
        ctx.fillStyle = '#ffd54a';
        ctx.fillRect(-9, -54, 4.5, 1.8);
      }
    }

    // 依依标志性高马尾 + 黄色发圈（随奔跑摆动！）
    if (g.id === 'yiyi') {
      const sway = Math.sin(time * 11 + g.phase) * (moving ? 4 : 1);
      ctx.fillStyle = '#f5c73b';
      ctx.strokeStyle = '#9e7610';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(isSide ? -4 : 0, -61, 4.8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = st.hair;
      ctx.strokeStyle = st.hairDark;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(isSide ? -5 : 0, -61);
      ctx.quadraticCurveTo((isSide ? -16 : 6) + sway, -58, (isSide ? -14 : 4) + sway, -41);
      ctx.quadraticCurveTo((isSide ? -7 : -4) + sway * 0.6, -45, isSide ? -4 : -2, -59);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // 5. 领队头顶醒目黄色箭头 `▼`（严格对应文档与参考图 A：开局操控橙衣依高，头顶黄色箭头）
    if (isLeader) {
      const arrowY = g.y - 74 * st.scale + Math.sin(time * 6) * 3.5;
      ctx.save();
      ctx.translate(g.x, arrowY);
      ctx.fillStyle = '#ffe03b';
      ctx.strokeStyle = '#3b2b12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-9, -8);
      ctx.lineTo(9, -8);
      ctx.lineTo(0, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // 依高主动放大镜脉冲波 + 目标高亮标圈 & 跟队怪物方向预警箭头
  function drawTacticalOverlays(ctx, state, world, cam, viewW, viewH, time) {
    const leader = state.girlsById[state.leader];

    // 1. 依高跟队被动：怪物靠近时提前提示怪物方向
    if (state.leader !== 'yigao') {
      let nearest = null;
      let bestD = 440;
      for (const m of state.monsters) {
        const d = Math.hypot(m.x - leader.x, m.y - leader.y);
        if (d < bestD) {
          bestD = d;
          nearest = m;
        }
      }
      if (nearest) {
        const ang = Math.atan2(nearest.y - leader.y, nearest.x - leader.x);
        const rad = 46;
        const wx = leader.x + Math.cos(ang) * rad;
        const wy = leader.y - 16 + Math.sin(ang) * (rad * 0.72);
        const urgent = bestD < 240 || nearest.state === 'chase';
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(ang);
        ctx.fillStyle = urgent ? '#ff6448' : '#f4b43f';
        ctx.strokeStyle = '#472810';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-6, -7);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 2. 依高放大镜主动扫描脉冲（标出钥匙、未救兔子和附近怪物，屏外也在边缘给方向标）
    if (state.scanTimer > 0) {
      const wave = ((5.0 - state.scanTimer) * 260) % 380;
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 186, 64, ' + Math.max(0.12, 0.72 - wave / 420) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(leader.x, leader.y, wave, wave * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();

      const targets = [];
      if (!state.key.collected) targets.push({ x: state.key.x, y: state.key.y - 10, label: '★ 金钥匙', color: '#f3b72d' });
      for (const b of state.bunnies) {
        if (b.state !== 'rescued') {
          targets.push({ x: b.x, y: b.y - 12, label: '♥ 小兔子', color: '#ef7998' });
        }
      }
      for (const m of state.monsters) {
        targets.push({ x: m.x, y: m.y - 16, label: '! 毛球怪', color: '#b46be3' });
      }

      for (const t of targets) {
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 24 + Math.sin(time * 7) * 3, 0, Math.PI * 2);
        ctx.stroke();

        // 若目标在当前镜头外，在屏幕内侧边缘画方向胶囊指针
        const margin = 58;
        const left = cam.x - viewW / 2 + margin;
        const right = cam.x + viewW / 2 - margin;
        const top = cam.y - viewH / 2 + margin + 26;
        const bottom = cam.y + viewH / 2 - margin - 46;
        if (t.x < left || t.x > right || t.y < top || t.y > bottom) {
          const cx = Math.max(left, Math.min(right, t.x));
          const cy = Math.max(top, Math.min(bottom, t.y));
          ctx.fillStyle = 'rgba(255, 251, 240, 0.94)';
          ctx.strokeStyle = t.color;
          ctx.lineWidth = 2;
          roundRectPath(ctx, cx - 34, cy - 11, 68, 22, 11);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#403226';
          ctx.font = 'bold 10.5px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(t.label, cx, cy + 4);
        }
      }
      ctx.restore();
    }

    // 3. 当有兔子跟队且安全屋不在屏幕内时，在底部边缘给出温和的「⌂ 安全屋送兔 ↓」方向导引
    const followingCount = state.bunnies.filter((b) => b.state === 'following').length;
    if (followingCount > 0) {
      const shCenterX = world.safeHouse.x + world.safeHouse.w / 2;
      const shArchY = world.safeHouse.y + 30;
      const bottomEdge = cam.y + viewH / 2 - 114;
      if (shArchY > bottomEdge + 50) {
        const ix = Math.max(cam.x - viewW / 2 + 80, Math.min(cam.x + viewW / 2 - 80, shCenterX));
        const iy = bottomEdge;
        ctx.save();
        ctx.translate(ix, iy + Math.sin(time * 6) * 4);
        ctx.fillStyle = 'rgba(255, 244, 204, 0.95)';
        ctx.strokeStyle = '#d99b2e';
        ctx.lineWidth = 2.2;
        roundRectPath(ctx, -56, -13, 112, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#7d4c08';
        ctx.font = 'bold 11.5px "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('⌂ 安全屋送兔 ↓', 0, 4);
        ctx.restore();
      }
    }
  }

  window.SpringRescueArt = {
    bakeGroundCanvas,
    drawHedgeBlock,
    drawFountain,
    drawBench,
    drawLanternPillar,
    drawCherryTree,
    drawRoseFenceAndGate,
    drawSignpost,
    drawSafeHouseArch,
    drawSafeHouseSouthRoof,
    drawGoldenKey,
    drawGem,
    drawBunny,
    drawFuzzMonster,
    drawGirl,
    drawTacticalOverlays
  };
})();
