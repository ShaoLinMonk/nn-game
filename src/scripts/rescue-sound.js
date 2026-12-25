(() => {
  const button = document.getElementById('soundToggle');
  const music = new Audio();
  music.preload = 'none';
  music.src = 'assets/rescue/garden.mp3';
  music.loop = true;
  music.volume = .22;
  let context, muted = false, started = false;
  try { muted = localStorage.getItem('nn_rescue_mute') === '1'; } catch {}
  function refresh() {
    button.setAttribute('aria-pressed', String(!muted));
    button.title = muted ? '开启声音' : '关闭声音';
    button.textContent = muted ? '静音' : '声音';
  }
  function start() {
    if (muted || document.hidden) return;
    started = true;
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if (!context && AudioEngine) context = new AudioEngine();
    if (context?.state === 'suspended') context.resume().catch(() => {});
    if (music.paused) music.play().catch(() => {});
  }
  function unlock(event) {
    if (!started && !button.contains(event.target)) start();
  }
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  button.addEventListener('click', () => {
    muted = !muted;
    try { localStorage.setItem('nn_rescue_mute', muted ? '1' : '0'); } catch {}
    if (muted) music.pause();
    else start();
    refresh();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) music.pause();
    else if (started) start();
  });
  refresh();

  // Short pitch sweeps for game events. Each source stops after its envelope.
  const effects = {
    step: [145, 48, .065, .028], hit: [270, 70, .28, .07],
    gem: [1200, 1850, .18, .05], key: [720, 1550, .32, .06],
    gate: [165, 335, .25, .05], rabbit: [650, 990, .16, .055],
    home: [490, 980, .44, .06], win: [380, 1520, .75, .07],
    skill: [310, 1230, .38, .04], alert: [540, 290, .23, .07]
  };
  function play(event) {
    if (muted || document.hidden || context?.state !== 'running' || !effects[event]) return;
    const [from, to, duration, level] = effects[event];
    const now = context.currentTime;
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = ['step','gate','alert'].includes(event) ? 'triangle' : 'sine';
    source.frequency.setValueAtTime(from, now);
    source.frequency.exponentialRampToValueAtTime(to, now + duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + .009);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    source.connect(gain).connect(context.destination);
    source.start(now);
    source.stop(now + duration);
  }
  window.RescueSound = { play };
})();
