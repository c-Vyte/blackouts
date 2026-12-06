/* ============================================================
   OPERATION BLACKOUT — single-file browser FPS
   Engine: three.js (inlined)  |  Audio: WebAudio synthesis
   ============================================================ */
'use strict';

const V3 = THREE.Vector3;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - (1 - t) * (1 - t);
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const DEG = Math.PI / 180;

const SETTINGS = {
  sens: 1.0,
  fov: 88,
  volume: 0.65,
  shadows: true,
  quality: 1,          // 0 low, 1 medium, 2 high
  crosshair: '#8ef7c9',
  bob: true,
  invert: false,
  aimAssist: true   // gamepad-only: slows turning and nudges the reticle onto nearby enemies
};

const CFG = {
  gravity: -24,
  jumpVel: 7.6,
  walkSpeed: 5.4,
  sprintSpeed: 7.9,
  adsSpeedFactor: 0.52,
  crouchSpeed: 2.5,
  eyeHeight: 1.68,
  crouchEye: 1.12,
  playerRadius: 0.42,
  stepHeight: 0.55,
  hpMax: 100,
  regenDelay: 4.2,
  regenRate: 22,
  respawnTime: 3.4,
  matchTime: 480,
  scoreLimit: 75,
  friendlyFire: false,
  botHp: 100
};

const TEAM = {
  BLUE: 0,
  RED: 1
};
const TEAM_COLOR = { 0: 0x38b4ff, 1: 0xff5a48 };

/* ------------------------------------------------------------
   AUDIO — everything is synthesized at runtime
   ------------------------------------------------------------ */
const Audio2 = (() => {
  let ctx = null, master = null, noiseBuf = null, comp = null;

  function init() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 8;
    master = ctx.createGain();
    master.gain.value = SETTINGS.volume;
    master.connect(comp);
    comp.connect(ctx.destination);
    // white noise buffer
    const len = Math.floor(ctx.sampleRate * 1.2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); }
  function setVolume(v) { if (master) master.gain.value = v; }

  function noise(dur, filterType, freq, q, gain, decay, delay) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
    if (decay) { /* reserved */ }
  }

  function tone(freq, dur, gain, type, delay, freqEnd) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  const shots = {
    ar:     () => { noise(0.16, 'bandpass', 1750, 0.9, 0.85, 1); noise(0.10, 'lowpass', 420, 1, 0.7); tone(150, 0.10, 0.25, 'triangle', 0, 60); },
    smg:    () => { noise(0.10, 'bandpass', 2300, 1.1, 0.62, 1); noise(0.07, 'lowpass', 520, 1, 0.5); tone(220, 0.06, 0.16, 'square', 0, 90); },
    shotgun:() => { noise(0.34, 'lowpass', 1100, 0.7, 1.0, 1); noise(0.22, 'bandpass', 600, 0.6, 0.6); tone(90, 0.24, 0.4, 'triangle', 0, 40); },
    sniper: () => { noise(0.42, 'bandpass', 1400, 0.8, 1.0); noise(0.3, 'lowpass', 500, 1, 0.8); tone(110, 0.3, 0.5, 'sawtooth', 0, 38); },
    pistol: () => { noise(0.12, 'bandpass', 2000, 1, 0.6); tone(180, 0.08, 0.2, 'square', 0, 70); },
    lmg:    () => { noise(0.17, 'bandpass', 1500, 0.8, 0.9); noise(0.12, 'lowpass', 380, 1, 0.8); tone(120, 0.12, 0.3, 'triangle', 0, 50); },
    dmr:    () => { noise(0.26, 'bandpass', 1500, 0.8, 0.9); noise(0.18, 'lowpass', 460, 1, 0.7); tone(130, 0.18, 0.35, 'sawtooth', 0, 48); },
    burst:  () => { noise(0.12, 'bandpass', 2000, 1, 0.7); noise(0.08, 'lowpass', 450, 1, 0.55); tone(170, 0.08, 0.22, 'triangle', 0, 70); },
    revolver:() => { noise(0.3, 'bandpass', 1100, 0.7, 1.0); noise(0.2, 'lowpass', 400, 1, 0.8); tone(95, 0.2, 0.42, 'sawtooth', 0, 40); },
    supp:   () => { noise(0.07, 'bandpass', 2600, 1.2, 0.16); tone(240, 0.04, 0.05, 'square', 0, 120); }
  };

  return {
    init, resume, setVolume,
    shoot(kind) { if (!ctx) return; (shots[kind] || shots.ar)(); },
    reloadStart() { if (!ctx) return; noise(0.06, 'highpass', 2600, 1, 0.25); tone(760, 0.05, 0.10, 'square', 0.02); },
    reloadEnd() { if (!ctx) return; noise(0.07, 'highpass', 2100, 1, 0.3); tone(420, 0.07, 0.13, 'square'); tone(620, 0.05, 0.10, 'square', 0.06); },
    hitmark() { if (!ctx) return; tone(1350, 0.06, 0.2, 'square'); tone(900, 0.05, 0.12, 'square', 0.03); },
    headshot() { if (!ctx) return; tone(1800, 0.05, 0.2, 'square'); tone(2400, 0.09, 0.18, 'square', 0.04); },
    kill() { if (!ctx) return; tone(880, 0.09, 0.2, 'triangle'); tone(1320, 0.13, 0.18, 'triangle', 0.07); },
    hurt() { if (!ctx) return; noise(0.20, 'lowpass', 320, 1, 0.55); tone(70, 0.16, 0.3, 'sine', 0, 45); },
    footstep(run) { if (!ctx) return; noise(0.055, 'bandpass', run ? 520 : 380, 1.2, run ? 0.13 : 0.08); },
    impact() { if (!ctx) return; noise(0.05, 'bandpass', 3200, 1.3, 0.11); },
    explosion() { if (!ctx) return; noise(0.9, 'lowpass', 260, 0.6, 0.95); noise(0.4, 'bandpass', 900, 0.5, 0.5); tone(58, 0.8, 0.5, 'sawtooth', 0, 22); },
    uav() { if (!ctx) return; tone(660, 0.12, 0.16, 'sine'); tone(990, 0.18, 0.14, 'sine', 0.12); },
    empty() { if (!ctx) return; tone(300, 0.05, 0.12, 'square'); },
    swap() { if (!ctx) return; noise(0.05, 'highpass', 2400, 1, 0.16); tone(520, 0.06, 0.08, 'square', 0.02); },
    spawn() { if (!ctx) return; tone(420, 0.1, 0.12, 'sine', 0, 620); },
    win() { if (!ctx) return; [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 0.18, 'triangle', i * 0.13)); },
    lose() { if (!ctx) return; [523, 415, 330, 262].forEach((f, i) => tone(f, 0.34, 0.18, 'triangle', i * 0.14)); },
    sniperBolt() { if (!ctx) return; noise(0.06, 'highpass', 2400, 1, 0.2); tone(680, 0.06, 0.1, 'square', 0.05); }
  };
})();
