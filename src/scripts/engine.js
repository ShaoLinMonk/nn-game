(function () {
  const PROGRESS_KEY = 'nn_game_progress_v1';
  const VOICE_KEY = 'nn_game_voice_v1';

  const NAMES = { yigao: '希林娜依高', yiyi: '希林娜依依', secretary: '秘书' };
  const FACES = {
    yigao: 'assets/common/avatars/yigao_face.png',
    yiyi: 'assets/common/avatars/yiyi_face.png',
    secretary: 'assets/common/avatars/secretary_face.png'
  };
  const SUNFLOWER =
    '<svg viewBox="0 0 32 32" aria-hidden="true">' +
    '<g fill="#f2c14e" stroke="#c9972f" stroke-width="1">' +
    '<ellipse cx="16" cy="6" rx="2.8" ry="5"/><ellipse cx="16" cy="26" rx="2.8" ry="5"/>' +
    '<ellipse cx="6" cy="16" rx="5" ry="2.8"/><ellipse cx="26" cy="16" rx="5" ry="2.8"/>' +
    '<ellipse cx="9" cy="9" rx="3" ry="4.5" transform="rotate(-45 9 9)"/>' +
    '<ellipse cx="23" cy="9" rx="3" ry="4.5" transform="rotate(45 23 9)"/>' +
    '<ellipse cx="9" cy="23" rx="3" ry="4.5" transform="rotate(45 9 23)"/>' +
    '<ellipse cx="23" cy="23" rx="3" ry="4.5" transform="rotate(-45 23 23)"/></g>' +
    '<circle cx="16" cy="16" r="6" fill="#7a5536" stroke="#5c3d24" stroke-width="1"/></svg>';

  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJSON(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function getProgress() {
    return readJSON(PROGRESS_KEY, { badges: {} });
  }

  function recordBadge(levelId, badgeMeta) {
    const p = getProgress();
    p.badges = p.badges || {};
    p.badges[levelId] = Object.assign({ unlockedAt: Date.now() }, badgeMeta);
    writeJSON(PROGRESS_KEY, p);
  }

  function createGame(cfg) {
    const SAVE_KEY = 'nn_game_level_' + cfg.id + '_v1';
    const totalSteps = cfg.steps.length;
    const skills = {
      yigao: [{ id: 'observe', icon: 'assets/common/props/magnifier.png', name: '黄铜放大镜', desc: cfg.observeDesc || '细看刻痕与暗纹' }],
      yiyi: [{ id: 'sunflower', icon: SUNFLOWER, name: '向日葵 · 够高处', desc: cfg.yiyiDesc || '收起花茎取高处物件', passive: true }],
      secretary: [{ id: 'journal', icon: 'assets/common/props/journal.png', name: '春季手账', desc: cfg.journalDesc || '拼合线索 · 查记录' }]
    };

    let s = null;
    let glowTarget = null;
    let glowTimer = null;
    let idleTimer = null;
    let lensTimer = null;
    let dropQueue = [];
    let dropActive = false;
    let introIdx = -1;
    let voiceOn = readJSON(VOICE_KEY, false) === true;

    const $ = (id) => document.getElementById(id);

    function speakText(who, text) {
      if (!voiceOn || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(NAMES[who] + '说：' + text);
        u.lang = 'zh-CN';
        u.rate = 1.0;
        u.pitch = who === 'yigao' ? 1.15 : who === 'yiyi' ? 1.05 : 0.98;
        window.speechSynthesis.speak(u);
      } catch (_) {}
    }

    function updateVoiceBtn() {
      const btn = $('voiceBtn');
      if (!btn) return;
      btn.classList.toggle('btn-on', voiceOn);
      btn.innerHTML = '<span class="ico">' + (voiceOn ? '🔊' : '🔈') + '</span>' + (voiceOn ? '朗读开' : '朗读');
    }

    function resetIdleTimer() {
      clearTimeout(idleTimer);
      if (!s || cfg.isWon(s)) return;
      // GAME_DESIGN.md 规范：卡关 90 秒无操作自动给出当前步骤一级提示
      idleTimer = setTimeout(() => {
        if (!s || cfg.isWon(s)) return;
        if ($('modal').classList.contains('show')) return;
        if (s.hintLevel === 0) {
          hint(true);
        }
      }, 90000);
    }

    function saveState() {
      if (!s) return;
      writeJSON(SAVE_KEY, {
        char: s.char,
        inv: s.inv,
        used: s.used,
        flags: s.flags,
        introDone: s.introDone,
        lastSay: s.lastSay
      });
    }

    function say(who, text, opts) {
      const sp = $('dlgSpeaker');
      sp.textContent = NAMES[who];
      sp.className = 'dlg-name ' + who;
      const line = $('dlgLine');
      line.textContent = text;
      line.style.animation = 'none';
      void line.offsetWidth;
      line.style.animation = '';
      $('dlgAvatar').src = FACES[who];
      if (s && !(opts && opts.noSave)) {
        s.lastSay = [who, text];
        saveState();
      }
      speakText(who, text);
    }

    function updateIntroBtn() {
      const btn = $('nextIntroBtn');
      const tag = $('dlgStepTag');
      if (!btn) return;
      const intro = cfg.intro || [];
      if (introIdx >= 0 && introIdx < intro.length - 1) {
        btn.style.display = '';
        btn.textContent = '下一句 ▸';
        if (tag) tag.textContent = '开场 ' + (introIdx + 1) + ' / ' + intro.length;
      } else {
        btn.style.display = 'none';
        if (tag) tag.textContent = '';
      }
    }

    function stopIntro() {
      if (introIdx >= 0) {
        introIdx = -1;
        if (s) {
          s.introDone = true;
          saveState();
        }
        updateIntroBtn();
      }
    }

    function advanceIntro() {
      const intro = cfg.intro || [];
      if (introIdx < 0 || introIdx >= intro.length - 1) {
        stopIntro();
        return;
      }
      introIdx += 1;
      const [who, line] = intro[introIdx];
      if (introIdx >= intro.length - 1 && s) {
        s.introDone = true;
      }
      say(who, line);
      updateIntroBtn();
    }

    function has(item) {
      return s.inv.includes(item);
    }

    function isUsed(item) {
      return s.used.includes(item);
    }

    function markUsed(item) {
      if (!s.used.includes(item)) {
        s.used.push(item);
        saveState();
      }
    }

    function pumpDrop() {
      if (dropActive || dropQueue.length === 0) return;
      dropActive = true;
      const item = dropQueue.shift();
      $('dropImg').src = cfg.icons[item] || 'assets/common/props/journal.png';
      $('dropText').textContent = '获得 · ' + item;
      const d = $('drop');
      d.classList.add('show');
      setTimeout(() => {
        d.classList.remove('show');
        setTimeout(() => {
          dropActive = false;
          pumpDrop();
        }, 220);
      }, 1600);
    }

    function add(item) {
      if (!has(item)) {
        s.inv.push(item);
        saveState();
        dropQueue.push(item);
        pumpDrop();
      }
    }

    function showLens(title, text) {
      $('lensTitle').textContent = title;
      $('lensText').textContent = text;
      $('lensCard').classList.add('show');
      clearTimeout(lensTimer);
      lensTimer = setTimeout(hideLens, 6500);
    }

    function hideLens() {
      $('lensCard').classList.remove('show');
      clearTimeout(lensTimer);
    }

    function clearGlow() {
      glowTarget = null;
      clearTimeout(glowTimer);
      document.querySelectorAll('.glow').forEach((e) => e.classList.remove('glow'));
    }

    function setGlow(target) {
      clearGlow();
      if (!target) return;
      glowTarget = target;
      applyGlowDOM();
      glowTimer = setTimeout(() => {
        glowTarget = null;
        document.querySelectorAll('.glow').forEach((e) => e.classList.remove('glow'));
      }, 5000);
    }

    function applyGlowDOM() {
      document.querySelectorAll('.glow').forEach((e) => e.classList.remove('glow'));
      if (!glowTarget) return;
      let sel = '';
      if (glowTarget.type === 'hot') sel = '[data-h="' + glowTarget.id + '"]';
      else if (glowTarget.type === 'skill') sel = '[data-skill="' + glowTarget.id + '"]';
      else if (glowTarget.type === 'item') sel = '[data-item="' + glowTarget.id + '"]';
      else if (glowTarget.type === 'char') sel = '.charbtn[data-c="' + glowTarget.id + '"]';
      if (!sel) return;
      const el = document.querySelector(sel);
      if (el) el.classList.add('glow');
    }

    function render() {
      document.querySelectorAll('.charbtn').forEach((b) => b.classList.toggle('active', b.dataset.c === s.char));
      const onObserve = s.observe && s.char === 'yigao';
      $('stageInner').classList.toggle('observe-on', onObserve);
      $('sceneTip').textContent = onObserve ? '观察中 · 点金色微光处或道具细看' : '点一点场景中可疑的地方';
      if (!onObserve) hideLens();

      $('stateFace').src = FACES[s.char];
      $('stateName').textContent = NAMES[s.char];
      $('stateTag').textContent =
        s.char === 'yigao' ? (s.observe ? '放大镜 · 观察中' : '放大镜 · 待命') :
        s.char === 'yiyi' ? '够高处 · 待命' : '春季手账';
      $('statePill').classList.toggle('observe', onObserve);

      const sparkItems = (onObserve && cfg.getObserveSparkItems) ? cfg.getObserveSparkItems(s) : [];

      ['yigao', 'yiyi', 'secretary'].forEach((c) => {
        const skHtml = skills[c].map((k) => {
          const on = k.id === 'observe' && s.observe;
          const nm = k.name + (k.passive ? '（自动）' : '');
          return (
            '<button class="kchip skill' + (k.passive ? ' passive' : '') + (on ? ' on' : '') +
            '" data-skill="' + k.id + '" data-name="' + nm + '" aria-label="' + k.name + '：' + k.desc + '">' +
            '<span class="kbadge">技</span>' +
            (k.icon.startsWith('<svg') ? k.icon : '<img src="' + k.icon + '" alt="">') +
            '</button>'
          );
        }).join('');

        // 未使用的道具排在前面，已使用的带 ✓ 置后
        const owned = s.inv.filter((x) => (cfg.owner[x] || 'yigao') === c);
        owned.sort((a, b) => Number(isUsed(a)) - Number(isUsed(b)));
        const itHtml = owned.map((x) => {
          const used = isUsed(x);
          const spk = sparkItems.includes(x);
          const label = used ? x + '（已用）' : (spk ? x + '（点我细看）' : x);
          return (
            '<button class="kchip item' + (used ? ' used' : '') + (spk ? ' spark' : '') +
            '" data-item="' + x + '" data-name="' + label + '" aria-label="' + label + '">' +
            '<span class="kbadge">' + (used ? '✓' : '物') + '</span>' +
            '<img src="' + (cfg.icons[x] || 'assets/common/props/journal.png') + '" alt="">' +
            '</button>'
          );
        }).join('');

        $('kit-' + c).innerHTML = skHtml + '<span class="kdiv"></span>' + (itHtml || '<span class="kempty">暂无道具</span>');
      });

      // 进度条与点数
      const doneArr = cfg.steps.map((_, idx) => cfg.isStepDone(s, idx));
      let curIdx = doneArr.findIndex((d) => !d);
      if (curIdx === -1) curIdx = totalSteps;
      const foundCount = doneArr.filter(Boolean).length;

      $('steps').innerHTML = cfg.steps.map((name, i) =>
        '<div class="rail-node ' + (doneArr[i] ? 'done' : curIdx === i ? 'now' : '') + '">' +
        '<span class="rail-dot">' + (doneArr[i] ? '✓' : i + 1) + '</span>' +
        '<span class="rail-label">' + name + '</span></div>'
      ).join('');

      $('meter').innerHTML = Array.from({ length: totalSteps }, (_, i) =>
        '<i class="' + (i < foundCount ? 'on' : '') + '"></i>'
      ).join('');
      $('meterText').textContent = '线索 ' + foundCount + ' / ' + totalSteps;

      document.querySelectorAll('#hintLevel i').forEach((e, i) => e.classList.toggle('on', i < s.hintLevel));

      if (cfg.onRender) cfg.onRender(s, onObserve);
      applyGlowDOM();
      saveState();
    }

    function currentStepNumber() {
      for (let i = 0; i < totalSteps; i++) {
        if (!cfg.isStepDone(s, i)) return i + 1;
      }
      return totalSteps;
    }

    function hint(isAuto) {
      stopIntro();
      const cur = currentStepNumber();
      if (cfg.isWon(s)) {
        say('secretary', '这间屋子的门已经打开啦，随时可以前往下一处或重玩一次～');
        return;
      }
      s.hintLevel = isAuto ? 1 : Math.min(s.hintLevel + 1, 3);
      const res = cfg.getHint(s, cur, s.hintLevel);
      const prefix = isAuto ? '（看大家想了一会儿，秘书轻轻翻开手账）' : '';
      say('secretary', prefix + res.text);
      if (s.hintLevel === 3 && res.target) {
        setGlow(res.target);
      } else {
        clearGlow();
      }
      render();
      resetIdleTimer();
    }

    function switchChar(c, silent) {
      stopIntro();
      s.char = c;
      s.hintLevel = 0;
      s.observe = false;
      clearGlow();
      if (!silent) {
        const lines = cfg.switchLines || {
          yigao: '我来看看有什么小细节～',
          yiyi: '高处交给我吧！',
          secretary: '我翻到春季粉色书签页了，需要提示随时叫我。'
        };
        say(c, lines[c]);
      }
      render();
    }

    function toggleObserve() {
      stopIntro();
      if (s.char !== 'yigao') {
        s.char = 'yigao';
        s.hintLevel = 0;
      }
      s.observe = !s.observe;
      clearGlow();
      render();
      say('yigao', s.observe ? '举起放大镜～金色的微光处，就是值得细看的地方。' : '先把放大镜收起来。');
    }

    function showModal(html) {
      $('modalBox').innerHTML = html;
      $('modal').classList.add('show');
    }

    function closeModal() {
      $('modal').classList.remove('show');
    }

    // 通用四位密码转盘弹窗（彻底修复 maxlength="1" 无法直接键入和自动跳格失效问题）
    function openDialModal(opts) {
      showModal(
        '<h3>' + opts.title + ' <span class="em">' + opts.badgeText + '</span></h3>' +
        '<p class="note">' + opts.note + '</p>' +
        '<div class="dial-wrap">' + opts.tags.map((t, i) =>
          '<div class="dial">' +
          '<button class="up" type="button" data-d="' + i + '" data-v="1" aria-label="第' + (i + 1) + '位加一">▲</button>' +
          '<input class="digit" id="d' + i + '" inputmode="numeric" value="0" aria-label="第' + (i + 1) + '位密码（' + t[0] + '）">' +
          '<button class="down" type="button" data-d="' + i + '" data-v="-1" aria-label="第' + (i + 1) + '位减一">▼</button>' +
          '<div class="color-tag" style="background:' + t[1] + '">' + t[0] + '</div></div>'
        ).join('') + '</div>' +
        '<div class="pin-box"><img src="' + opts.auxIcon + '" alt=""><span>' + opts.auxLabel + '</span>' +
        '<button class="btn' + (opts.auxInitial ? ' btn-primary' : '') + '" type="button" id="auxBtn">' +
        (opts.auxInitial ? opts.auxDoneText : opts.auxBtnText) + '</button></div>' +
        '<div class="row" style="justify-content:flex-end">' +
        '<button class="btn" type="button" id="dclose">再等等</button>' +
        '<button class="btn btn-primary" type="button" id="dok">试着开门</button></div>'
      );

      let auxReady = Boolean(opts.auxInitial);
      const digits = Array.from(document.querySelectorAll('#modalBox .digit'));

      $('auxBtn').onclick = (e) => {
        if (opts.onAuxCheck && !opts.onAuxCheck()) return;
        auxReady = !auxReady;
        e.target.textContent = auxReady ? opts.auxDoneText : opts.auxBtnText;
        e.target.className = auxReady ? 'btn btn-primary' : 'btn';
      };
      $('dclose').onclick = closeModal;

      document.querySelectorAll('#modalBox .dial .up, #modalBox .dial .down').forEach((b) => {
        b.onclick = () => {
          const inp = $('d' + b.dataset.d);
          const v = (parseInt(inp.value, 10) || 0) + parseInt(b.dataset.v, 10);
          inp.value = (v + 10) % 10;
        };
      });

      digits.forEach((el, idx) => {
        el.addEventListener('focus', () => el.select());
        el.addEventListener('click', () => el.select());
        el.addEventListener('keydown', (e) => {
          if (/^[0-9]$/.test(e.key)) {
            e.preventDefault();
            el.value = e.key;
            if (idx < digits.length - 1) digits[idx + 1].focus();
            return;
          }
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const delta = e.key === 'ArrowUp' ? 1 : -1;
            el.value = ((parseInt(el.value, 10) || 0) + delta + 10) % 10;
            return;
          }
          if (e.key === 'ArrowLeft' && idx > 0) {
            e.preventDefault();
            digits[idx - 1].focus();
          } else if (e.key === 'ArrowRight' && idx < digits.length - 1) {
            e.preventDefault();
            digits[idx + 1].focus();
          } else if (e.key === 'Backspace') {
            e.preventDefault();
            el.value = '0';
            if (idx > 0) digits[idx - 1].focus();
          } else if (e.key === 'Enter') {
            e.preventDefault();
            $('dok').click();
          }
        });
        el.addEventListener('input', () => {
          const m = el.value.match(/[0-9]/g);
          el.value = m ? m[m.length - 1] : '0';
        });
      });

      $('dok').onclick = () => {
        const code = digits.map((d) => d.value).join('');
        if (code === opts.answer && auxReady) {
          closeModal();
          opts.onSuccess();
        } else {
          say('secretary', !auxReady ? opts.missingAuxSay : opts.wrongCodeSay);
        }
      };
    }

    function init(forceReset) {
      const saved = !forceReset ? readJSON(SAVE_KEY, null) : null;
      if (saved && saved.flags) {
        s = {
          char: saved.char || 'yigao',
          observe: false,
          inv: Array.isArray(saved.inv) ? saved.inv : [],
          used: Array.isArray(saved.used) ? saved.used : [],
          hintLevel: 0,
          flags: Object.assign(cfg.initialFlags(), saved.flags),
          introDone: Boolean(saved.introDone),
          lastSay: saved.lastSay || null
        };
      } else {
        s = {
          char: 'yigao',
          observe: false,
          inv: [],
          used: [],
          hintLevel: 0,
          flags: cfg.initialFlags(),
          introDone: false,
          lastSay: null
        };
        if (forceReset) {
          try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
        }
      }

      closeModal();
      $('drop').classList.remove('show');
      dropQueue = [];
      dropActive = false;
      hideLens();
      clearGlow();
      if (cfg.onResetDOM) cfg.onResetDOM(s);

      const intro = cfg.intro || [];
      if (!s.introDone && intro.length > 0) {
        introIdx = 0;
        say(intro[0][0], intro[0][1]);
      } else {
        introIdx = -1;
        const line = s.lastSay || cfg.defaultSay;
        say(line[0], line[1], { noSave: true });
      }
      updateIntroBtn();
      updateVoiceBtn();
      render();
      resetIdleTimer();
    }

    // 绑定通用事件
    $('lensClose').addEventListener('click', hideLens);
    if ($('nextIntroBtn')) $('nextIntroBtn').addEventListener('click', advanceIntro);
    if ($('voiceBtn')) {
      $('voiceBtn').addEventListener('click', () => {
        voiceOn = !voiceOn;
        writeJSON(VOICE_KEY, voiceOn);
        updateVoiceBtn();
        if (!voiceOn && 'speechSynthesis' in window) {
          try { window.speechSynthesis.cancel(); } catch (_) {}
        } else if (voiceOn && s && s.lastSay) {
          speakText(s.lastSay[0], s.lastSay[1]);
        }
      });
    }
    if ($('labelBtn')) {
      $('labelBtn').addEventListener('click', (e) => {
        const sc = $('scene');
        const on = sc.classList.toggle('show-labels');
        e.currentTarget.classList.toggle('btn-on', on);
      });
    }

    document.querySelectorAll('.hot').forEach((el) => {
      el.addEventListener('click', () => {
        stopIntro();
        s.hintLevel = 0;
        clearGlow();
        cfg.onHotspot(el.dataset.h, false);
        resetIdleTimer();
      });
    });

    $('chars').addEventListener('click', (e) => {
      stopIntro();
      resetIdleTimer();
      const sk = e.target.closest('[data-skill]');
      if (sk) {
        if (sk.classList.contains('passive')) {
          const c = sk.closest('.charbtn').dataset.c;
          if (s.char !== c) {
            s.char = c;
            s.observe = false;
            s.hintLevel = 0;
          }
          clearGlow();
          say(c, '够高处是我的拿手本领，看到高处的东西直接点一下就好～');
          render();
          return;
        }
        if (sk.dataset.skill === 'observe') toggleObserve();
        if (sk.dataset.skill === 'journal') {
          clearGlow();
          cfg.onJournal();
        }
        return;
      }
      const it = e.target.closest('[data-item]');
      if (it) {
        const c = it.closest('.charbtn').dataset.c;
        const itemName = it.dataset.item;
        // 若当前正是依高举着放大镜细看依高自己的道具（如木盒），保持放大镜开启状态！
        if (s.char !== c) switchChar(c, true);
        clearGlow();
        cfg.onUseItem(itemName);
        return;
      }
      const cb = e.target.closest('.charbtn');
      if (cb) switchChar(cb.dataset.c, false);
    });

    ['hintBtn', 'hintBtn2', 'hintBtn3'].forEach((id) => {
      const b = $(id);
      if (b) b.addEventListener('click', () => hint(false));
    });

    $('resetBtn').addEventListener('click', () => init(true));
    $('modal').addEventListener('click', (e) => {
      if (e.target === $('modal')) closeModal();
    });

    document.addEventListener('keydown', (e) => {
      resetIdleTimer();
      if (e.key === 'Escape') {
        closeModal();
        return;
      }
      if ($('modal').classList.contains('show')) return;
      if (e.key === '1') switchChar('yigao', false);
      if (e.key === '2') switchChar('yiyi', false);
      if (e.key === '3') switchChar('secretary', false);
      if (e.key.toLowerCase() === 'h') hint(false);
    });

    // 轻量樱花装饰
    (function petals() {
      const colors = ['#f6c4c9', '#f9d9b5', '#e8d0e8'];
      for (let i = 0; i < 7; i++) {
        const d = document.createElement('div');
        d.className = 'petal';
        d.style.cssText =
          'left:' + (Math.random() * 100) + '%;width:' + (7 + Math.random() * 6) + 'px;height:' +
          (10 + Math.random() * 7) + 'px;background:' + colors[i % 3] +
          ';border-radius:80% 0 80% 0;animation-duration:' + (15 + Math.random() * 12) +
          's;animation-delay:-' + (Math.random() * 18) + 's';
        document.body.appendChild(d);
      }
    })();

    const api = {
      get state() { return s; },
      init,
      render,
      say,
      has,
      add,
      isUsed,
      markUsed,
      showLens,
      hideLens,
      switchChar,
      showModal,
      closeModal,
      openDialModal,
      recordBadge: (meta) => recordBadge(cfg.id, meta)
    };

    init(false);
    return api;
  }

  window.NNGame = {
    PROGRESS_KEY,
    getProgress,
    recordBadge,
    createGame
  };
})();
