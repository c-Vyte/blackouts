import * as THREE from 'three';
import { unzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { USDLoader } from 'three/examples/jsm/loaders/USDLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeShadedBox, makeShadedCylinder, UNLIT_VERTEX_MAT } from './core';
import { clearExplosionFX, initExplosionFX, spawnExplosionFX, updateExplosionFX } from './explosionFx';

export interface WeaponDef {
  id: string;
  name: string;
  cls: string;
  sfx: string;
  auto: boolean;
  burst?: number;
  pellets?: number;
  scope?: boolean;
  dmg: number;
  headMul: number;
  rpm: number;
  mag: number;
  reserve: number;
  reload: number;
  hipSpread: number;
  adsSpread: number;
  bloom: number;
  maxBloom: number;
  recoilV: number;
  recoilH: number;
  adsFov: number;
  range: number;
  falloff: [number, number];
  speed: number;
  tracer: number;
  adsTime: number;
  adsSens: number;
  noAtt?: string[];
  suppressed?: boolean;
  atts?: string[];
  base?: WeaponDef;
}

export const WEAPONS: Record<string, WeaponDef> = {
  ar: {
    id: 'ar',
    name: 'VK-4 VANGUARD',
    cls: 'ASSAULT RIFLE',
    sfx: 'ar',
    auto: true,
    dmg: 26,
    headMul: 2.2,
    rpm: 700,
    mag: 30,
    reserve: 180,
    reload: 2.0,
    hipSpread: 0.015,
    adsSpread: 0.0032,
    bloom: 0.0022,
    maxBloom: 0.02,
    recoilV: 0.0135,
    recoilH: 0.006,
    adsFov: 56,
    range: 60,
    falloff: [22, 55],
    speed: 1.03,
    tracer: 0x9fe8ff,
    adsTime: 0.11,
    adsSens: 0.75,
  },
  smg: {
    id: 'smg',
    name: 'HORNET-9',
    cls: 'SUBMACHINE GUN',
    sfx: 'smg',
    auto: true,
    dmg: 19,
    headMul: 2.0,
    rpm: 950,
    mag: 35,
    reserve: 210,
    reload: 1.65,
    hipSpread: 0.02,
    adsSpread: 0.0062,
    bloom: 0.0026,
    maxBloom: 0.024,
    recoilV: 0.0098,
    recoilH: 0.0075,
    adsFov: 64,
    range: 40,
    falloff: [14, 34],
    speed: 1.1,
    tracer: 0xffe08a,
    adsTime: 0.09,
    adsSens: 0.82,
  },
  shotgun: {
    id: 'shotgun',
    name: 'BREACHER-12',
    cls: 'SHOTGUN',
    sfx: 'shotgun',
    auto: false,
    dmg: 12,
    pellets: 9,
    headMul: 1.5,
    rpm: 92,
    mag: 6,
    reserve: 36,
    reload: 2.5,
    hipSpread: 0.055,
    adsSpread: 0.04,
    bloom: 0.004,
    maxBloom: 0.03,
    recoilV: 0.055,
    recoilH: 0.02,
    adsFov: 70,
    range: 22,
    falloff: [6, 18],
    speed: 1.04,
    tracer: 0xffb95e,
    adsTime: 0.13,
    adsSens: 0.9,
    noAtt: ['grip'],
  },
  sniper: {
    id: 'sniper',
    name: 'LONGBOW .50',
    cls: 'SNIPER RIFLE',
    sfx: 'sniper',
    auto: false,
    dmg: 118,
    headMul: 1.6,
    rpm: 48,
    mag: 5,
    reserve: 25,
    reload: 2.8,
    hipSpread: 0.07,
    adsSpread: 0.0004,
    bloom: 0.02,
    maxBloom: 0.07,
    recoilV: 0.06,
    recoilH: 0.012,
    adsFov: 15,
    range: 200,
    falloff: [120, 200],
    speed: 0.96,
    tracer: 0xe8f4ff,
    adsTime: 0.18,
    adsSens: 0.36,
    scope: true,
    noAtt: ['optic', 'grip'],
  },
  pistol: {
    id: 'pistol',
    name: 'M9 SIDEWINDER',
    cls: 'PISTOL',
    sfx: 'pistol',
    auto: false,
    dmg: 28,
    headMul: 2.0,
    rpm: 440,
    mag: 15,
    reserve: 90,
    reload: 1.4,
    hipSpread: 0.013,
    adsSpread: 0.004,
    bloom: 0.004,
    maxBloom: 0.02,
    recoilV: 0.016,
    recoilH: 0.008,
    adsFov: 72,
    range: 40,
    falloff: [16, 38],
    speed: 1.12,
    tracer: 0xfff0b0,
    adsTime: 0.08,
    adsSens: 0.85,
  },
  lmg: {
    id: 'lmg',
    name: 'GRIZZLY-240',
    cls: 'LIGHT MACHINE GUN',
    sfx: 'lmg',
    auto: true,
    dmg: 24,
    headMul: 2.0,
    rpm: 620,
    mag: 100,
    reserve: 200,
    reload: 4.1,
    hipSpread: 0.032,
    adsSpread: 0.0065,
    bloom: 0.0016,
    maxBloom: 0.022,
    recoilV: 0.0082,
    recoilH: 0.0085,
    adsFov: 62,
    range: 65,
    falloff: [26, 60],
    speed: 0.9,
    tracer: 0xffd27a,
    adsTime: 0.22,
    adsSens: 0.68,
  },
  dmr: {
    id: 'dmr',
    name: 'RAVEN DMR',
    cls: 'MARKSMAN RIFLE',
    sfx: 'dmr',
    auto: false,
    dmg: 54,
    headMul: 2.0,
    rpm: 260,
    mag: 12,
    reserve: 60,
    reload: 2.2,
    hipSpread: 0.045,
    adsSpread: 0.0008,
    bloom: 0.009,
    maxBloom: 0.04,
    recoilV: 0.03,
    recoilH: 0.006,
    adsFov: 26,
    range: 120,
    falloff: [60, 115],
    speed: 1.0,
    tracer: 0xcfe9ff,
    adsTime: 0.14,
    adsSens: 0.48,
    scope: true,
    noAtt: ['optic'],
  },
  burst: {
    id: 'burst',
    name: 'TRIDENT-3',
    cls: 'BURST RIFLE',
    sfx: 'burst',
    auto: false,
    burst: 3,
    dmg: 31,
    headMul: 2.1,
    rpm: 920,
    mag: 36,
    reserve: 180,
    reload: 1.9,
    hipSpread: 0.014,
    adsSpread: 0.003,
    bloom: 0.0015,
    maxBloom: 0.018,
    recoilV: 0.0095,
    recoilH: 0.005,
    adsFov: 58,
    range: 68,
    falloff: [28, 60],
    speed: 1.03,
    tracer: 0xb8ffd8,
    adsTime: 0.1,
    adsSens: 0.76,
  },
  revolver: {
    id: 'revolver',
    name: 'MAGNUM .357',
    cls: 'REVOLVER',
    sfx: 'revolver',
    auto: false,
    dmg: 64,
    headMul: 2.0,
    rpm: 155,
    mag: 6,
    reserve: 36,
    reload: 2.4,
    hipSpread: 0.012,
    adsSpread: 0.0025,
    bloom: 0.006,
    maxBloom: 0.03,
    recoilV: 0.045,
    recoilH: 0.012,
    adsFov: 68,
    range: 55,
    falloff: [22, 48],
    speed: 1.08,
    tracer: 0xffe2a8,
    adsTime: 0.08,
    adsSens: 0.85,
  },
  pp2000: {
    id: 'pp2000',
    name: 'PP-2000 PDW',
    cls: 'SUBMACHINE GUN',
    sfx: 'smg',
    auto: true,
    dmg: 22,
    headMul: 2.0,
    rpm: 760,
    mag: 30,
    reserve: 180,
    reload: 1.55,
    hipSpread: 0.016,
    adsSpread: 0.0045,
    bloom: 0.0018,
    maxBloom: 0.018,
    recoilV: 0.0085,
    recoilH: 0.0055,
    adsFov: 60,
    range: 46,
    falloff: [18, 42],
    speed: 1.11,
    tracer: 0x8ef7c9,
    adsTime: 0.085,
    adsSens: 0.84,
  },
  sks: {
    id: 'sks',
    name: 'SKS SAGE',
    cls: 'MARKSMAN RIFLE',
    sfx: 'dmr',
    auto: false,
    dmg: 44,
    headMul: 2.15,
    rpm: 360,
    mag: 20,
    reserve: 100,
    reload: 2.05,
    hipSpread: 0.026,
    adsSpread: 0.0012,
    bloom: 0.0048,
    maxBloom: 0.028,
    recoilV: 0.02,
    recoilH: 0.006,
    adsFov: 34,
    range: 105,
    falloff: [48, 95],
    speed: 1.01,
    tracer: 0xffdf9e,
    adsTime: 0.12,
    adsSens: 0.58,
    scope: true,
    noAtt: ['optic'],
  },
  aug: {
    id: 'aug',
    name: 'AUG A4',
    cls: 'ASSAULT RIFLE',
    sfx: 'ar',
    auto: true,
    dmg: 25,
    headMul: 2.2,
    rpm: 740,
    mag: 30,
    reserve: 180,
    reload: 2.05,
    hipSpread: 0.013,
    adsSpread: 0.0022,
    bloom: 0.0018,
    maxBloom: 0.017,
    recoilV: 0.0115,
    recoilH: 0.0045,
    adsFov: 52,
    range: 66,
    falloff: [26, 62],
    speed: 1.05,
    tracer: 0xa8f5ff,
    adsTime: 0.11,
    adsSens: 0.62,
    scope: true,
    noAtt: ['optic'],
  },
  honeybadger: {
    id: 'honeybadger',
    name: 'HONEY BADGER',
    cls: 'CARBINE PDW',
    sfx: 'smg',
    auto: true,
    suppressed: true,
    dmg: 24,
    headMul: 2.1,
    rpm: 820,
    mag: 30,
    reserve: 180,
    reload: 1.75,
    hipSpread: 0.015,
    adsSpread: 0.0038,
    bloom: 0.002,
    maxBloom: 0.019,
    recoilV: 0.0105,
    recoilH: 0.005,
    adsFov: 58,
    range: 52,
    falloff: [20, 46],
    speed: 1.09,
    tracer: 0xffe49e,
    adsTime: 0.09,
    adsSens: 0.8,
    noAtt: ['suppressor'],
  },
  zastava: {
    id: 'zastava',
    name: 'ZASTAVA M70',
    cls: 'ASSAULT RIFLE',
    sfx: 'ar',
    auto: true,
    dmg: 32,
    headMul: 2.25,
    rpm: 600,
    mag: 30,
    reserve: 180,
    reload: 2.15,
    hipSpread: 0.018,
    adsSpread: 0.0038,
    bloom: 0.0026,
    maxBloom: 0.024,
    recoilV: 0.0175,
    recoilH: 0.008,
    adsFov: 56,
    range: 64,
    falloff: [24, 58],
    speed: 1.0,
    tracer: 0xffb86b,
    adsTime: 0.115,
    adsSens: 0.74,
  },
  tabuk: {
    id: 'tabuk',
    name: 'TABUK SNIPER',
    cls: 'MARKSMAN RIFLE',
    sfx: 'dmr',
    auto: false,
    dmg: 62,
    headMul: 2.05,
    rpm: 210,
    mag: 10,
    reserve: 60,
    reload: 2.3,
    hipSpread: 0.05,
    adsSpread: 0.0006,
    bloom: 0.01,
    maxBloom: 0.045,
    recoilV: 0.036,
    recoilH: 0.007,
    adsFov: 24,
    range: 145,
    falloff: [72, 138],
    speed: 0.99,
    tracer: 0xffcf88,
    adsTime: 0.15,
    adsSens: 0.44,
    scope: true,
    noAtt: ['optic'],
  },
  vks: {
    id: 'vks',
    name: 'VKS VYKHLOP',
    cls: 'SNIPER RIFLE',
    sfx: 'sniper',
    auto: false,
    suppressed: true,
    dmg: 108,
    headMul: 1.75,
    rpm: 56,
    mag: 5,
    reserve: 25,
    reload: 2.75,
    hipSpread: 0.068,
    adsSpread: 0.0004,
    bloom: 0.018,
    maxBloom: 0.065,
    recoilV: 0.052,
    recoilH: 0.01,
    adsFov: 18,
    range: 185,
    falloff: [85, 165],
    speed: 0.96,
    tracer: 0xb8ecff,
    adsTime: 0.17,
    adsSens: 0.38,
    scope: true,
    noAtt: ['optic', 'suppressor'],
  },
  tacpistol: {
    id: 'tacpistol',
    name: 'TAC-PISTOL X',
    cls: 'TACTICAL PISTOL',
    sfx: 'pistol',
    auto: false,
    dmg: 38,
    headMul: 2.15,
    rpm: 380,
    mag: 20,
    reserve: 120,
    reload: 2.05,
    hipSpread: 0.012,
    adsSpread: 0.0018,
    bloom: 0.0032,
    maxBloom: 0.022,
    recoilV: 0.018,
    recoilH: 0.006,
    adsFov: 48,
    range: 72,
    falloff: [30, 68],
    speed: 1.08,
    tracer: 0xffe49c,
    adsTime: 0.1,
    adsSens: 0.72,
    noAtt: ['optic', 'grip'],
  },
};

export const PRIMARIES = [
  'ar',
  'aug',
  'zastava',
  'burst',
  'smg',
  'pp2000',
  'honeybadger',
  'tacpistol',
  'sks',
  'lmg',
  'tabuk',
  'dmr',
  'shotgun',
  'sniper',
  'vks',
] as const;
export const SECONDARIES = ['pistol', 'tacpistol', 'revolver', 'smg', 'pp2000'] as const;

export interface AttachmentDef {
  name: string;
  desc: string;
  apply: (d: WeaponDef) => void;
}

export const ATTACH: Record<string, AttachmentDef> = {
  suppressor: {
    name: 'SUPPRESSOR',
    desc: 'Quiet shots, bots hear you less. -10% damage',
    apply: (d) => {
      d.dmg *= 0.9;
      d.suppressed = true;
    },
  },
  extmag: {
    name: 'EXT MAG',
    desc: '+50% magazine. Reload is 15% slower',
    apply: (d) => {
      d.mag = Math.round(d.mag * 1.5);
      d.reload *= 1.15;
    },
  },
  grip: {
    name: 'FOREGRIP',
    desc: '-25% recoil, tighter bloom. Slightly slower aim',
    apply: (d) => {
      d.recoilV *= 0.75;
      d.recoilH *= 0.75;
      d.bloom *= 0.8;
      d.adsTime *= 1.08;
    },
  },
  optic: {
    name: 'RED DOT',
    desc: 'Faster aim, tighter ADS spread, clear sight picture',
    apply: (d) => {
      d.adsTime *= 0.88;
      d.adsSpread *= 0.85;
      d.adsFov = Math.round(d.adsFov * 0.82);
    },
  },
};

export const MAX_ATTACH = 3;

export function attachAllowed(weaponId: string, attId: string): boolean {
  const w = WEAPONS[weaponId];
  return !!w && !(w.noAtt && w.noAtt.includes(attId));
}

export function buildDef(id: string, atts?: string[]): WeaponDef {
  const base = WEAPONS[id] || WEAPONS.ar;
  const d: WeaponDef = {
    ...base,
    falloff: [base.falloff[0], base.falloff[1]],
    base,
    atts: [],
  };
  (atts || []).slice(0, MAX_ATTACH).forEach((a) => {
    if (ATTACH[a] && attachAllowed(id, a) && !d.atts!.includes(a)) {
      ATTACH[a].apply(d);
      d.atts!.push(a);
    }
  });
  d.reserve = Math.round(base.reserve * (d.mag / base.mag));
  return d;
}

const ANCH: Record<
  string,
  {
    mz: number;
    oy: number;
    oz: number;
    gy: number;
    gz: number;
    my: number;
    mzz: number;
    by: number;
    rx: number;
    ry: number;
    rz: number;
    lx: number;
    ly: number;
    lz: number;
    twoHandSidearm?: boolean;
  }
> = {
  ar: { mz: -1.22, oy: 0.105, oz: -0.46, gy: -0.09, gz: -0.7, my: -0.1, mzz: -0.36, by: 0.02, rx: 0, ry: -0.06, rz: 0.02, lx: 0, ly: -0.025, lz: -0.66 },
  smg: { mz: -0.78, oy: 0.1, oz: -0.3, gy: -0.07, gz: -0.5, my: -0.14, mzz: -0.24, by: 0.015, rx: 0, ry: -0.06, rz: 0, lx: 0, ly: -0.015, lz: -0.45 },
  shotgun: { mz: -1.03, oy: 0.115, oz: -0.4, gy: -0.06, gz: -0.74, my: -0.03, mzz: -0.6, by: 0.03, rx: 0, ry: -0.07, rz: 0.03, lx: 0, ly: -0.01, lz: -0.7 },
  sniper: { mz: -1.5, oy: 0.12, oz: -0.4, gy: -0.1, gz: -0.8, my: -0.09, mzz: -0.32, by: 0.02, rx: 0, ry: -0.05, rz: 0.06, lx: 0, ly: -0.025, lz: -0.55 },
  pistol: { mz: -0.38, oy: 0.06, oz: -0.18, gy: -0.1, gz: -0.2, my: -0.14, mzz: -0.08, by: 0.01, rx: 0, ry: -0.075, rz: -0.1, lx: -0.02, ly: -0.085, lz: -0.115, twoHandSidearm: true },
  lmg: { mz: -1.32, oy: 0.12, oz: -0.44, gy: -0.09, gz: -0.95, my: -0.15, mzz: -0.32, by: 0.02, rx: 0, ry: -0.06, rz: 0.02, lx: 0, ly: -0.02, lz: -0.82 },
  dmr: { mz: -1.4, oy: 0.1, oz: -0.5, gy: -0.08, gz: -0.8, my: -0.1, mzz: -0.34, by: 0.02, rx: 0, ry: -0.055, rz: 0.02, lx: 0, ly: -0.02, lz: -0.72 },
  burst: { mz: -0.98, oy: 0.1, oz: -0.4, gy: -0.07, gz: -0.62, my: -0.1, mzz: -0.3, by: 0.02, rx: 0, ry: -0.055, rz: 0.02, lx: 0, ly: -0.02, lz: -0.6 },
  revolver: { mz: -0.53, oy: 0.06, oz: -0.14, gy: -0.1, gz: -0.2, my: -0.08, mzz: -0.04, by: 0.025, rx: 0, ry: -0.08, rz: -0.04, lx: -0.02, ly: -0.09, lz: -0.055, twoHandSidearm: true },
  pp2000: { mz: -0.63, oy: 0.125, oz: -0.3, gy: -0.08, gz: -0.52, my: -0.12, mzz: -0.3, by: 0.075, rx: 0, ry: -0.06, rz: -0.22, lx: 0, ly: -0.02, lz: -0.5 },
  sks: { mz: -1.29, oy: 0.112, oz: -0.28, gy: -0.065, gz: -0.67, my: -0.1, mzz: -0.48, by: 0.038, rx: 0, ry: -0.075, rz: -0.17, lx: 0, ly: -0.032, lz: -0.67 },
  aug: { mz: -0.9, oy: 0.118, oz: -0.32, gy: -0.085, gz: -0.55, my: -0.15, mzz: 0.02, by: 0.035, rx: 0, ry: -0.08, rz: -0.27, lx: 0, ly: -0.03, lz: -0.55 },
  honeybadger: { mz: -0.99, oy: 0.106, oz: -0.36, gy: -0.08, gz: -0.63, my: -0.14, mzz: -0.33, by: 0.033, rx: 0, ry: -0.075, rz: -0.11, lx: 0, ly: -0.03, lz: -0.63 },
  zastava: { mz: -1.14, oy: 0.09, oz: -0.35, gy: -0.08, gz: -0.68, my: -0.15, mzz: -0.49, by: 0.027, rx: 0, ry: -0.08, rz: -0.2, lx: 0, ly: -0.02, lz: -0.68 },
  tabuk: { mz: -1.31, oy: 0.125, oz: -0.19, gy: -0.08, gz: -0.58, my: -0.12, mzz: -0.37, by: 0.025, rx: 0, ry: -0.075, rz: -0.11, lx: 0, ly: -0.025, lz: -0.58 },
  vks: { mz: -1.28, oy: 0.133, oz: -0.24, gy: -0.07, gz: -0.48, my: -0.12, mzz: 0.0, by: 0.03, rx: 0, ry: -0.09, rz: -0.26, lx: 0, ly: -0.04, lz: -0.48 },
  tacpistol: { mz: -0.78, oy: 0.118, oz: -0.21, gy: -0.055, gz: -0.45, my: -0.14, mzz: -0.24, by: 0.002, rx: 0, ry: -0.085, rz: -0.055, lx: 0, ly: -0.055, lz: -0.45 },
};

const GUN_COL = {
  body: 0x333840,
  body2: 0x4b535e,
  poly: 0x22262b,
  wood: 0x7a502d,
  accent: 0x8f9aa6,
  hand: 0x252b34,
  gloveDark: 0x1b2027,
  skin: 0x2a303a,
  sleeve: 0x2e7fe0,
  dot: 0xff3b2e,
  supp: 0x1a1d21,
};

function toNonIndexedPart(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo;
  if (geo.index) geo.dispose();
  for (const attr of Object.keys(out.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'color') {
      out.deleteAttribute(attr);
    }
  }
  return out;
}

function makeAngledLimb(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  w: number,
  h: number,
  colorHex: number
): THREE.BufferGeometry {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  const len = Math.max(0.02, Math.hypot(dx, dy, dz));
  const geo = new THREE.BoxGeometry(w, h, len);
  const dir = new THREE.Vector3(dx, dy, dz).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  geo.applyQuaternion(q);
  geo.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);

  const norm = geo.attributes.normal;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color().setHex(colorHex);
  for (let i = 0; i < count; i++) {
    const ny = norm.getY(i);
    const nx = Math.abs(norm.getX(i));
    let shade = 0.72 + nx * 0.14;
    if (ny > 0.45) shade = 1.0;
    else if (ny < -0.45) shade = 0.55;
    const i3 = i * 3;
    colors[i3] = c.r * shade;
    colors[i3 + 1] = c.g * shade;
    colors[i3 + 2] = c.b * shade;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return toNonIndexedPart(geo);
}

function buildFirstPersonRightArm(kind: string): THREE.BufferGeometry[] {
  const an = ANCH[kind] || ANCH.ar;
  const { rx, ry, rz } = an;
  return [
    toNonIndexedPart(makeShadedBox(rx + 0.03, ry - 0.008, rz, 0.036, 0.082, 0.072, GUN_COL.hand)),
    toNonIndexedPart(makeShadedBox(rx, ry - 0.012, rz - 0.034, 0.066, 0.074, 0.03, GUN_COL.gloveDark)),
    toNonIndexedPart(makeShadedBox(rx - 0.025, ry + 0.02, rz + 0.012, 0.024, 0.03, 0.052, GUN_COL.hand)),
    makeAngledLimb(rx + 0.032, ry - 0.025, rz + 0.035, rx + 0.075, ry - 0.065, rz + 0.1, 0.062, 0.068, GUN_COL.skin),
    makeAngledLimb(rx + 0.07, ry - 0.06, rz + 0.09, rx + 0.24, ry - 0.24, rz + 0.38, 0.095, 0.095, GUN_COL.sleeve),
  ];
}

function buildFirstPersonLeftArm(kind: string, atts: string[]): THREE.BufferGeometry[] {
  const an = ANCH[kind] || ANCH.ar;
  const { lx, ly, lz } = an;
  const hasGrip = atts.includes('grip') && kind !== 'pistol' && kind !== 'revolver';
  const out: THREE.BufferGeometry[] = [];

  if (an.twoHandSidearm) {
    out.push(toNonIndexedPart(makeShadedBox(lx - 0.022, ly - 0.008, lz + 0.004, 0.034, 0.076, 0.07, GUN_COL.hand)));
    out.push(toNonIndexedPart(makeShadedBox(lx + 0.008, ly - 0.014, lz - 0.036, 0.058, 0.068, 0.028, GUN_COL.gloveDark)));
    out.push(toNonIndexedPart(makeShadedBox(lx - 0.024, ly + 0.028, lz - 0.025, 0.024, 0.026, 0.052, GUN_COL.hand)));
    out.push(makeAngledLimb(lx - 0.035, ly - 0.02, lz + 0.03, lx - 0.1, ly - 0.065, lz + 0.1, 0.058, 0.062, GUN_COL.skin));
    out.push(makeAngledLimb(lx - 0.095, ly - 0.06, lz + 0.09, lx - 0.34, ly - 0.22, lz + 0.38, 0.09, 0.09, GUN_COL.sleeve));
  } else if (hasGrip) {
    const fy = an.gy - 0.025;
    const fz = an.gz;
    out.push(toNonIndexedPart(makeShadedBox(-0.028, fy, fz, 0.034, 0.082, 0.068, GUN_COL.hand)));
    out.push(toNonIndexedPart(makeShadedBox(0, fy, fz - 0.03, 0.062, 0.076, 0.028, GUN_COL.gloveDark)));
    out.push(toNonIndexedPart(makeShadedBox(-0.026, fy + 0.036, fz - 0.012, 0.024, 0.024, 0.05, GUN_COL.hand)));
    out.push(makeAngledLimb(-0.04, fy - 0.02, fz + 0.03, -0.11, fy - 0.075, fz + 0.11, 0.06, 0.064, GUN_COL.skin));
    out.push(makeAngledLimb(-0.105, fy - 0.07, fz + 0.1, -0.34, fy - 0.22, fz + 0.44, 0.094, 0.094, GUN_COL.sleeve));
  } else {
    out.push(toNonIndexedPart(makeShadedBox(lx - 0.004, ly - 0.022, lz, 0.076, 0.038, 0.1, GUN_COL.hand)));
    out.push(toNonIndexedPart(makeShadedBox(lx - 0.036, ly - 0.002, lz - 0.008, 0.026, 0.044, 0.088, GUN_COL.gloveDark)));
    out.push(toNonIndexedPart(makeShadedBox(lx + 0.032, ly - 0.006, lz - 0.006, 0.022, 0.036, 0.078, GUN_COL.gloveDark)));
    out.push(makeAngledLimb(lx - 0.04, ly - 0.03, lz + 0.04, lx - 0.11, ly - 0.08, lz + 0.12, 0.06, 0.064, GUN_COL.skin));
    out.push(makeAngledLimb(lx - 0.105, ly - 0.075, lz + 0.11, lx - 0.34, ly - 0.22, lz + 0.45, 0.094, 0.094, GUN_COL.sleeve));
  }
  return out;
}

function buildFirstPersonHands(kind: string, atts: string[]): THREE.BufferGeometry[] {
  return buildFirstPersonRightArm(kind).concat(buildFirstPersonLeftArm(kind, atts));
}

const GUN_GEO_CACHE: Record<string, { geo: THREE.BufferGeometry; muzzleZ: number; sightY: number }> = {};

export interface UsdzTextureData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface UsdzBakeConfig {
  url: string;
  sx: number;
  sy: number;
  sz: number;
  offY: number;
  offZ: number;
  colMul: number;
  colAdd: number;
  axis?: 'posX' | 'rawNegZ';
  skipNames?: string[];
  textureEntry?: string;
}

const USDZ_MODELS: Record<string, UsdzBakeConfig> = {
  pp2000: {
    url: '/models/Low-Poly_PP-2000.usdz',
    sx: 1.9,
    sy: 1.55,
    sz: 1.65,
    offY: -0.05,
    offZ: -0.14,
    colMul: 1.35,
    colAdd: 0.045,
  },
  sks: {
    url: '/models/Low-Poly_SKS_Sage.usdz',
    sx: 2.7,
    sy: 2.55,
    sz: 2.75,
    offY: 0.015,
    offZ: -0.48,
    colMul: 1.55,
    colAdd: 0.055,
  },
  aug: {
    url: '/models/low-poly_AUG_A4.usdz',
    sx: 0.18,
    sy: 0.165,
    sz: 0.19,
    offY: 0.0,
    offZ: -0.32,
    colMul: 1.55,
    colAdd: 0.055,
    skipNames: ['Object_0', 'Object_1', 'Object_2', 'Object_5', 'Object_6', 'Object_7', 'Object_8'],
  },
  honeybadger: {
    url: '/models/low-poly_Q_Honey_Badger.usdz',
    sx: 0.16,
    sy: 0.15,
    sz: 0.165,
    offY: 0.0,
    offZ: -0.38,
    colMul: 1.55,
    colAdd: 0.055,
    skipNames: ['Object_18', 'Object_19', 'Object_20', 'Object_23', 'Object_24', 'Object_25', 'Object_26'],
  },
  zastava: {
    url: '/models/low-poly_Zastava_M70_AB2.usdz',
    sx: 0.16,
    sy: 0.15,
    sz: 0.155,
    offY: 0.0,
    offZ: -0.35,
    colMul: 1.55,
    colAdd: 0.055,
    skipNames: ['Object_0', 'Object_1', 'Object_2', 'Object_3', 'Object_5', 'Object_6', 'Object_7'],
  },
  tabuk: {
    url: '/models/low-poly_Tabuk_Sniper_Rifle.usdz',
    sx: 0.155,
    sy: 0.145,
    sz: 0.155,
    offY: 0.0,
    offZ: -0.45,
    colMul: 1.55,
    colAdd: 0.055,
    skipNames: ['Object_0', 'Object_1', 'Object_2', 'Object_3', 'Object_5', 'Object_6', 'Object_7'],
  },
  vks: {
    url: '/models/VKS_Vykhlop_Sniper_Rifle.usdz',
    sx: 1.45,
    sy: 1.45,
    sz: 1.45,
    offY: 0.01,
    offZ: -0.22,
    colMul: 1.32,
    colAdd: 0.04,
    axis: 'rawNegZ',
    textureEntry: '0/material_baseColor.png',
  },
};

const usdzBakedGeo: Record<string, THREE.BufferGeometry | undefined> = {};
let usdzLoadPromise: Promise<void> | null = null;
const pendingUsdzGroups: Record<string, Array<{ group: THREE.Group; placeholder: THREE.Mesh; atts: string[] }>> = {};

export function bakeUsdzToUnlitGeometry(
  root: THREE.Object3D,
  cfg: UsdzBakeConfig,
  texData?: UsdzTextureData
): THREE.BufferGeometry | null {
  root.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  const normMat = new THREE.Matrix3();
  const skipSet = cfg.skipNames ? new Set(cfg.skipNames) : null;
  const rawNegZ = cfg.axis === 'rawNegZ';

  root.traverse((obj) => {
    const o = obj as THREE.Mesh & { isSkinnedMesh?: boolean; applyBoneTransform?: (i: number, t: THREE.Vector3) => void };
    if (!o.isMesh || !o.geometry) return;
    if (skipSet && skipSet.has(o.name)) return;
    const posAttr = o.geometry.attributes.position;
    if (!posAttr) return;
    const normAttr = o.geometry.attributes.normal;
    const uvAttr = o.geometry.attributes.uv;
    const idxAttr = o.geometry.index;
    const count = idxAttr ? idxAttr.count : posAttr.count;

    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    const matColor = (mat as THREE.MeshStandardMaterial | undefined)?.color;
    const useTex = Boolean(texData && uvAttr);
    if (!useTex) {
      if (cfg.textureEntry) c.setHex(0x4a5248);
      else if (matColor) c.copy(matColor);
      else c.setHex(0x4a4f56);
    }

    const baseR = Math.min(1, c.r * cfg.colMul + cfg.colAdd);
    const baseG = Math.min(1, c.g * cfg.colMul + cfg.colAdd);
    const baseB = Math.min(1, c.b * cfg.colMul + cfg.colAdd);

    const outPos = new Float32Array(count * 3);
    const outNorm = new Float32Array(count * 3);
    const outCol = new Float32Array(count * 3);
    normMat.getNormalMatrix(o.matrixWorld);

    for (let k = 0; k < count; k++) {
      const vi = idxAttr ? idxAttr.getX(k) : k;
      v.fromBufferAttribute(posAttr, vi);
      if (!rawNegZ) {
        if (o.isSkinnedMesh && o.applyBoneTransform) o.applyBoneTransform(vi, v);
        v.applyMatrix4(o.matrixWorld);
      }

      const i3 = k * 3;
      if (rawNegZ) {
        outPos[i3] = v.x * cfg.sx;
        outPos[i3 + 1] = v.y * cfg.sy + cfg.offY;
        outPos[i3 + 2] = v.z * cfg.sz + cfg.offZ;
      } else {
        // Orient +X muzzle -> -Z forward, scale to match FPS viewmodel proportions
        outPos[i3] = v.z * cfg.sx;
        outPos[i3 + 1] = v.y * cfg.sy + cfg.offY;
        outPos[i3 + 2] = -v.x * cfg.sz + cfg.offZ;
      }

      let cr = baseR;
      let cg = baseG;
      let cb = baseB;
      if (useTex && texData && uvAttr) {
        const u = ((uvAttr.getX(vi) % 1) + 1) % 1;
        const tv = 1 - (((uvAttr.getY(vi) % 1) + 1) % 1);
        const px = Math.min(texData.width - 1, Math.max(0, Math.floor(u * texData.width)));
        const py = Math.min(texData.height - 1, Math.max(0, Math.floor(tv * texData.height)));
        const tidx = (py * texData.width + px) * 4;
        c.setRGB(texData.data[tidx] / 255, texData.data[tidx + 1] / 255, texData.data[tidx + 2] / 255, THREE.SRGBColorSpace);
        cr = Math.min(1, c.r * cfg.colMul + cfg.colAdd);
        cg = Math.min(1, c.g * cfg.colMul + cfg.colAdd);
        cb = Math.min(1, c.b * cfg.colMul + cfg.colAdd);
      }

      if (normAttr) {
        n.fromBufferAttribute(normAttr, vi);
        if (!rawNegZ) n.applyMatrix3(normMat);
        n.normalize();
        const nx = rawNegZ ? n.x : n.z;
        const ny = n.y;
        const nz = rawNegZ ? n.z : -n.x;
        outNorm[i3] = nx;
        outNorm[i3 + 1] = ny;
        outNorm[i3 + 2] = nz;
        const shade = Math.min(1.06, Math.max(0.54, 0.7 + ny * 0.24 + Math.abs(nx) * 0.12));
        outCol[i3] = cr * shade;
        outCol[i3 + 1] = cg * shade;
        outCol[i3 + 2] = cb * shade;
      } else {
        outNorm[i3] = 0;
        outNorm[i3 + 1] = 1;
        outNorm[i3 + 2] = 0;
        outCol[i3] = cr * 0.8;
        outCol[i3 + 1] = cg * 0.8;
        outCol[i3 + 2] = cb * 0.8;
      }
    }

    const part = new THREE.BufferGeometry();
    part.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
    part.setAttribute('normal', new THREE.BufferAttribute(outNorm, 3));
    part.setAttribute('color', new THREE.BufferAttribute(outCol, 3));
    parts.push(part);
  });

  if (!parts.length) return null;
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

export { USDZ_MODELS };

function buildGunCacheEntry(kind: string, sortedAtts: string[]): { geo: THREE.BufferGeometry; muzzleZ: number; sightY: number; usesUsdz: boolean } {
  const parts: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, col: number) => {
    parts.push(makeShadedBox(x, y, z, w, h, d, col));
  };
  const cyl = (x: number, y: number, z: number, r: number, len: number, col: number) => {
    parts.push(makeShadedCylinder(x, y, z, r, r, len, 8, col, Math.PI / 2));
  };

  let muzzleZ = -0.9;
  let sightY = 0.1;
  let usesUsdz = false;

  if (kind === 'pp2000') {
    if (usdzBakedGeo.pp2000) {
      parts.push(usdzBakedGeo.pp2000.clone());
      usesUsdz = true;
    } else {
      // Instant fallback silhouette if USDZ is still finishing async fetch
      box(0, 0.02, -0.32, 0.07, 0.095, 0.48, GUN_COL.body);
      cyl(0, 0.075, -0.58, 0.02, 0.14, GUN_COL.accent);
      box(0, -0.09, -0.3, 0.048, 0.22, 0.08, GUN_COL.poly);
      box(0, -0.05, -0.5, 0.04, 0.09, 0.04, GUN_COL.poly);
    }
    muzzleZ = -0.63;
    sightY = 0.136;
  } else if (kind === 'sks') {
    if (usdzBakedGeo.sks) {
      parts.push(usdzBakedGeo.sks.clone());
      usesUsdz = true;
    } else {
      // Instant tactical Sage SKS fallback silhouette while USDZ loads
      box(0, 0.01, -0.45, 0.075, 0.1, 0.85, GUN_COL.poly);
      cyl(0, 0.038, -1.06, 0.022, 0.46, GUN_COL.supp);
      box(0, -0.03, -0.02, 0.06, 0.11, 0.36, GUN_COL.body2);
      box(0, -0.09, -0.48, 0.045, 0.17, 0.12, GUN_COL.poly);
      box(0, -0.065, -0.67, 0.04, 0.11, 0.05, GUN_COL.poly);
      cyl(0, 0.112, -0.28, 0.034, 0.27, GUN_COL.body);
    }
    muzzleZ = -1.29;
    sightY = 0.112;
  } else if (kind === 'aug') {
    if (usdzBakedGeo.aug) {
      parts.push(usdzBakedGeo.aug.clone());
      usesUsdz = true;
    } else {
      box(0, 0, -0.24, 0.085, 0.12, 0.86, 0x3b3e33);
      cyl(0, 0.035, -0.74, 0.02, 0.32, GUN_COL.poly);
      box(0, -0.11, 0.02, 0.05, 0.18, 0.09, GUN_COL.wood);
      box(0, 0.09, -0.32, 0.045, 0.04, 0.38, GUN_COL.accent);
    }
    muzzleZ = -0.9;
    sightY = 0.128;
  } else if (kind === 'honeybadger') {
    if (usdzBakedGeo.honeybadger) {
      parts.push(usdzBakedGeo.honeybadger.clone());
      usesUsdz = true;
    } else {
      box(0, 0.01, -0.32, 0.08, 0.11, 0.58, 0xb8aa8e);
      cyl(0, 0.033, -0.78, 0.032, 0.42, GUN_COL.supp);
      box(0, -0.1, -0.33, 0.05, 0.18, 0.09, GUN_COL.poly);
      box(0, 0.08, -0.36, 0.045, 0.035, 0.46, GUN_COL.body);
    }
    muzzleZ = -0.99;
    sightY = 0.106;
  } else if (kind === 'zastava') {
    if (usdzBakedGeo.zastava) {
      parts.push(usdzBakedGeo.zastava.clone());
      usesUsdz = true;
    } else {
      box(0, 0, -0.3, 0.085, 0.115, 0.6, GUN_COL.poly);
      box(0, 0.02, -0.68, 0.07, 0.08, 0.28, GUN_COL.wood);
      cyl(0, 0.027, -0.96, 0.022, 0.36, GUN_COL.body2);
      box(0, -0.11, -0.49, 0.05, 0.2, 0.1, GUN_COL.poly);
    }
    muzzleZ = -1.14;
    sightY = 0.09;
  } else if (kind === 'tabuk') {
    if (usdzBakedGeo.tabuk) {
      parts.push(usdzBakedGeo.tabuk.clone());
      usesUsdz = true;
    } else {
      box(0, 0, -0.32, 0.08, 0.11, 0.65, GUN_COL.poly);
      box(0, -0.02, 0.18, 0.06, 0.11, 0.34, GUN_COL.wood);
      cyl(0, 0.025, -0.98, 0.02, 0.66, GUN_COL.poly);
      cyl(0, 0.125, -0.19, 0.038, 0.32, GUN_COL.body);
    }
    muzzleZ = -1.31;
    sightY = 0.125;
  } else if (kind === 'vks') {
    if (usdzBakedGeo.vks) {
      parts.push(usdzBakedGeo.vks.clone());
      usesUsdz = true;
    } else {
      box(0, 0.01, -0.12, 0.085, 0.14, 0.72, 0x4a5248);
      cyl(0, 0.03, -0.88, 0.048, 0.76, GUN_COL.supp);
      cyl(0, 0.133, -0.24, 0.045, 0.44, GUN_COL.poly);
    }
    muzzleZ = -1.28;
    sightY = 0.133;
  } else if (kind === 'tacpistol') {
    // Instant fallback silhouette if the realistic PBR Pistol ZIP/textures are still loading
    box(0, 0.01, -0.22, 0.06, 0.09, 0.56, GUN_COL.body);
    cyl(0, 0.002, -0.62, 0.016, 0.32, GUN_COL.poly);
    box(0, -0.09, -0.055, 0.045, 0.14, 0.07, GUN_COL.poly);
    box(0, -0.14, -0.24, 0.038, 0.16, 0.08, GUN_COL.body2);
    box(0, -0.055, -0.45, 0.042, 0.06, 0.15, GUN_COL.poly);
    cyl(0, 0.113, -0.21, 0.026, 0.32, GUN_COL.poly);
    muzzleZ = -0.78;
    sightY = 0.118;
  } else if (kind === 'ar') {
    box(0, 0, -0.32, 0.09, 0.12, 0.62, GUN_COL.body);
    box(0, 0.015, -0.72, 0.06, 0.06, 0.34, GUN_COL.body2);
    cyl(0, 0.02, -0.98, 0.022, 0.34, GUN_COL.accent);
    cyl(0, 0.02, -1.16, 0.032, 0.1, GUN_COL.poly);
    box(0, -0.1, -0.36, 0.055, 0.19, 0.1, GUN_COL.poly);
    box(0.005, -0.1, -0.3, 0.05, 0.16, 0.09, GUN_COL.body2);
    box(0, -0.055, 0.02, 0.05, 0.13, 0.07, GUN_COL.poly);
    box(0, 0.005, 0.16, 0.06, 0.1, 0.28, GUN_COL.body2);
    box(0, 0.085, -0.4, 0.05, 0.035, 0.5, GUN_COL.accent);
    box(0, 0.12, -0.45, 0.05, 0.05, 0.1, GUN_COL.poly);
    box(0, 0.12, -0.86, 0.035, 0.05, 0.06, GUN_COL.poly);
    box(0, -0.045, -0.66, 0.05, 0.06, 0.16, GUN_COL.poly);
    muzzleZ = -1.2;
    sightY = 0.13;
  } else if (kind === 'smg') {
    box(0, 0, -0.26, 0.085, 0.11, 0.46, GUN_COL.body);
    cyl(0, 0.015, -0.6, 0.02, 0.28, GUN_COL.accent);
    cyl(0, 0.015, -0.74, 0.028, 0.08, GUN_COL.poly);
    box(0, -0.14, -0.24, 0.05, 0.26, 0.09, GUN_COL.poly);
    box(0, -0.06, 0.0, 0.05, 0.12, 0.06, GUN_COL.poly);
    box(0, 0.0, 0.14, 0.04, 0.05, 0.2, GUN_COL.accent);
    box(0, 0.0, 0.03, 0.04, 0.05, 0.16, GUN_COL.accent);
    box(0, 0.08, -0.3, 0.04, 0.035, 0.34, GUN_COL.accent);
    box(0, 0.11, -0.42, 0.04, 0.05, 0.06, GUN_COL.poly);
    muzzleZ = -0.8;
    sightY = 0.12;
  } else if (kind === 'shotgun') {
    cyl(0, 0.03, -0.62, 0.04, 0.78, GUN_COL.body);
    cyl(0, -0.03, -0.6, 0.032, 0.7, GUN_COL.body2);
    box(0, 0.02, -0.72, 0.09, 0.08, 0.26, GUN_COL.poly);
    box(0, -0.01, -0.22, 0.09, 0.12, 0.42, GUN_COL.body);
    box(0, -0.07, 0.03, 0.05, 0.13, 0.08, GUN_COL.wood);
    box(0, 0.0, 0.2, 0.06, 0.1, 0.26, GUN_COL.wood);
    box(0, 0.1, -0.4, 0.03, 0.03, 0.3, GUN_COL.accent);
    muzzleZ = -1.02;
    sightY = 0.1;
  } else if (kind === 'sniper') {
    cyl(0, 0.02, -0.95, 0.028, 0.95, GUN_COL.body);
    cyl(0, 0.02, -1.44, 0.04, 0.12, GUN_COL.poly);
    box(0, 0, -0.3, 0.09, 0.11, 0.62, GUN_COL.body);
    box(0, -0.05, 0.06, 0.05, 0.13, 0.08, GUN_COL.poly);
    box(0, 0.0, 0.26, 0.07, 0.12, 0.34, GUN_COL.body2);
    box(0, 0.0, 0.44, 0.05, 0.16, 0.06, GUN_COL.poly);
    box(0, 0.12, -0.36, 0.05, 0.11, 0.06, GUN_COL.accent);
    box(0, 0.12, -0.55, 0.05, 0.11, 0.06, GUN_COL.accent);
    cyl(0, 0.19, -0.46, 0.055, 0.42, GUN_COL.poly);
    cyl(0, 0.19, -0.68, 0.062, 0.05, GUN_COL.accent);
    cyl(0, 0.19, -0.24, 0.05, 0.05, GUN_COL.accent);
    box(0, -0.09, -0.32, 0.05, 0.14, 0.09, GUN_COL.poly);
    box(0, -0.09, -0.9, 0.03, 0.1, 0.03, GUN_COL.accent);
    box(-0.06, -0.13, -0.9, 0.03, 0.1, 0.03, GUN_COL.accent);
    muzzleZ = -1.55;
    sightY = 0.19;
  } else if (kind === 'lmg') {
    box(0, 0, -0.34, 0.1, 0.14, 0.7, GUN_COL.body);
    box(0, 0.01, -0.85, 0.075, 0.09, 0.42, GUN_COL.body2);
    cyl(0, 0.02, -1.15, 0.026, 0.3, GUN_COL.accent);
    cyl(0, 0.02, -1.3, 0.034, 0.08, GUN_COL.poly);
    box(0, -0.15, -0.32, 0.13, 0.2, 0.2, GUN_COL.poly);
    box(0, -0.06, 0.02, 0.05, 0.13, 0.07, GUN_COL.poly);
    box(0, 0.0, 0.2, 0.07, 0.13, 0.3, GUN_COL.body2);
    box(0, 0.1, -0.4, 0.04, 0.05, 0.4, GUN_COL.accent);
    box(0.03, -0.1, -0.95, 0.02, 0.14, 0.02, GUN_COL.accent);
    box(-0.03, -0.1, -0.95, 0.02, 0.14, 0.02, GUN_COL.accent);
    muzzleZ = -1.34;
    sightY = 0.14;
  } else if (kind === 'dmr') {
    box(0, 0, -0.3, 0.085, 0.115, 0.6, GUN_COL.body);
    box(0, 0.01, -0.74, 0.06, 0.07, 0.32, GUN_COL.body2);
    cyl(0, 0.02, -1.05, 0.022, 0.6, GUN_COL.accent);
    cyl(0, 0.02, -1.35, 0.03, 0.1, GUN_COL.poly);
    box(0, -0.1, -0.34, 0.05, 0.17, 0.09, GUN_COL.poly);
    box(0, -0.055, 0.02, 0.05, 0.13, 0.07, GUN_COL.poly);
    box(0, 0.0, 0.24, 0.065, 0.12, 0.32, GUN_COL.wood);
    box(0, 0.09, -0.34, 0.04, 0.05, 0.05, GUN_COL.accent);
    box(0, 0.09, -0.52, 0.04, 0.05, 0.05, GUN_COL.accent);
    cyl(0, 0.14, -0.43, 0.04, 0.3, GUN_COL.poly);
    cyl(0, 0.14, -0.59, 0.046, 0.04, GUN_COL.accent);
    muzzleZ = -1.42;
    sightY = 0.14;
  } else if (kind === 'burst') {
    box(0, 0, -0.28, 0.09, 0.12, 0.54, GUN_COL.body);
    box(0, 0.012, -0.62, 0.058, 0.058, 0.26, GUN_COL.body2);
    cyl(0, 0.015, -0.84, 0.02, 0.18, GUN_COL.accent);
    box(0.026, 0.04, -0.96, 0.012, 0.012, 0.07, GUN_COL.poly);
    box(-0.026, 0.04, -0.96, 0.012, 0.012, 0.07, GUN_COL.poly);
    box(0, -0.02, -0.96, 0.012, 0.012, 0.07, GUN_COL.poly);
    box(0, -0.1, -0.3, 0.05, 0.17, 0.08, GUN_COL.poly);
    box(0, -0.055, 0.02, 0.05, 0.13, 0.07, GUN_COL.poly);
    box(0, 0.005, 0.15, 0.06, 0.1, 0.26, GUN_COL.body2);
    box(0, 0.085, -0.34, 0.05, 0.03, 0.4, GUN_COL.accent);
    box(0, 0.11, -0.42, 0.04, 0.045, 0.05, GUN_COL.poly);
    box(0, 0.11, -0.78, 0.03, 0.045, 0.05, GUN_COL.poly);
    muzzleZ = -1.0;
    sightY = 0.12;
  } else if (kind === 'revolver') {
    box(0, 0.0, -0.14, 0.07, 0.1, 0.26, GUN_COL.body);
    cyl(0, 0.005, -0.2, 0.045, 0.12, GUN_COL.body2);
    cyl(0, 0.025, -0.38, 0.02, 0.28, GUN_COL.accent);
    box(0, -0.08, -0.04, 0.06, 0.14, 0.1, GUN_COL.wood);
    box(0, 0.055, -0.5, 0.02, 0.025, 0.03, GUN_COL.poly);
    box(0, 0.06, -0.02, 0.03, 0.025, 0.04, GUN_COL.poly);
    muzzleZ = -0.53;
    sightY = 0.08;
  } else {
    box(0, 0.005, -0.16, 0.075, 0.1, 0.32, GUN_COL.body);
    box(0, -0.075, -0.1, 0.065, 0.12, 0.13, GUN_COL.poly);
    box(0, -0.14, -0.08, 0.06, 0.05, 0.11, GUN_COL.accent);
    cyl(0, 0.01, -0.33, 0.016, 0.06, GUN_COL.accent);
    box(0, 0.05, -0.3, 0.03, 0.03, 0.04, GUN_COL.poly);
    box(0, 0.05, -0.06, 0.03, 0.03, 0.04, GUN_COL.poly);
    muzzleZ = -0.38;
    sightY = 0.07;
  }

  const an = ANCH[kind];
  if (an) {
    if (sortedAtts.includes('extmag')) {
      box(0, an.my - 0.06, an.mzz, 0.058, 0.22, 0.1, GUN_COL.body2);
    }
    if (sortedAtts.includes('grip') && kind !== 'pistol' && kind !== 'revolver' && kind !== 'sks') {
      box(0, an.gy, an.gz, 0.04, 0.12, 0.05, GUN_COL.poly);
    }
    if (sortedAtts.includes('optic')) {
      box(0, an.oy + 0.02, an.oz, 0.045, 0.05, 0.1, GUN_COL.poly);
      box(0, an.oy + 0.055, an.oz, 0.05, 0.03, 0.09, GUN_COL.accent);
      box(0, an.oy + 0.052, an.oz - 0.02, 0.009, 0.009, 0.009, GUN_COL.dot);
      sightY = Math.max(sightY, an.oy + 0.052);
    }
    if (sortedAtts.includes('suppressor')) {
      cyl(0, an.by, an.mz - 0.1, 0.034, 0.3, GUN_COL.supp);
      muzzleZ = an.mz - 0.26;
    }
  }

  const allParts = parts.map(toNonIndexedPart).concat(buildFirstPersonHands(kind, sortedAtts));
  const merged = mergeGeometries(allParts, false);
  for (const g of allParts) g.dispose();
  return { geo: merged, muzzleZ, sightY, usesUsdz };
}

async function extractUsdzTexture(buf: ArrayBuffer, entryName?: string): Promise<UsdzTextureData | undefined> {
  if (!entryName || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return undefined;
  try {
    const files = unzipSync(new Uint8Array(buf));
    const raw = files[entryName];
    if (!raw) return undefined;
    const ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
    const bmp = await createImageBitmap(new Blob([ab], { type: 'image/png' }));
    const w = Math.min(512, bmp.width || 256);
    const h = Math.min(512, bmp.height || 256);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bmp.close();
      return undefined;
    }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const img = ctx.getImageData(0, 0, w, h);
    return { data: img.data, width: w, height: h };
  } catch {
    return undefined;
  }
}

const PISTOL_ZIP_URL = '/models/Pistol/source/083412fa5dba4c75a3bdc3bc77dd0ed5.zip';
const PISTOL_TEX_DIR = '/models/Pistol/textures/';
const PISTOL_SCALE = 0.0115;
const PISTOL_CENTER_X = 1.91;
const PISTOL_OFF_Y = -0.02;
const PISTOL_OFF_Z = -0.28;
const PISTOL_MAG_REST = { x: 0, y: -0.14, z: -0.24 };

interface RealisticPistolAsset {
  scopeGeo: THREE.BufferGeometry;
  bodyGeo: THREE.BufferGeometry;
  gripGeo: THREE.BufferGeometry;
  magGeo: THREE.BufferGeometry;
  rightHandGeo: THREE.BufferGeometry;
  leftArmGeo: THREE.BufferGeometry;
  scopeMat: THREE.MeshStandardMaterial;
  gunMat: THREE.MeshStandardMaterial;
  gripMat: THREE.MeshStandardMaterial;
}

let realisticPistolAsset: RealisticPistolAsset | null = null;
let realisticPistolPromise: Promise<void> | null = null;
let weaponMaxAnisotropy = 8;
const pendingRealisticPistolGroups: Array<{ group: THREE.Group; placeholder: THREE.Mesh; atts: string[] }> = [];

export function setWeaponMaxAnisotropy(maxAniso: number): void {
  weaponMaxAnisotropy = Math.max(1, maxAniso || 1);
  if (realisticPistolAsset) {
    const mats = [realisticPistolAsset.scopeMat, realisticPistolAsset.gunMat, realisticPistolAsset.gripMat];
    for (const m of mats) {
      if (m.map) m.map.anisotropy = weaponMaxAnisotropy;
      if (m.normalMap) m.normalMap.anisotropy = weaponMaxAnisotropy;
      if (m.roughnessMap) m.roughnessMap.anisotropy = weaponMaxAnisotropy;
      if (m.metalnessMap) m.metalnessMap.anisotropy = weaponMaxAnisotropy;
      if (m.aoMap) m.aoMap.anisotropy = weaponMaxAnisotropy;
    }
  }
}

function transformPistolGeometry(
  geo: THREE.BufferGeometry,
  pivot?: { x: number; y: number; z: number }
): THREE.BufferGeometry {
  const out = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = out.attributes.position;
  const norm = out.attributes.normal;
  const uv = out.attributes.uv;
  const px = pivot?.x || 0;
  const py = pivot?.y || 0;
  const pz = pivot?.z || 0;

  for (let i = 0; i < pos.count; i++) {
    const x = -(pos.getX(i) - PISTOL_CENTER_X) * PISTOL_SCALE - px;
    const y = pos.getY(i) * PISTOL_SCALE + PISTOL_OFF_Y - py;
    const z = -pos.getZ(i) * PISTOL_SCALE + PISTOL_OFF_Z - pz;
    pos.setXYZ(i, x, y, z);
    if (norm) {
      norm.setXYZ(i, -norm.getX(i), norm.getY(i), -norm.getZ(i));
    }
  }
  pos.needsUpdate = true;
  if (norm) norm.needsUpdate = true;
  if (uv && !out.attributes.uv1) {
    out.setAttribute('uv1', uv);
  }
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

export function splitAndTransformPistolGeometries(root: THREE.Object3D): {
  scopeGeo: THREE.BufferGeometry;
  bodyGeo: THREE.BufferGeometry;
  gripGeo: THREE.BufferGeometry;
  magGeo: THREE.BufferGeometry;
} {
  const scopeRaw = root.getObjectByName('LO030') as THREE.Mesh | undefined;
  const gunRaw = root.getObjectByName('LO001') as THREE.Mesh | undefined;
  const gripRaw = root.getObjectByName('LO032') as THREE.Mesh | undefined;
  if (!scopeRaw?.geometry || !gunRaw?.geometry || !gripRaw?.geometry) {
    throw new Error('Pistol OBJ missing expected LO030/LO001/LO032 meshes');
  }

  // Topologically isolate the detachable magazine + floorplate in LO001 via connected components
  const baseGeo = gunRaw.geometry.index ? gunRaw.geometry.toNonIndexed() : gunRaw.geometry;
  const pos = baseGeo.attributes.position;
  const norm = baseGeo.attributes.normal;
  const uv = baseGeo.attributes.uv;
  const nTri = Math.floor(pos.count / 3);

  const keyMap = new Map<string, number>();
  const vertId = new Int32Array(pos.count);
  let nextV = 0;
  for (let i = 0; i < pos.count; i++) {
    const k = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    let id = keyMap.get(k);
    if (id === undefined) {
      id = nextV++;
      keyMap.set(k, id);
    }
    vertId[i] = id;
  }

  const parent = new Int32Array(nextV);
  for (let i = 0; i < nextV; i++) parent[i] = i;
  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const unite = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let t = 0; t < nTri; t++) {
    const i0 = vertId[t * 3];
    const i1 = vertId[t * 3 + 1];
    const i2 = vertId[t * 3 + 2];
    unite(i0, i1);
    unite(i1, i2);
  }

  const compMinY = new Map<number, number>();
  const compMinZ = new Map<number, number>();
  const compMaxZ = new Map<number, number>();
  for (let t = 0; t < nTri; t++) {
    const r = find(vertId[t * 3]);
    let yLo = compMinY.get(r) ?? 999;
    let zLo = compMinZ.get(r) ?? 999;
    let zHi = compMaxZ.get(r) ?? -999;
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      const py = pos.getY(vi);
      const pz = pos.getZ(vi);
      if (py < yLo) yLo = py;
      if (pz < zLo) zLo = pz;
      if (pz > zHi) zHi = pz;
    }
    compMinY.set(r, yLo);
    compMinZ.set(r, zLo);
    compMaxZ.set(r, zHi);
  }

  const isMagTri = new Uint8Array(nTri);
  let magTriCount = 0;
  for (let t = 0; t < nTri; t++) {
    const r = find(vertId[t * 3]);
    if (compMinY.get(r)! < -14 && compMinZ.get(r)! > -9 && compMaxZ.get(r)! < 2) {
      isMagTri[t] = 1;
      magTriCount++;
    }
  }
  const bodyTriCount = nTri - magTriCount;

  const magPos = new Float32Array(magTriCount * 9);
  const magNorm = new Float32Array(magTriCount * 9);
  const magUv = new Float32Array(magTriCount * 6);
  const bodyPos = new Float32Array(bodyTriCount * 9);
  const bodyNorm = new Float32Array(bodyTriCount * 9);
  const bodyUv = new Float32Array(bodyTriCount * 6);

  let mi = 0;
  let bi = 0;
  for (let t = 0; t < nTri; t++) {
    const isMag = isMagTri[t] === 1;
    const dstP = isMag ? magPos : bodyPos;
    const dstN = isMag ? magNorm : bodyNorm;
    const dstU = isMag ? magUv : bodyUv;
    const baseV = isMag ? mi * 3 : bi * 3;
    if (isMag) mi++;
    else bi++;

    for (let k = 0; k < 3; k++) {
      const sv = t * 3 + k;
      const dv = baseV + k;
      const d3 = dv * 3;
      const d2 = dv * 2;
      dstP[d3] = pos.getX(sv);
      dstP[d3 + 1] = pos.getY(sv);
      dstP[d3 + 2] = pos.getZ(sv);
      if (norm) {
        dstN[d3] = norm.getX(sv);
        dstN[d3 + 1] = norm.getY(sv);
        dstN[d3 + 2] = norm.getZ(sv);
      }
      if (uv) {
        dstU[d2] = uv.getX(sv);
        dstU[d2 + 1] = uv.getY(sv);
      }
    }
  }

  const bodyRawGeo = new THREE.BufferGeometry();
  bodyRawGeo.setAttribute('position', new THREE.BufferAttribute(bodyPos, 3));
  bodyRawGeo.setAttribute('normal', new THREE.BufferAttribute(bodyNorm, 3));
  bodyRawGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUv, 2));

  const magRawGeo = new THREE.BufferGeometry();
  magRawGeo.setAttribute('position', new THREE.BufferAttribute(magPos, 3));
  magRawGeo.setAttribute('normal', new THREE.BufferAttribute(magNorm, 3));
  magRawGeo.setAttribute('uv', new THREE.BufferAttribute(magUv, 2));

  if (baseGeo !== gunRaw.geometry) baseGeo.dispose();

  const scopeGeo = transformPistolGeometry(scopeRaw.geometry);
  const bodyGeo = transformPistolGeometry(bodyRawGeo);
  const gripGeo = transformPistolGeometry(gripRaw.geometry);
  const magGeo = transformPistolGeometry(magRawGeo, PISTOL_MAG_REST);
  bodyRawGeo.dispose();
  magRawGeo.dispose();

  return { scopeGeo, bodyGeo, gripGeo, magGeo };
}

function loadPbrMap(loader: THREE.TextureLoader, filename: string, isSrgb: boolean): Promise<THREE.Texture> {
  return loader.loadAsync(`${PISTOL_TEX_DIR}${filename}`).then((tex) => {
    tex.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = weaponMaxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  });
}

function buildRealisticPistolParts(group: THREE.Group, sortedAtts: string[]): void {
  const asset = realisticPistolAsset;
  const an = ANCH.tacpistol;
  if (!asset) return;

  const scopeMesh = new THREE.Mesh(asset.scopeGeo, asset.scopeMat);
  const bodyMesh = new THREE.Mesh(asset.bodyGeo, asset.gunMat);
  const gripMesh = new THREE.Mesh(asset.gripGeo, asset.gripMat);
  scopeMesh.frustumCulled = false;
  bodyMesh.frustumCulled = false;
  gripMesh.frustumCulled = false;

  const magGroup = new THREE.Group();
  magGroup.position.set(PISTOL_MAG_REST.x, PISTOL_MAG_REST.y, PISTOL_MAG_REST.z);
  const magMesh = new THREE.Mesh(asset.magGeo, asset.gunMat);
  magMesh.frustumCulled = false;
  magGroup.add(magMesh);

  if (sortedAtts.includes('extmag')) {
    const extPadGeo = toNonIndexedPart(makeShadedBox(0, -0.095, 0.008, 0.044, 0.055, 0.088, GUN_COL.body2));
    const extPadMesh = new THREE.Mesh(extPadGeo, UNLIT_VERTEX_MAT);
    extPadMesh.frustumCulled = false;
    magGroup.add(extPadMesh);
  }

  const rightMesh = new THREE.Mesh(asset.rightHandGeo, UNLIT_VERTEX_MAT);
  rightMesh.frustumCulled = false;

  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(an.lx, an.ly, an.lz);
  const leftArmMesh = new THREE.Mesh(asset.leftArmGeo, UNLIT_VERTEX_MAT);
  leftArmMesh.frustumCulled = false;
  leftArmGroup.add(leftArmMesh);

  group.add(scopeMesh, bodyMesh, gripMesh, magGroup, rightMesh, leftArmGroup);

  let muzzleZ = an.mz;
  if (sortedAtts.includes('suppressor')) {
    const suppGeo = toNonIndexedPart(makeShadedCylinder(0, an.by, an.mz - 0.1, 0.026, 0.026, 0.24, 10, GUN_COL.supp, Math.PI / 2));
    const suppMesh = new THREE.Mesh(suppGeo, UNLIT_VERTEX_MAT);
    suppMesh.frustumCulled = false;
    group.add(suppMesh);
    muzzleZ = an.mz - 0.23;
  }

  group.userData.magGroup = magGroup;
  group.userData.magRestPos = { ...PISTOL_MAG_REST };
  group.userData.leftArmGroup = leftArmGroup;
  group.userData.leftArmRestPos = { x: an.lx, y: an.ly, z: an.lz };
  group.userData.muzzleZ = muzzleZ;
  group.userData.sightY = 0.118;
  group.userData.isCachedGeo = true;
}

function loadRealisticPistol(): Promise<void> {
  if (realisticPistolPromise) return realisticPistolPromise;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    realisticPistolPromise = Promise.resolve();
    return realisticPistolPromise;
  }
  const texLoader = new THREE.TextureLoader();
  realisticPistolPromise = Promise.all([
    fetch(PISTOL_ZIP_URL).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.arrayBuffer();
    }),
    loadPbrMap(texLoader, 'Scope_Tex_A.tga.png', true),
    loadPbrMap(texLoader, 'Scope_Tex_M.tga.png', false),
    loadPbrMap(texLoader, 'Scope_Tex_R.tga.png', false),
    loadPbrMap(texLoader, 'Scope_Tex_O.tga.png', false),
    loadPbrMap(texLoader, 'Map__8_Normal_Bump.jpg', false),
    loadPbrMap(texLoader, 'GAP_Examen_Gun_albedo_DriesDeryckere.tga.png', true),
    loadPbrMap(texLoader, 'GAP_Examen_Gun_metalness_DriesDeryckere.tg.png', false),
    loadPbrMap(texLoader, 'GAP_Examen_Gun_roughness_DriesDeryckere.tg.png', false),
    loadPbrMap(texLoader, 'GAP_Examen_Gun_occlusion_DriesDeryckere.tg.png', false),
    loadPbrMap(texLoader, 'Map__9_Normal_Bump.jpg', false),
    loadPbrMap(texLoader, 'Grip_Tex_A.tga.png', true),
    loadPbrMap(texLoader, 'Grip_Tex_M.tga.png', false),
    loadPbrMap(texLoader, 'Grip_Tex_R.tga.png', false),
    loadPbrMap(texLoader, 'Grip_Tex_O.tga.png', false),
    loadPbrMap(texLoader, 'Map__10_Normal_Bump.jpg', false),
  ])
    .then(([buf, sA, sM, sR, sO, sN, gA, gM, gR, gO, gN, fA, fM, fR, fO, fN]) => {
      const files = unzipSync(new Uint8Array(buf));
      const objRaw = files['Gun.obj'];
      if (!objRaw) throw new Error('Gun.obj missing in Pistol archive');
      const objTxt = new TextDecoder().decode(objRaw);
      const root = new OBJLoader().parse(objTxt);
      const { scopeGeo, bodyGeo, gripGeo, magGeo } = splitAndTransformPistolGeometries(root);
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else if (m.material) m.material.dispose();
      });

      const an = ANCH.tacpistol;
      const rightParts = buildFirstPersonRightArm('tacpistol');
      const rightHandGeo = mergeGeometries(rightParts, false);
      for (const g of rightParts) g.dispose();

      const leftParts = buildFirstPersonLeftArm('tacpistol', []);
      const leftArmGeo = mergeGeometries(leftParts, false);
      leftArmGeo.translate(-an.lx, -an.ly, -an.lz);
      for (const g of leftParts) g.dispose();

      const scopeMat = new THREE.MeshStandardMaterial({
        map: sA,
        metalnessMap: sM,
        roughnessMap: sR,
        aoMap: sO,
        aoMapIntensity: 0.85,
        normalMap: sN,
        normalScale: new THREE.Vector2(0.85, 0.85),
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.2,
      });
      const gunMat = new THREE.MeshStandardMaterial({
        map: gA,
        metalnessMap: gM,
        roughnessMap: gR,
        aoMap: gO,
        aoMapIntensity: 0.85,
        normalMap: gN,
        normalScale: new THREE.Vector2(0.85, 0.85),
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.2,
      });
      const gripMat = new THREE.MeshStandardMaterial({
        map: fA,
        metalnessMap: fM,
        roughnessMap: fR,
        aoMap: fO,
        aoMapIntensity: 0.85,
        normalMap: fN,
        normalScale: new THREE.Vector2(0.85, 0.85),
        metalness: 1.0,
        roughness: 1.0,
        envMapIntensity: 1.1,
      });

      realisticPistolAsset = {
        scopeGeo,
        bodyGeo,
        gripGeo,
        magGeo,
        rightHandGeo,
        leftArmGeo,
        scopeMat,
        gunMat,
        gripMat,
      };

      while (pendingRealisticPistolGroups.length) {
        const item = pendingRealisticPistolGroups.pop()!;
        if (!item.placeholder.parent) continue;
        item.group.remove(item.placeholder);
        item.placeholder.geometry.dispose();
        buildRealisticPistolParts(item.group, item.atts);
      }
    })
    .catch((err) => {
      console.warn('Failed to load realistic Pistol model:', err);
    });
  return realisticPistolPromise;
}

export function preloadWeaponModels(): Promise<void> {
  if (usdzLoadPromise) return usdzLoadPromise;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    usdzLoadPromise = Promise.resolve();
    return usdzLoadPromise;
  }
  const loader = new USDLoader();
  const pistolReady = loadRealisticPistol();
  const usdzReady = Promise.all(
    Object.entries(USDZ_MODELS).map(([kind, cfg]) =>
      fetch(cfg.url)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.arrayBuffer();
        })
        .then(async (buf) => {
          const texData = await extractUsdzTexture(buf, cfg.textureEntry);
          const root = loader.parse(buf);
          const baked = bakeUsdzToUnlitGeometry(root, cfg, texData);
          root.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.geometry) m.geometry.dispose();
            const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
            for (const mt of mats) {
              const std = mt as THREE.MeshStandardMaterial;
              if (std.map) std.map.dispose();
              mt.dispose();
            }
          });
          if (!baked) return;
          usdzBakedGeo[kind] = baked;
          for (const k of Object.keys(GUN_GEO_CACHE)) {
            if (k.startsWith(`${kind}:`)) delete GUN_GEO_CACHE[k];
          }
          const pending = pendingUsdzGroups[kind];
          if (pending) {
            while (pending.length) {
              const item = pending.pop()!;
              if (!item.placeholder.parent) continue;
              const entry = buildGunCacheEntry(kind, item.atts);
              GUN_GEO_CACHE[`${kind}:${item.atts.join(',')}`] = {
                geo: entry.geo,
                muzzleZ: entry.muzzleZ,
                sightY: entry.sightY,
              };
              const realMesh = new THREE.Mesh(entry.geo, UNLIT_VERTEX_MAT);
              realMesh.frustumCulled = false;
              item.group.remove(item.placeholder);
              item.placeholder.geometry.dispose();
              item.group.add(realMesh);
              item.group.userData.muzzleZ = entry.muzzleZ;
              item.group.userData.sightY = entry.sightY;
              item.group.userData.mergedGeo = entry.geo;
              item.group.userData.isCachedGeo = true;
            }
          }
        })
        .catch((err) => {
          console.warn(`Failed to load ${cfg.url}:`, err);
        })
    )
  );
  usdzLoadPromise = Promise.all([pistolReady, usdzReady]).then(() => {});
  return usdzLoadPromise;
}

/**
 * Builds a single merged unlit Mesh for standard weapons, or preserves full PBR
 * materials + detachable magazine + animated support arm for the realistic Pistol.
 */
export function buildGun(kind: string, atts: string[] = []): THREE.Group {
  const sortedAtts = atts.slice().sort();
  const group = new THREE.Group();

  if (kind === 'tacpistol') {
    if (realisticPistolAsset) {
      buildRealisticPistolParts(group, sortedAtts);
      return group;
    }
    const fallback = buildGunCacheEntry(kind, sortedAtts);
    const mesh = new THREE.Mesh(fallback.geo, UNLIT_VERTEX_MAT);
    mesh.frustumCulled = false;
    group.add(mesh);
    group.userData.muzzleZ = fallback.muzzleZ;
    group.userData.sightY = fallback.sightY;
    group.userData.mergedGeo = fallback.geo;
    group.userData.isCachedGeo = false;
    pendingRealisticPistolGroups.push({ group, placeholder: mesh, atts: sortedAtts });
    void preloadWeaponModels();
    return group;
  }

  const cacheKey = `${kind}:${sortedAtts.join(',')}`;
  let cached = GUN_GEO_CACHE[cacheKey];

  if (!cached) {
    const built = buildGunCacheEntry(kind, sortedAtts);
    cached = { geo: built.geo, muzzleZ: built.muzzleZ, sightY: built.sightY };
    if (!USDZ_MODELS[kind] || built.usesUsdz) {
      GUN_GEO_CACHE[cacheKey] = cached;
    }
  }

  const mesh = new THREE.Mesh(cached.geo, UNLIT_VERTEX_MAT);
  mesh.frustumCulled = false;
  group.add(mesh);
  group.userData.muzzleZ = cached.muzzleZ;
  group.userData.sightY = cached.sightY;
  group.userData.mergedGeo = cached.geo;
  group.userData.isCachedGeo = true;

  if (USDZ_MODELS[kind] && !usdzBakedGeo[kind]) {
    if (!pendingUsdzGroups[kind]) pendingUsdzGroups[kind] = [];
    pendingUsdzGroups[kind].push({ group, placeholder: mesh, atts: sortedAtts });
    void preloadWeaponModels();
  }
  return group;
}

/* ------------------------------------------------------------
   ULTRA-LEAN POOLED EFFECTS (Zero per-shot allocations, zero particles)
   ------------------------------------------------------------ */
interface TracerSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  start: THREE.Vector3;
  dir: THREE.Vector3;
  totalDist: number;
  thickness: number;
  life: number;
  ttl: number;
  active: boolean;
}

interface MuzzleSparkSlot {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  baseScale: number;
  isCore: boolean;
  life: number;
  ttl: number;
  active: boolean;
}

interface MuzzleSmokeSlot {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  startScale: number;
  peakScale: number;
  life: number;
  ttl: number;
  active: boolean;
}

interface BoomSlot {
  mesh: THREE.Mesh;
  ttl: number;
  maxTtl: number;
  radius: number;
  active: boolean;
}

interface DeathShardSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vel: THREE.Vector3;
  baseScale: number;
  life: number;
  ttl: number;
  active: boolean;
}

const TRACER_POOL_SIZE = 48;
const MUZZLE_CORE_POOL_SIZE = 20;
const MUZZLE_SPARK_POOL_SIZE = 48;
const MUZZLE_SMOKE_POOL_SIZE = 60;
const DEATH_SHARD_POOL_SIZE = 36;
const TRACER_Z_AXIS = new THREE.Vector3(0, 0, 1);
const TRACER_DIR = new THREE.Vector3();
const BURST_FWD = new THREE.Vector3();
const BURST_RIGHT = new THREE.Vector3();
const BURST_UP = new THREE.Vector3();
const BURST_WORLD_UP = new THREE.Vector3(0, 1, 0);
const BURST_ALT_UP = new THREE.Vector3(1, 0, 0);

export function weaponHasMuzzleBurst(weaponId: string): boolean {
  return weaponId !== 'sniper' && weaponId !== 'vks' && weaponId !== 'pistol';
}

function updateTracerTransform(t: TracerSlot): void {
  const p = Math.min(1, Math.max(0, t.life / t.ttl));
  const headDist = Math.min(t.totalDist, t.totalDist * Math.min(1, 0.42 + p * 3.8));
  const tailDist = t.totalDist * (p * p);
  const len = Math.max(0.08, headDist - tailDist);
  const midDist = (headDist + tailDist) * 0.5;
  t.mesh.position.copy(t.start).addScaledVector(t.dir, midDist);
  const thick = t.thickness * (1 - p * 0.72);
  t.mesh.scale.set(thick, thick, len);
}

function orientAlongDir(mesh: THREE.Mesh, dir: THREE.Vector3): void {
  if (dir.z < -0.99999) {
    mesh.quaternion.set(0, 1, 0, 0);
  } else {
    mesh.quaternion.setFromUnitVectors(TRACER_Z_AXIS, dir);
  }
}

export const FX = {
  group: null as THREE.Group | null,
  tracerGeo: null as THREE.BoxGeometry | null,
  tracers: [] as TracerSlot[],
  tracerIdx: 0,
  muzzleCores: [] as MuzzleSparkSlot[],
  muzzleCoreIdx: 0,
  muzzleSparks: [] as MuzzleSparkSlot[],
  muzzleSparkIdx: 0,
  muzzleSmokes: [] as MuzzleSmokeSlot[],
  muzzleSmokeIdx: 0,
  deathShards: [] as DeathShardSlot[],
  deathShardIdx: 0,
  booms: [] as BoomSlot[],
  boomIdx: 0,

  init(scene: THREE.Scene): void {
    if (this.group) {
      scene.add(this.group);
      return;
    }
    this.group = new THREE.Group();
    scene.add(this.group);

    // Pre-allocate 48 shared-geometry 3D volumetric tracer streaks (0 runtime allocation)
    this.tracerGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < TRACER_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe484, fog: false });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.tracers.push({
        mesh,
        mat,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3(0, 0, -1),
        totalDist: 1,
        thickness: 0.032,
        life: 0,
        ttl: 0.09,
        active: false,
      });
    }

    // Pre-allocate muzzle ignition spark cores (shared octahedron + unlit flash material)
    const coreGeo = new THREE.OctahedronGeometry(1, 0);
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffe078, fog: false });
    for (let i = 0; i < MUZZLE_CORE_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(coreGeo, coreMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.muzzleCores.push({
        mesh,
        vel: new THREE.Vector3(),
        baseScale: 0.05,
        isCore: true,
        life: 0,
        ttl: 0.05,
        active: false,
      });
    }

    // Pre-allocate flying powder spark embers (shared BoxGeometry)
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffb84d, fog: false });
    for (let i = 0; i < MUZZLE_SPARK_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(this.tracerGeo, sparkMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.muzzleSparks.push({
        mesh,
        vel: new THREE.Vector3(),
        baseScale: 0.012,
        isCore: false,
        life: 0,
        ttl: 0.11,
        active: false,
      });
    }

    // Pre-allocate small unlit low-poly smoke puffs leaving the barrel
    const smokeGeo = new THREE.IcosahedronGeometry(1, 0);
    const smokeMatLight = new THREE.MeshBasicMaterial({ color: 0xd6dbe0 });
    const smokeMatMid = new THREE.MeshBasicMaterial({ color: 0xb4bbc4 });
    for (let i = 0; i < MUZZLE_SMOKE_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(smokeGeo, i % 2 === 0 ? smokeMatLight : smokeMatMid);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.muzzleSmokes.push({
        mesh,
        vel: new THREE.Vector3(),
        startScale: 0.022,
        peakScale: 0.085,
        life: 0,
        ttl: 0.28,
        active: false,
      });
    }

    // Pre-allocate 36 unlit death burst shards (0 runtime allocation)
    for (let i = 0; i < DEATH_SHARD_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff5a48 });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.deathShards.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        baseScale: 0.08,
        life: 0,
        ttl: 0.34,
        active: false,
      });
    }

    // Pre-allocate 6 minimal unlit explosion flashes
    const boomGeo = new THREE.SphereGeometry(1, 8, 6);
    const boomMat = new THREE.MeshBasicMaterial({ color: 0xffa63d, fog: false });
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(boomGeo, boomMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.booms.push({ mesh, ttl: 0, maxTtl: 0.2, radius: 1, active: false });
    }
    initExplosionFX(scene);
  },

  tracer(from: THREE.Vector3, to: THREE.Vector3, color?: number): void {
    if (!this.tracers.length) return;
    TRACER_DIR.subVectors(to, from);
    const dist = TRACER_DIR.length();
    if (!Number.isFinite(dist) || dist < 0.08) return;
    TRACER_DIR.multiplyScalar(1 / dist);

    const slot = this.tracers[this.tracerIdx++ % this.tracers.length];
    slot.start.copy(from);
    slot.dir.copy(TRACER_DIR);
    slot.totalDist = dist;
    slot.thickness = Math.min(0.055, Math.max(0.03, 0.028 + dist * 0.0005));
    slot.life = 0;
    slot.ttl = Math.min(0.135, Math.max(0.085, 0.085 + dist * 0.0007));
    slot.active = true;

    slot.mat.color.setHex(color ?? 0xffe484);
    orientAlongDir(slot.mesh, TRACER_DIR);
    updateTracerTransform(slot);
    slot.mesh.visible = true;
  },

  muzzleBurst(pos: THREE.Vector3, dir: THREE.Vector3, scale = 1): void {
    if (!this.muzzleCores.length || !this.muzzleSmokes.length) return;
    BURST_FWD.copy(dir);
    if (BURST_FWD.lengthSq() < 1e-6) return;
    BURST_FWD.normalize();

    const refUp = Math.abs(BURST_FWD.y) > 0.92 ? BURST_ALT_UP : BURST_WORLD_UP;
    BURST_RIGHT.crossVectors(BURST_FWD, refUp).normalize();
    BURST_UP.crossVectors(BURST_RIGHT, BURST_FWD).normalize();

    // 1) Crisp muzzle ignition flash/spark core right at barrel exit
    const core = this.muzzleCores[this.muzzleCoreIdx++ % this.muzzleCores.length];
    core.mesh.position.copy(pos).addScaledVector(BURST_FWD, 0.045 * scale);
    orientAlongDir(core.mesh, BURST_FWD);
    core.mesh.rotateZ(Math.random() * Math.PI * 2);
    core.vel.copy(BURST_FWD).multiplyScalar(2.6 * scale);
    core.baseScale = 0.048 * scale;
    core.life = 0;
    core.ttl = 0.052;
    core.active = true;
    core.mesh.scale.set(core.baseScale, core.baseScale, core.baseScale * 2.5);
    core.mesh.visible = true;

    // 2) 3 hot powder spark embers jetting outward from the barrel
    for (let i = 0; i < 3; i++) {
      const sp = this.muzzleSparks[this.muzzleSparkIdx++ % this.muzzleSparks.length];
      sp.mesh.position.copy(pos).addScaledVector(BURST_FWD, 0.03 * scale);
      const rx = (Math.random() - 0.5) * 2.8;
      const ry = (Math.random() - 0.5) * 2.8;
      const spd = 6.5 + Math.random() * 4.5;
      sp.vel
        .copy(BURST_FWD)
        .multiplyScalar(spd)
        .addScaledVector(BURST_RIGHT, rx)
        .addScaledVector(BURST_UP, ry);
      orientAlongDir(sp.mesh, sp.vel);
      sp.baseScale = (0.01 + Math.random() * 0.005) * scale;
      sp.life = 0;
      sp.ttl = 0.08 + Math.random() * 0.05;
      sp.active = true;
      sp.mesh.scale.set(sp.baseScale, sp.baseScale, sp.baseScale * 3.8);
      sp.mesh.visible = true;
    }

    // 3) 3 small expanding & dissipating smoke puffs drifting forward/upward from the muzzle
    for (let i = 0; i < 3; i++) {
      const sm = this.muzzleSmokes[this.muzzleSmokeIdx++ % this.muzzleSmokes.length];
      sm.mesh.position
        .copy(pos)
        .addScaledVector(BURST_FWD, (0.04 + i * 0.055) * scale)
        .addScaledVector(BURST_RIGHT, (Math.random() - 0.5) * 0.025 * scale)
        .addScaledVector(BURST_UP, (Math.random() - 0.5) * 0.025 * scale);
      sm.mesh.rotation.set(Math.random() * 3.14, Math.random() * 3.14, Math.random() * 3.14);
      const fwdSpd = (1.6 + i * 0.9 + Math.random() * 0.7) * scale;
      sm.vel
        .copy(BURST_FWD)
        .multiplyScalar(fwdSpd)
        .addScaledVector(BURST_RIGHT, (Math.random() - 0.5) * 0.65)
        .addScaledVector(BURST_UP, (Math.random() - 0.5) * 0.45);
      sm.vel.y += 0.45 + Math.random() * 0.45;
      sm.startScale = (0.018 + i * 0.005) * scale;
      sm.peakScale = (0.055 + i * 0.02 + Math.random() * 0.018) * scale;
      sm.life = 0;
      sm.ttl = 0.22 + i * 0.045 + Math.random() * 0.06;
      sm.active = true;
      sm.mesh.scale.setScalar(sm.startScale);
      sm.mesh.visible = true;
    }
  },

  deathBurst(pos: THREE.Vector3, color = 0xff5a48): void {
    if (!this.deathShards.length) return;
    for (let i = 0; i < 6; i++) {
      const sh = this.deathShards[this.deathShardIdx++ % this.deathShards.length];
      sh.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.25,
        pos.y + (Math.random() - 0.5) * 0.3,
        pos.z + (Math.random() - 0.5) * 0.25
      );
      sh.mesh.rotation.set(Math.random() * 3.14, Math.random() * 3.14, Math.random() * 3.14);
      sh.vel.set((Math.random() - 0.5) * 4.8, 1.8 + Math.random() * 2.8, (Math.random() - 0.5) * 4.8);
      sh.mat.color.setHex(i % 2 === 0 ? color : 0xb8241c);
      sh.baseScale = 0.065 + Math.random() * 0.055;
      sh.life = 0;
      sh.ttl = 0.28 + Math.random() * 0.14;
      sh.active = true;
      sh.mesh.scale.setScalar(sh.baseScale);
      sh.mesh.visible = true;
    }
  },

  explosion(pos: THREE.Vector3, radius: number): void {
    spawnExplosionFX(pos, radius);
    if (!this.booms.length) return;
    const slot = this.booms[this.boomIdx++ % this.booms.length];
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(radius * 0.45);
    slot.mesh.visible = true;
    slot.ttl = 0.18;
    slot.maxTtl = 0.18;
    slot.radius = radius;
    slot.active = true;
  },

  update(dt: number): void {
    updateExplosionFX(dt);
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.life += dt;
      if (t.life >= t.ttl) {
        t.active = false;
        t.mesh.visible = false;
      } else {
        updateTracerTransform(t);
      }
    }
    for (let i = 0; i < this.muzzleCores.length; i++) {
      const c = this.muzzleCores[i];
      if (!c.active) continue;
      c.life += dt;
      if (c.life >= c.ttl) {
        c.active = false;
        c.mesh.visible = false;
      } else {
        const k = 1 - c.life / c.ttl;
        c.mesh.position.addScaledVector(c.vel, dt);
        const s = c.baseScale * k;
        c.mesh.scale.set(s, s, s * 2.4);
      }
    }
    for (let i = 0; i < this.muzzleSparks.length; i++) {
      const sp = this.muzzleSparks[i];
      if (!sp.active) continue;
      sp.life += dt;
      if (sp.life >= sp.ttl) {
        sp.active = false;
        sp.mesh.visible = false;
      } else {
        const k = 1 - sp.life / sp.ttl;
        sp.vel.y -= 9.8 * dt;
        sp.mesh.position.addScaledVector(sp.vel, dt);
        const s = sp.baseScale * (0.35 + k * 0.65);
        sp.mesh.scale.set(s, s, s * 3.4 * k + 0.005);
      }
    }
    for (let i = 0; i < this.muzzleSmokes.length; i++) {
      const sm = this.muzzleSmokes[i];
      if (!sm.active) continue;
      sm.life += dt;
      if (sm.life >= sm.ttl) {
        sm.active = false;
        sm.mesh.visible = false;
      } else {
        const p = sm.life / sm.ttl;
        const drag = Math.max(0, 1 - dt * 5.2);
        sm.vel.multiplyScalar(drag);
        sm.vel.y += 0.55 * dt;
        sm.mesh.position.addScaledVector(sm.vel, dt);
        sm.mesh.rotation.x += dt * 1.4;
        sm.mesh.rotation.y += dt * 1.1;
        // Expand quickly over first 30% then shrink smoothly away to avoid transparent overdraw
        const s =
          p < 0.3
            ? sm.startScale + (sm.peakScale - sm.startScale) * (p / 0.3)
            : sm.peakScale * Math.max(0, 1 - (p - 0.3) / 0.7);
        sm.mesh.scale.setScalar(Math.max(0.002, s));
      }
    }
    for (let i = 0; i < this.deathShards.length; i++) {
      const sh = this.deathShards[i];
      if (!sh.active) continue;
      sh.life += dt;
      if (sh.life >= sh.ttl) {
        sh.active = false;
        sh.mesh.visible = false;
      } else {
        const k = 1 - sh.life / sh.ttl;
        sh.vel.y -= 14 * dt;
        sh.mesh.position.addScaledVector(sh.vel, dt);
        sh.mesh.rotation.x += dt * 7;
        sh.mesh.rotation.y += dt * 5;
        sh.mesh.scale.setScalar(Math.max(0.005, sh.baseScale * k));
      }
    }
    for (let i = 0; i < this.booms.length; i++) {
      const b = this.booms[i];
      if (!b.active) continue;
      b.ttl -= dt;
      if (b.ttl <= 0) {
        b.active = false;
        b.mesh.visible = false;
      } else {
        const k = 1 - b.ttl / b.maxTtl;
        b.mesh.scale.setScalar(b.radius * (0.35 + k * 0.6));
      }
    }
  },

  clear(): void {
    for (let i = 0; i < this.tracers.length; i++) {
      this.tracers[i].active = false;
      this.tracers[i].mesh.visible = false;
    }
    for (let i = 0; i < this.muzzleCores.length; i++) {
      this.muzzleCores[i].active = false;
      this.muzzleCores[i].mesh.visible = false;
    }
    for (let i = 0; i < this.muzzleSparks.length; i++) {
      this.muzzleSparks[i].active = false;
      this.muzzleSparks[i].mesh.visible = false;
    }
    for (let i = 0; i < this.muzzleSmokes.length; i++) {
      this.muzzleSmokes[i].active = false;
      this.muzzleSmokes[i].mesh.visible = false;
    }
    for (let i = 0; i < this.deathShards.length; i++) {
      this.deathShards[i].active = false;
      this.deathShards[i].mesh.visible = false;
    }
    for (let i = 0; i < this.booms.length; i++) {
      this.booms[i].active = false;
      this.booms[i].mesh.visible = false;
    }
    clearExplosionFX();
  },
};
