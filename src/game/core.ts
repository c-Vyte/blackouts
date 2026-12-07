import * as THREE from 'three';

export const V3 = THREE.Vector3;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const rand = (a: number, b: number): number => a + Math.random() * (b - a);
export const randi = (a: number, b: number): number => Math.floor(rand(a, b + 1));
export const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const DEG = Math.PI / 180;

export type ReticleStyle = 'cross' | 'dot' | 'circle' | 'crossdot' | 'chevron';

export const RETICLE_STYLES: readonly { id: ReticleStyle; label: string; desc: string }[] = [
  { id: 'cross', label: 'Cross', desc: '4-post tactical crosshair' },
  { id: 'dot', label: 'Dot', desc: 'Precision center pinpoint' },
  { id: 'circle', label: 'Circle', desc: 'Circular spread ring + dot' },
  { id: 'crossdot', label: 'Cross + Dot', desc: 'Crosshair with center dot' },
  { id: 'chevron', label: 'Chevron', desc: 'Crisp tactical chevron apex' },
];

export interface GameSettings {
  sens: number;
  fov: number;
  volume: number;
  quality: number; // 0: ultra-fast (0.75x PR), 1: native fast (1.0x PR), 2: sharp (up to 1.5x PR + optional AA)
  crosshair: string;
  hipReticle: ReticleStyle;
  adsReticle: ReticleStyle;
  invert: boolean;
  aimAssist: boolean;
  weaponDistance: number;
  toonStyle: boolean;
}

export const SETTINGS: GameSettings = {
  sens: 1.0,
  fov: 90,
  volume: 0.65,
  quality: 1,
  crosshair: '#ffffff',
  hipReticle: 'crossdot',
  adsReticle: 'dot',
  invert: false,
  aimAssist: true,
  weaponDistance: 0.82,
  toonStyle: false,
};

export const CFG = {
  gravity: -24,
  jumpVel: 7.8,
  walkSpeed: 5.6,
  sprintSpeed: 8.2,
  adsSpeedFactor: 0.62,
  crouchSpeed: 2.8,
  slideDuration: 0.64,
  slideStartSpeed: 9.2,
  slideEndSpeed: 3.0,
  eyeHeight: 1.68,
  crouchEye: 1.12,
  playerRadius: 0.42,
  stepHeight: 0.55,
  hpMax: 100,
  armorMax: 100,
  regenDelay: 2.8,
  regenRate: 28,
  respawnTime: 1.4,
  deployAltitude: 14,
  deploySpeed: 12.5,
  deploySteerSpeed: 8.5,
  brDeployAltitude: 115,
  brDeploySpeed: 18,
  brDeploySteerSpeed: 38,
  deployProtect: 2.2,
  respawnProtect: 1.2,
  matchTime: 480,
  scoreLimit: 75,
  friendlyFire: false,
  botHp: 100,
};

export const TEAM = {
  BLUE: 0,
  RED: 1,
} as const;

export const TEAM_COLOR: Record<number, number> = {
  0: 0x38b4ff,
  1: 0xff5a48,
};

// Pre-allocated scratch vectors for zero-GC per-frame math
export const SCRATCH = {
  v0: new THREE.Vector3(),
  v1: new THREE.Vector3(),
  v2: new THREE.Vector3(),
  v3: new THREE.Vector3(),
  v4: new THREE.Vector3(),
  v5: new THREE.Vector3(),
  v6: new THREE.Vector3(),
  v7: new THREE.Vector3(),
  v8: new THREE.Vector3(),
  v9: new THREE.Vector3(),
  c0: new THREE.Color(),
};

/* ------------------------------------------------------------
   ULTRA-MINIMAL UNLIT VERTEX-SHADED GEOMETRY HELPERS
   ------------------------------------------------------------ */
export const UNLIT_VERTEX_MAT = new THREE.MeshBasicMaterial({
  vertexColors: true,
});

UNLIT_VERTEX_MAT.onBeforeCompile = (shader) => {
  shader.uniforms.uToon = { value: SETTINGS.toonStyle ? 1.0 : 0.0 };
  (UNLIT_VERTEX_MAT as any).userData.shader = shader;
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
uniform float uToon;

vec3 coreToonHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 coreToonRgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
if (uToon > 0.5) {
  vec3 hsv = coreToonHsv(diffuseColor.rgb);
  hsv.y = min(1.0, hsv.y * 1.35 + 0.12);
  hsv.z = floor(hsv.z * 4.0 + 0.5) / 4.0 * 1.15;
  diffuseColor.rgb = coreToonRgb(hsv);
}`
    );
};

export function updateUnlitVertexMatToon(toon: boolean): void {
  const s = (UNLIT_VERTEX_MAT as any).userData?.shader;
  if (s?.uniforms?.uToon) {
    s.uniforms.uToon.value = toon ? 1.0 : 0.0;
  }
}

export const UNLIT_SIDE_BRIGHTNESS = {
  top: 1.0,
  x: 0.85,
  z: 0.72,
  bottom: 0.55,
};

/**
 * Builds a BoxGeometry with baked directional luminance in vertex colors so
 * unlit MeshBasicMaterial retains crisp 3D depth, edges, and doorways.
 */
export function makeShadedBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  colorHex: number,
  rotY = 0
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (rotY !== 0) geo.rotateY(rotY);
  geo.translate(cx, cy, cz);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const base = SCRATCH.c0.setHex(colorHex);
  const r = base.r;
  const g = base.g;
  const b = base.b;

  for (let i = 0; i < count; i++) {
    const ny = norm.getY(i);
    const nx = Math.abs(norm.getX(i));
    let shade = UNLIT_SIDE_BRIGHTNESS.z;
    if (ny > 0.5) shade = UNLIT_SIDE_BRIGHTNESS.top;
    else if (ny < -0.5) shade = UNLIT_SIDE_BRIGHTNESS.bottom;
    else if (nx > 0.5) shade = UNLIT_SIDE_BRIGHTNESS.x;

    const i3 = i * 3;
    colors[i3] = r * shade;
    colors[i3 + 1] = g * shade;
    colors[i3 + 2] = b * shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/**
 * Builds a low-poly CylinderGeometry with baked vertex shading.
 */
export function makeShadedCylinder(
  cx: number,
  cy: number,
  cz: number,
  rTop: number,
  rBot: number,
  h: number,
  segments: number,
  colorHex: number,
  rotX = 0,
  rotZ = 0
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, segments);
  if (rotX !== 0) geo.rotateX(rotX);
  if (rotZ !== 0) geo.rotateZ(rotZ);
  geo.translate(cx, cy, cz);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const colors = new Float32Array(count * 3);
  const base = SCRATCH.c0.setHex(colorHex);
  const r = base.r;
  const g = base.g;
  const b = base.b;

  for (let i = 0; i < count; i++) {
    const ny = norm.getY(i);
    const nx = Math.abs(norm.getX(i));
    let shade = 0.78 + nx * 0.12;
    if (ny > 0.5) shade = UNLIT_SIDE_BRIGHTNESS.top;
    else if (ny < -0.5) shade = UNLIT_SIDE_BRIGHTNESS.bottom;

    const i3 = i * 3;
    colors[i3] = r * shade;
    colors[i3 + 1] = g * shade;
    colors[i3 + 2] = b * shade;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/* ------------------------------------------------------------
   WEB AUDIO SYNTHESIZER (zero external assets)
   ------------------------------------------------------------ */
export const Audio2 = (() => {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let comp: DynamicsCompressorNode | null = null;

  function init(): void {
    if (ctx) return;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 8;
    master = ctx.createGain();
    master.gain.value = SETTINGS.volume;
    master.connect(comp);
    comp.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 1.2);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function resume(): void {
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  function setVolume(v: number): void {
    if (master) master.gain.value = v;
  }

  function noise(
    dur: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    gain: number,
    delay = 0
  ): void {
    if (!ctx || !master || !noiseBuf) return;
    const t0 = ctx.currentTime + delay;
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
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function tone(
    freq: number,
    dur: number,
    gain: number,
    type: OscillatorType = 'sine',
    delay = 0,
    freqEnd?: number
  ): void {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  const shots: Record<string, () => void> = {
    ar: () => {
      noise(0.2, 'bandpass', 1600, 0.8, 0.95);
      noise(0.14, 'lowpass', 380, 1, 0.85);
      noise(0.05, 'highpass', 3200, 1.2, 0.5);
      tone(130, 0.14, 0.3, 'sawtooth', 0, 45);
    },
    smg: () => {
      noise(0.14, 'bandpass', 2200, 1.0, 0.75);
      noise(0.09, 'lowpass', 480, 1, 0.65);
      noise(0.04, 'highpass', 3800, 1.3, 0.45);
      tone(190, 0.1, 0.22, 'square', 0, 75);
    },
    shotgun: () => {
      noise(0.4, 'lowpass', 950, 0.6, 1.1);
      noise(0.26, 'bandpass', 520, 0.7, 0.8);
      noise(0.08, 'highpass', 2400, 1.0, 0.6);
      tone(75, 0.3, 0.5, 'sawtooth', 0, 30);
    },
    sniper: () => {
      noise(0.5, 'bandpass', 1200, 0.7, 1.2);
      noise(0.35, 'lowpass', 340, 1.1, 1.0);
      noise(0.1, 'highpass', 3000, 1.4, 0.7);
      tone(90, 0.38, 0.6, 'sawtooth', 0, 25);
    },
    pistol: () => {
      noise(0.16, 'bandpass', 1900, 0.9, 0.75);
      noise(0.11, 'lowpass', 450, 1, 0.65);
      noise(0.04, 'highpass', 3400, 1.2, 0.4);
      tone(160, 0.1, 0.25, 'triangle', 0, 55);
    },
    lmg: () => {
      noise(0.22, 'bandpass', 1400, 0.8, 1.0);
      noise(0.16, 'lowpass', 350, 1, 0.9);
      noise(0.06, 'highpass', 2800, 1.1, 0.55);
      tone(100, 0.16, 0.35, 'sawtooth', 0, 40);
    },
    dmr: () => {
      noise(0.3, 'bandpass', 1400, 0.8, 0.95);
      noise(0.2, 'lowpass', 400, 1, 0.85);
      noise(0.07, 'highpass', 3000, 1.2, 0.5);
      tone(115, 0.2, 0.4, 'sawtooth', 0, 35);
    },
    burst: () => {
      noise(0.15, 'bandpass', 1800, 0.9, 0.8);
      noise(0.1, 'lowpass', 420, 1, 0.7);
      noise(0.04, 'highpass', 3500, 1.2, 0.45);
      tone(150, 0.1, 0.25, 'triangle', 0, 60);
    },
    revolver: () => {
      noise(0.35, 'bandpass', 1050, 0.7, 1.1);
      noise(0.24, 'lowpass', 380, 1, 0.9);
      noise(0.08, 'highpass', 2800, 1.2, 0.6);
      tone(85, 0.25, 0.48, 'sawtooth', 0, 32);
    },
    supp: () => {
      noise(0.09, 'bandpass', 2800, 1.3, 0.22);
      noise(0.05, 'highpass', 4200, 1.5, 0.15);
      tone(220, 0.05, 0.07, 'triangle', 0, 100);
    },
  };

  return {
    init,
    resume,
    setVolume,
    shoot(kind: string) {
      if (!ctx) return;
      (shots[kind] || shots.ar)();
    },
    reloadStart() {
      if (!ctx) return;
      noise(0.06, 'highpass', 2600, 1, 0.25);
      tone(760, 0.05, 0.1, 'square', 0.02);
    },
    reloadMagOut() {
      if (!ctx) return;
      noise(0.08, 'bandpass', 1400, 1.1, 0.24);
      tone(340, 0.06, 0.09, 'triangle', 0, 190);
    },
    reloadMagIn() {
      if (!ctx) return;
      noise(0.06, 'bandpass', 1800, 1.3, 0.32);
      tone(220, 0.06, 0.14, 'triangle', 0, 480);
      tone(580, 0.04, 0.09, 'square', 0.035);
    },
    reloadEnd() {
      if (!ctx) return;
      noise(0.07, 'highpass', 2100, 1, 0.3);
      tone(420, 0.07, 0.13, 'square');
      tone(620, 0.05, 0.1, 'square', 0.06);
    },
    hitmark() {
      if (!ctx) return;
      tone(1350, 0.06, 0.2, 'square');
      tone(900, 0.05, 0.12, 'square', 0.03);
    },
    headshot() {
      if (!ctx) return;
      tone(1800, 0.05, 0.2, 'square');
      tone(2400, 0.09, 0.18, 'square', 0.04);
    },
    kill() {
      if (!ctx) return;
      tone(880, 0.09, 0.2, 'triangle');
      tone(1320, 0.13, 0.18, 'triangle', 0.07);
    },
    hurt() {
      if (!ctx) return;
      noise(0.2, 'lowpass', 320, 1, 0.55);
      tone(70, 0.16, 0.3, 'sine', 0, 45);
    },
    footstep(run: boolean) {
      if (!ctx) return;
      noise(0.055, 'bandpass', run ? 520 : 380, 1.2, run ? 0.13 : 0.08);
    },
    climbGrab() {
      if (!ctx) return;
      noise(0.085, 'bandpass', 680, 0.9, 0.2);
      tone(140, 0.07, 0.16, 'triangle', 0, 95);
    },
    climbUp() {
      if (!ctx) return;
      noise(0.09, 'lowpass', 480, 0.8, 0.18);
      tone(190, 0.08, 0.14, 'sine', 0.02, 260);
    },
    impact() {
      if (!ctx) return;
      noise(0.05, 'bandpass', 3200, 1.3, 0.11);
    },
    explosion() {
      if (!ctx) return;
      noise(0.9, 'lowpass', 260, 0.6, 0.95);
      noise(0.4, 'bandpass', 900, 0.5, 0.5);
      tone(58, 0.8, 0.5, 'sawtooth', 0, 22);
    },
    uav() {
      if (!ctx) return;
      tone(660, 0.12, 0.16, 'sine');
      tone(990, 0.18, 0.14, 'sine', 0.12);
    },
    empty() {
      if (!ctx) return;
      tone(300, 0.05, 0.12, 'square');
    },
    swap() {
      if (!ctx) return;
      noise(0.05, 'highpass', 2400, 1, 0.16);
      tone(520, 0.06, 0.08, 'square', 0.02);
    },
    pickup() {
      if (!ctx) return;
      noise(0.04, 'highpass', 1800, 1, 0.14);
      tone(740, 0.06, 0.16, 'triangle');
      tone(1110, 0.08, 0.14, 'triangle', 0.055);
    },
    spawn() {
      if (!ctx) return;
      tone(420, 0.1, 0.12, 'sine', 0, 620);
    },
    win() {
      if (!ctx) return;
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 0.18, 'triangle', i * 0.13));
    },
    lose() {
      if (!ctx) return;
      [523, 415, 330, 262].forEach((f, i) => tone(f, 0.34, 0.18, 'triangle', i * 0.14));
    },
  };
})();
