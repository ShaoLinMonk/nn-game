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
  // Sprite coordinates refer to the original 1254px transparent atlases.
  function loadArt(name) {
    const image = new Image();
    image.src = 'assets/rescue/' + name + '.png';
    return image;
  }
  const garden = loadArt('garden');
  const props = loadArt('props');
  const heads = loadArt('heads');
  const hedgeCache = new WeakMap();

  function shadow(ctx, x, y, w, h) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, 'rgba(34,32,44,.48)');
    shade.addColorStop(1, 'rgba(34,32,44,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function drawGround(ctx, world) {
    if (garden.naturalWidth) ctx.drawImage(garden, 0, 0, world.width, world.height);
  }

  function bush(ctx, x, y, w, h) {
    ctx.drawImage(props, 635, 665, 615, 540, x, y, w, h);
  }

  // Bake each immovable hedge once. Keep its lower edge on the collision line.
  function drawHedgeBlock(ctx, h) {
    if (!props.naturalWidth) return;
    if (!hedgeCache.has(h)) {
      const tile = document.createElement('canvas');
      tile.width = h.w + 32;
      tile.height = h.h + h.wallH + 36;
      const g = tile.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.shadowColor = '#30213880';
      g.shadowBlur = 12;
      g.shadowOffsetY = 9;
      g.fillStyle = '#285336';
      roundRectPath(g, 16, 22, h.w, h.h + h.wallH - 14, 20);
      g.fill();
      g.shadowColor = 'transparent';
      const cols = Math.ceil(h.w / 100);
      const rows = Math.ceil((h.h + h.wallH) / 62);
      const dx = h.w / cols;
      const dy = (h.h + h.wallH) / rows;
      for (let j = rows - 1; j >= 0; --j) {
        for (let i = 0; i < cols; ++i) {
          const jitter = Math.sin(j * 7 + i + h.x) * 4;
          bush(g, 9 + i * dx + jitter, 3 + j * dy, dx + 15, dy + 24);
        }
      }
      hedgeCache.set(h, tile);
    }
    ctx.drawImage(hedgeCache.get(h), h.x - 16, h.y - h.wallH - 14);
  }

  function drawFountain(ctx, f, time) {
    shadow(ctx, f.x + 7, f.y + 20, 126, 64);
    ctx.drawImage(props, 643, 0, 606, 615, f.x - 102, f.y - 121, 204, 184);
    ctx.save();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 22; ++i) {
      const phase = (time * 1.25 + i * .618) % 1;
      ctx.globalAlpha = Math.sin(phase * Math.PI);
      const x = f.x + Math.cos(i * 2.4) * 70;
      const y = f.y - 9 + Math.sin(i * 2.4) * 26 - phase * 9;
      ctx.fillRect(x - 2, y, 5, 1.2);
      ctx.fillRect(x, y - 2, 1.2, 5);
    }
    ctx.restore();
  }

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
  function drawCherryTree(ctx, t, party) {
    const size = t.y > 1750 ? 253 : 205;
    shadow(ctx, t.x + 20, t.y, size * .52, size * .21);
    ctx.save();
    if (party.some(g => Math.abs(g.x - t.x) < size / 2 && g.y < t.y + 6 && g.y > t.y - size)) {
      ctx.globalAlpha = .38;
    }
    ctx.drawImage(props, 0, 0, 633, 619, t.x - size * .46, t.y - size * .88, size, size * .93);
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

    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; ++i) {
        bush(ctx, cx + side * (108 + i * 43) - 36, archY - 49, 72, 59);
      }
    }
    ctx.drawImage(props, 0, 625, 622, 620, cx - 112, archY - 143, 224, 158);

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
    for (let i = -3; i <= 3; ++i) {
      bush(ctx, cx + i * 58 - 44, sh.y + sh.h - 23, 88, 74);
    }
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

    shadow(ctx, 3, 3, 24, 10);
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
        roundRectPath(ctx, lx - 4.5, -26 + ly * 0.4, 9, 23, 3);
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

    // 衣袖随步幅摆动，手掌和袖口共用肩关节。
    const jacket = ctx.createLinearGradient(-11, -40, 6, -21);
    jacket.addColorStop(0, '#fff3dc');
    jacket.addColorStop(.35, st.top);
    jacket.addColorStop(1, st.topDark);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 8, -36);
      ctx.rotate(-side * (.32 + stride * .32));
      ctx.fillStyle = '#ffd3af';
      ctx.strokeStyle = '#925840';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 15, 2.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = st.top;
      ctx.strokeStyle = st.topDark;
      roundRectPath(ctx, -4, -2, 8, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = st.topDark;
      ctx.fillRect(-3, 10, 6, 1.5);
      ctx.restore();
    }
    ctx.fillStyle = jacket;
    ctx.strokeStyle = st.topDark;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7, -40);
    ctx.quadraticCurveTo(-10, -38, -11, -23);
    ctx.quadraticCurveTo(0, -19, 11, -23);
    ctx.quadraticCurveTo(10, -38, 7, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (g.id === 'yiyi' && !isBack) {
      ctx.strokeStyle = '#fff4cc';
      ctx.beginPath();
      ctx.moveTo(-5,-38); ctx.lineTo(-2,-31);
      ctx.moveTo(5,-38); ctx.lineTo(2,-31);
      ctx.stroke();
      ctx.fillStyle = '#fbd95d';
      ctx.beginPath(); ctx.arc(6, -30, 2.4, 0, Math.PI * 2); ctx.fill();
    }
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

    // Feet and arms retain their individual gait. Anchor each view at the chin.
    const row = g.id === 'yigao' ? 0 : g.id === 'yiyi' ? 1 : 2;
    const col = isBack ? 2 : isSide ? 1 : 0;
    const sx = [0, 412, 837, 0, 393, 839, 0, 409, 839][row * 3 + col];
    const sw = [419, 420, 417, 389, 438, 415, 408, 421, 415][row * 3 + col];
    const sy = [0, 390, 842][row];
    const sh = [375, 450, 412][row];
    const height = [37, 46, 40][row];
    ctx.translate(0, -34);
    ctx.rotate(stride * .045);
    ctx.drawImage(heads, sx, sy, sw, sh, isSide ? -24 : -20, 2 - height, 40, height);
    ctx.restore();

    // 5. 领队头顶醒目黄色箭头 `▼`（严格对应文档与参考图 A：开局操控橙衣依高，头顶黄色箭头）
    if (isLeader) {
      const arrowY = g.y - 85 * st.scale + Math.sin(time * 6) * 3.5;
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
    drawGround,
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
