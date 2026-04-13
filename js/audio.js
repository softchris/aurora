/* Aurora-7 Audio */
const Audio = (() => {
  let ctx, master, muted = false, ready = false;
  function init() {
    if (ready) return;
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.25; master.connect(ctx.destination); ready = true; } catch(e) {}
  }
  function tone(freq, dur, type, vol, delay) {
    if (!ready || muted) return;
    const now = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g); g.connect(master); o.start(now); o.stop(now + dur);
  }
  function playMatch(combo) {
    const base = [523, 587, 659, 784, 880];
    const f = base[Math.min(combo, base.length - 1)];
    tone(f, 0.3, 'sine', 0.12); tone(f * 1.5, 0.2, 'sine', 0.06, 0.05);
  }
  function playSwap() { tone(440, 0.08, 'sine', 0.06); tone(660, 0.08, 'sine', 0.06, 0.04); }
  function playBad() { tone(150, 0.2, 'sawtooth', 0.08); }
  function playSpecial() { tone(880, 0.15, 'sine', 0.1); tone(1100, 0.15, 'sine', 0.08, 0.08); tone(1320, 0.3, 'sine', 0.1, 0.16); }
  function playWin() {
    [523, 659, 784, 1047].forEach((f, i) => { tone(f, 0.6, 'sine', 0.1, i * 0.12); });
  }
  function playFail() { tone(200, 0.4, 'sawtooth', 0.08); tone(150, 0.5, 'sawtooth', 0.06, 0.2); }
  function startDrone() {
    if (!ready) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = 55; g.gain.value = 0.04;
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 0.12; lg.gain.value = 3;
    lfo.connect(lg); lg.connect(o.frequency); o.connect(g); g.connect(master); o.start(); lfo.start();
  }
  function toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.25; return muted; }
  return { init, playMatch, playSwap, playBad, playSpecial, playWin, playFail, startDrone, toggleMute, isMuted: () => muted };
})();
