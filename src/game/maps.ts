import { rand } from './core';
import { addCylinder, barrier, block, COLLIDERS, container, crateStack } from './world';

export interface MapLook {
  sky: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  ground: number;
  wall: number;
}

export interface MapDef {
  id: string;
  name: string;
  size: number;
  wallH: number;
  desc: string;
  br?: boolean;
  skirt: number;
  flags: [number, number][];
  look: MapLook;
  build: (half: number) => void;
}

function seededRand(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wallRun(
  axis: 'x' | 'z',
  fixed: number,
  from: number,
  to: number,
  h: number,
  color: number,
  openings?: { c: number; w: number; type: 'door' | 'window' }[],
  t = 0.55
): void {
  const ops = (openings || []).slice().sort((a, b) => a.c - b.c);
  const seg = (a: number, b: number, y0: number, y1: number) => {
    const len = b - a;
    if (len < 0.05 || y1 - y0 < 0.05) return;
    const mid = (a + b) / 2;
    if (axis === 'x') block(mid, y0, fixed, len, y1 - y0, t, color);
    else block(fixed, y0, mid, t, y1 - y0, len, color);
  };
  let cur = from;
  for (const o of ops) {
    const a = o.c - o.w / 2;
    const b = o.c + o.w / 2;
    seg(cur, a, 0, h);
    if (o.type === 'window') {
      seg(a, b, 0, 1.0);
      seg(a, b, 2.2, h);
    } else {
      seg(a, b, Math.min(h - 0.5, 2.35), h);
    }
    cur = b;
  }
  seg(cur, to, 0, h);
}

function stairRun(
  x: number,
  z: number,
  dir: 'n' | 's' | 'e' | 'w',
  steps: number,
  rise: number,
  run: number,
  width: number,
  color: number
): void {
  const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0;
  const dz = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
  for (let i = 0; i < steps; i++) {
    const sx = x + dx * (i + 0.5) * run;
    const sz = z + dz * (i + 0.5) * run;
    const w = dx ? run + 0.04 : width;
    const d = dz ? run + 0.04 : width;
    block(sx, i * rise, sz, w, rise, d, color);
  }
}

function house(
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  door: string,
  colors: { wall: number; roof: number; stair?: number },
  opts?: { doorW?: number; windows?: boolean; parapet?: boolean; stairs?: 'n' | 's' | 'e' | 'w' }
): void {
  const t = 0.55;
  const gap = opts?.doorW || 3.6;
  const has = (side: string) => door.indexOf(side) >= 0;
  const ops = (side: string, len: number) => {
    const o: { c: number; w: number; type: 'door' | 'window' }[] = [];
    if (has(side)) o.push({ c: 0, w: gap, type: 'door' });
    else if (opts?.windows !== false && len > 7) {
      o.push({ c: -len * 0.22, w: 2.2, type: 'window' });
      if (len > 10) o.push({ c: len * 0.24, w: 2.2, type: 'window' });
    }
    return o;
  };
  const shift = (arr: { c: number; w: number; type: 'door' | 'window' }[], base: number) =>
    arr.map((o) => ({ c: base + o.c, w: o.w, type: o.type }));

  wallRun('x', cz - d / 2, cx - w / 2, cx + w / 2, h, colors.wall, shift(ops('n', w), cx), t);
  wallRun('x', cz + d / 2, cx - w / 2, cx + w / 2, h, colors.wall, shift(ops('s', w), cx), t);
  wallRun('z', cx - w / 2, cz - d / 2, cz + d / 2, h, colors.wall, shift(ops('w', d), cz), t);
  wallRun('z', cx + w / 2, cz - d / 2, cz + d / 2, h, colors.wall, shift(ops('e', d), cz), t);

  block(cx, h, cz, w + 0.7, 0.4, d + 0.7, colors.roof);
  const top = h + 0.4;
  if (opts?.parapet !== false) {
    const ps = 0.5;
    if (opts?.stairs !== 'n') block(cx, top, cz - d / 2 - 0.1, w * 0.9, ps, 0.35, colors.wall);
    if (opts?.stairs !== 's') block(cx, top, cz + d / 2 + 0.1, w * 0.9, ps, 0.35, colors.wall);
    if (opts?.stairs !== 'w') block(cx - w / 2 - 0.1, top, cz, 0.35, ps, d * 0.9, colors.wall);
    if (opts?.stairs !== 'e') block(cx + w / 2 + 0.1, top, cz, 0.35, ps, d * 0.9, colors.wall);
  }
  if (opts?.stairs) {
    const steps = Math.ceil(top / 0.46);
    const rise = top / steps;
    const run = 1.0;
    const width = 2.0;
    const s = opts.stairs;
    if (s === 'e' || s === 'w') {
      const sx = cx + (s === 'e' ? 1 : -1) * (w / 2 + 0.35 + width / 2);
      stairRun(sx, cz - d / 2 + 0.5, 's', steps, rise, run, width, colors.stair || colors.wall);
    } else {
      const sz = cz + (s === 's' ? 1 : -1) * (d / 2 + 0.35 + width / 2);
      stairRun(cx - w / 2 + 0.5, sz, 'e', steps, rise, run, width, colors.stair || colors.wall);
    }
  }
}

function truckProp(cx: number, cz: number, alongX: boolean, bodyCol: number, cabCol: number): void {
  const L = 5.2;
  const W = 2.3;
  const bw = alongX ? L : W;
  const bd = alongX ? W : L;
  block(cx, 0.35, cz, bw, 1.9, bd, bodyCol);
  const off = alongX ? [L / 2 + 0.9, 0] : [0, L / 2 + 0.9];
  block(cx + off[0], 0.35, cz + off[1], alongX ? 1.8 : W, 2.3, alongX ? W : 1.8, cabCol);
  for (const s of [-1, 1]) {
    for (const f of [-1.4, 1.4]) {
      if (alongX) block(cx + f, 0, cz + s * (W / 2 + 0.05), 0.9, 0.9, 0.3, 0x1a1a1a, { solid: false });
      else block(cx + s * (W / 2 + 0.05), 0, cz + f, 0.3, 0.9, 0.9, 0x1a1a1a, { solid: false });
    }
  }
}

function marketStall(cx: number, cz: number, alongX: boolean, clothCol: number, woodCol: number): void {
  const w = alongX ? 3.2 : 1.6;
  const d = alongX ? 1.6 : 3.2;
  block(cx, 0, cz, w, 1.0, d, woodCol);
  const px = alongX ? 1.5 : 0.7;
  const pz = alongX ? 0.7 : 1.5;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      block(cx + sx * px, 0, cz + sz * pz, 0.12, 2.5, 0.12, woodCol, { solid: false });
    }
  }
  block(cx, 2.5, cz, w + 0.6, 0.1, d + 0.6, clothCol, { solid: false });
}

function buildYard(half: number): void {
  const C_CONC = 0x9aa0a8;
  const C_DARK = 0x626870;
  const C_BLUE = 0x45739c;
  const C_RED = 0x9e4b42;
  const C_GREY = 0x7b838c;
  const C_RUST = 0xa86730;
  const C_SAND = 0xa69472;

  const bx = 0;
  const bz = 0;
  const bw = 16;
  const bd = 12;
  const bh = 3.2;
  block(bx - bw / 2 + 2.5, 0, bz - bd / 2, 5, bh, 0.6, C_CONC);
  block(bx + bw / 2 - 2.5, 0, bz - bd / 2, 5, bh, 0.6, C_CONC);
  block(bx - bw / 2 + 2.5, 0, bz + bd / 2, 5, bh, 0.6, C_CONC);
  block(bx + bw / 2 - 2.5, 0, bz + bd / 2, 5, bh, 0.6, C_CONC);
  block(bx - bw / 2, 0, bz, 0.6, bh, bd - 1.2, C_CONC);
  block(bx + bw / 2, 0, bz, 0.6, bh, bd - 1.2, C_CONC);
  block(bx, bh, bz, bw + 1.2, 0.5, bd + 1.2, C_DARK);
  barrier(bx - 4, bz - 3.6, 5, false, bh + 0.5);
  barrier(bx + 4.6, bz + 3.4, 4.4, true, bh + 0.5);
  block(bx - 4, 0, bz, 0.7, bh, 0.7, C_DARK);
  block(bx + 4, 0, bz, 0.7, bh, 0.7, C_DARK);
  for (let i = 0; i < 7; i++) {
    block(bx - bw / 2 - 1.4, i * 0.46, bz + 3 - i * 1.1, 2.4, 0.46, 1.15, C_DARK);
  }

  const shanty = (cx: number, cz: number, w: number, d: number, h: number, door: 'w' | 'e') => {
    block(cx, 0, cz - d / 2, w, h, 0.55, C_DARK);
    block(cx, 0, cz + d / 2, w, h, 0.55, C_DARK);
    if (door === 'w') {
      block(cx - w / 2, 0, cz, 0.55, h, d, C_DARK);
      block(cx + w / 2 - 1.2, 0, cz - d / 2 + 1.4, 0.55, h, 2.8, C_DARK);
      block(cx + w / 2 - 1.2, 0, cz + d / 2 - 1.4, 0.55, h, 2.8, C_DARK);
    } else {
      block(cx + w / 2, 0, cz, 0.55, h, d, C_DARK);
      block(cx - w / 2 + 1.2, 0, cz - d / 2 + 1.4, 0.55, h, 2.8, C_DARK);
      block(cx - w / 2 + 1.2, 0, cz + d / 2 - 1.4, 0.55, h, 2.8, C_DARK);
    }
    block(cx, h, cz, w + 0.8, 0.4, d + 0.8, C_DARK);
  };
  shanty(-26, -24, 12, 10, 3.4, 'e');
  shanty(26, 24, 12, 10, 3.4, 'w');
  shanty(-26, 24, 10, 9, 3.0, 'e');
  shanty(26, -24, 10, 9, 3.0, 'w');

  container(-12, -10, 12, 2.6, 2.6, C_BLUE, 0);
  container(12, 10, 12, 2.6, 2.6, C_RED, 0);
  container(-14, 12, 2.6, 10, 2.6, C_GREY, 0);
  container(14, -12, 2.6, 10, 2.6, C_BLUE, 0);
  container(-12, -10, 12, 2.6, 2.6, C_RUST, 2.6);
  container(12, 10, 12, 2.6, 2.6, C_RUST, 2.6);
  container(0, -20, 14, 2.6, 2.6, C_RED, 0);
  container(0, 20, 14, 2.6, 2.6, C_BLUE, 0);

  crateStack(-6, 14, 3, 1.5);
  crateStack(7, -16, 2, 1.5);
  crateStack(-20, 0, 2, 1.6);
  crateStack(21, 2, 3, 1.4);
  crateStack(-3, -16, 2, 1.4);
  crateStack(4, 17, 2, 1.4);
  crateStack(-32, -8, 2, 1.5);
  crateStack(32, 9, 2, 1.5);

  barrier(-8, -6, 6, false);
  barrier(8, 6, 6, false);
  barrier(-6, 8, 5, true);
  barrier(6, -8, 5, true);
  barrier(-18, 16, 7, false);
  barrier(18, -16, 7, false);
  barrier(-18, -18, 7, true);
  barrier(18, 18, 7, true);
  barrier(-30, 12, 6, false);
  barrier(30, -12, 6, false);

  for (const [sx, sz] of [
    [-9, 0],
    [9, 0],
    [0, -9],
    [0, 9],
  ]) {
    block(sx, 0, sz, 3, 0.8, 0.9, C_SAND);
    block(sx, 0, sz + 1, 2.2, 1.5, 0.9, C_SAND);
  }

  // Seeded barrels so map layout stays clean & consistent
  const rnd = seededRand(42);
  for (let i = 0; i < 24; i++) {
    const x = -half + 5 + rnd() * (2 * half - 10);
    const z = -half + 5 + rnd() * (2 * half - 10);
    let bad = false;
    for (const c of COLLIDERS) {
      if (x > c.minX - 1 && x < c.maxX + 1 && z > c.minZ - 1 && z < c.maxZ + 1) {
        bad = true;
        break;
      }
    }
    if (bad) continue;
    addCylinder(x, 0, z, 0.42, 1.1, 0x2f6b4f, true);
  }

  // Lightweight skyline silhouettes
  for (let i = 0; i < 28; i++) {
    const a = rand(0, Math.PI * 2);
    const r = rand(58, 120);
    const w = rand(8, 20);
    const h = rand(10, 44);
    const d = rand(8, 20);
    block(Math.cos(a) * r, 0, Math.sin(a) * r, w, h, d, 0x404957, { solid: false, rotY: rand(0, 3) });
  }
}

function towerWall(
  axis: 'x' | 'z',
  fixed: number,
  from: number,
  to: number,
  baseY: number,
  h: number,
  color: number,
  openings?: { c: number; w: number; type: 'door' | 'window' }[]
): void {
  const segs = (openings || []).slice().sort((a, b) => a.c - b.c);
  const put = (a: number, b: number, y0: number, y1: number) => {
    const len = b - a;
    if (len < 0.05 || y1 - y0 < 0.05) return;
    const mid = (a + b) / 2;
    if (axis === 'x') block(mid, y0, fixed, len, y1 - y0, 0.5, color);
    else block(fixed, y0, mid, 0.5, y1 - y0, len, color);
  };
  let cur = from;
  for (const o of segs) {
    const a = o.c - o.w / 2;
    const b = o.c + o.w / 2;
    put(cur, a, baseY, baseY + h);
    if (o.type === 'window') {
      put(a, b, baseY, baseY + 1.1);
      put(a, b, baseY + h - 1.1, baseY + h);
    }
    cur = b;
  }
  put(cur, to, baseY, baseY + h);
}

function towerFloorWalls(cx: number, cz: number, w: number, d: number, baseY: number, h: number, color: number): void {
  const doorW = 3.4;
  const winW = 2.8;
  towerWall('x', cz + d / 2, cx - w / 2, cx + w / 2, baseY, h, color, [{ c: cx, w: doorW, type: 'door' }]);
  towerWall('x', cz - d / 2, cx - w / 2, cx + w / 2, baseY, h, color, [{ c: cx, w: doorW, type: 'door' }]);
  towerWall('z', cx + w / 2, cz - d / 2, cz + d / 2, baseY, h, color, [
    { c: cz - d * 0.24, w: winW, type: 'window' },
    { c: cz + d * 0.24, w: winW, type: 'window' },
  ]);
  towerWall('z', cx - w / 2, cz - d / 2, cz + d / 2, baseY, h, color, [
    { c: cz - d * 0.24, w: winW, type: 'window' },
    { c: cz + d * 0.24, w: winW, type: 'window' },
  ]);
}

function towerRoofParapet(cx: number, cz: number, w: number, d: number, baseY: number, h: number, color: number): void {
  towerWall('x', cz + d / 2, cx - w / 2, cx + w / 2, baseY, h, color, [{ c: cx, w: 3.4, type: 'door' }]);
  towerWall('x', cz - d / 2, cx - w / 2, cx + w / 2, baseY, h, color, []);
  towerWall('z', cx + w / 2, cz - d / 2, cz + d / 2, baseY, h, color, []);
  towerWall('z', cx - w / 2, cz - d / 2, cz + d / 2, baseY, h, color, []);
}

function towerFlight(
  x: number,
  z: number,
  dir: 'n' | 's' | 'e' | 'w',
  baseY: number,
  steps: number,
  rise: number,
  run: number,
  width: number,
  color: number
): void {
  const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0;
  const dz = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
  for (let i = 0; i < steps; i++) {
    const sx = x + dx * (i + 0.5) * run;
    const sz = z + dz * (i + 0.5) * run;
    const bw = dx ? run + 0.04 : width;
    const bd = dz ? run + 0.04 : width;
    block(sx, baseY + i * rise, sz, bw, rise, bd, color);
  }
}

function towerLanding(cx: number, cz: number, topY: number, color: number): void {
  block(cx, topY - 0.25, cz, 3.4, 0.25, 1.0, color);
}

export const MAPS: Record<string, MapDef> = {
  yard: {
    id: 'yard',
    name: 'WAREHOUSE YARD',
    size: 76,
    wallH: 9,
    desc: 'Compact industrial arena. Fast fights around a central blockhouse.',
    skirt: 0x26292e,
    flags: [
      [-24, 3],
      [0, 0],
      [24, -3],
    ],
    look: {
      sky: 0x7c97b0,
      fog: 0x7c97b0,
      fogNear: 75,
      fogFar: 185,
      ground: 0x383b40,
      wall: 0x626870,
    },
    build: buildYard,
  },

  outpost: {
    id: 'outpost',
    name: 'DUSTLINE OUTPOST',
    size: 130,
    wallH: 9,
    desc: 'Big desert village. Houses, a market street, rooftops and a sniper tower.',
    skirt: 0xb99a6a,
    flags: [
      [-38, 4],
      [0, 10],
      [38, -4],
    ],
    look: {
      sky: 0xb8cee0,
      fog: 0xdcc59e,
      fogNear: 95,
      fogFar: 250,
      ground: 0xc2a374,
      wall: 0xa68960,
    },
    build() {
      const adobe = 0xd1b386;
      const adobeDark = 0xab8e65;
      const roof = 0x8a7052;
      const wall = 0xb59a72;
      const wood = 0x6b4a2a;
      const hm = { wall: adobe, roof, stair: adobeDark };

      const houses: [number, number, number, number, number, string, ('n' | 's' | 'e' | 'w') | null][] = [
        [-34, -40, 14, 11, 3.6, 's', 'e'],
        [-10, -44, 10, 9, 3.2, 'w', null],
        [14, -42, 12, 10, 3.4, 'sn', 'w'],
        [42, -38, 14, 12, 3.8, 'w', null],
        [-50, -14, 10, 12, 3.2, 'e', 's'],
        [-24, -18, 9, 9, 3.0, 'n', null],
        [24, -20, 10, 9, 3.2, 's', null],
        [50, -6, 10, 12, 3.4, 'wn', 'n'],
        [-46, 18, 12, 10, 3.4, 'e', null],
        [-20, 28, 10, 10, 3.2, 'ns', 'e'],
        [22, 30, 12, 10, 3.6, 'n', null],
        [46, 28, 14, 11, 3.4, 'w', 's'],
        [-6, 46, 10, 9, 3.0, 'e', null],
        [10, 50, 9, 8, 3.0, 'w', null],
        [-56, -44, 9, 9, 3.0, 'e', null],
      ];
      for (const h of houses) {
        house(h[0], h[1], h[2], h[3], h[4], h[5], hm, { stairs: h[6] || undefined });
      }

      block(0, 0, 0, 5.4, 0.8, 5.4, adobeDark);
      block(0, 0.8, 0, 2.4, 1.3, 2.4, adobe);
      for (const [bx, bz, r] of [
        [-7, -5, false],
        [7, 5, false],
        [-5, 7, true],
        [5, -7, true],
      ] as [number, number, boolean][]) {
        block(bx, 0, bz, r ? 0.5 : 4, 1.0, r ? 4 : 0.5, adobeDark);
      }

      const cloths = [0xa83a2e, 0x2e5a8a, 0xc9902f];
      [-44, -33, -22, 22, 33, 44].forEach((x, i) => {
        marketStall(x, i % 2 ? 7.5 : -7.5, true, cloths[i % 3], wood);
      });

      const truckA = 0x7a6a4a;
      const truckB = 0x4d6a52;
      truckProp(-14, 11, true, truckA, truckB);
      truckProp(13, -9, true, truckB, truckA);
      truckProp(-37, 6, false, truckA, truckA);
      truckProp(35, 10, false, truckB, truckB);
      truckProp(0, -28, true, truckA, truckB);
      truckProp(2, 33, true, truckB, truckA);

      const cxC = -44;
      const czC = 46;
      const cw = 22;
      const cd = 16;
      const ch = 2.8;
      wallRun('x', czC - cd / 2, cxC - cw / 2, cxC + cw / 2, ch, wall, [{ c: cxC - 1, w: 4, type: 'door' }], 0.7);
      wallRun('x', czC + cd / 2, cxC - cw / 2, cxC + cw / 2, ch, wall, [], 0.7);
      wallRun('z', cxC - cw / 2, czC - cd / 2, czC + cd / 2, ch, wall, [], 0.7);
      wallRun('z', cxC + cw / 2, czC - cd / 2, czC + cd / 2, ch, wall, [{ c: czC + 1, w: 4, type: 'door' }], 0.7);
      house(cxC - 6, czC + 2, 6, 6, 3.0, 'e', hm, { windows: false });
      crateStack(cxC + 5, czC - 3, 3, 1.5);
      crateStack(cxC + 7, czC + 4, 2, 1.4);

      const tx = 52;
      const tz = -54;
      for (const [lx, lz] of [
        [-2.2, -2.2],
        [2.2, -2.2],
        [-2.2, 2.2],
        [2.2, 2.2],
      ]) {
        block(tx + lx, 0, tz + lz, 0.7, 5.4, 0.7, wall);
      }
      block(tx, 5.4, tz, 6.4, 0.4, 6.4, roof);
      block(tx, 5.8, tz - 3, 6.4, 0.9, 0.3, wall);
      block(tx, 5.8, tz + 3, 6.4, 0.9, 0.3, wall);
      block(tx + 3, 5.8, tz, 0.3, 0.9, 6.4, wall);
      const tsteps = 12;
      stairRun(tx - 3.2 - tsteps * 1.0, tz + 0.5, 'e', tsteps, 5.8 / tsteps, 1.0, 2.0, adobeDark);

      const crates: [number, number, number, number][] = [
        [-16, -6, 2, 1.5],
        [18, 6, 3, 1.4],
        [-30, 14, 2, 1.5],
        [32, -16, 2, 1.5],
        [-8, 22, 3, 1.5],
        [8, -24, 2, 1.4],
        [-54, 4, 2, 1.5],
        [56, 10, 2, 1.4],
        [-28, -32, 2, 1.5],
        [30, 44, 2, 1.5],
        [-2, -52, 3, 1.4],
        [54, 50, 2, 1.5],
      ];
      for (const [x, z, n, sz] of crates) crateStack(x, z, n, sz);

      const barriers: [number, number, number, boolean][] = [
        [-12, 0, 5, true],
        [12, 2, 5, true],
        [-26, 6, 6, false],
        [28, -8, 6, false],
        [-40, -26, 7, false],
        [40, 18, 7, false],
        [4, 20, 5, true],
        [-4, -18, 5, true],
        [-58, 30, 6, true],
        [58, -30, 6, true],
      ];
      for (const [x, z, len, rot] of barriers) barrier(x, z, len, rot);

      for (const [sx, sz] of [
        [-30, 0],
        [30, 0],
        [0, -14],
        [0, 18],
      ]) {
        block(sx, 0, sz, 3, 0.8, 0.9, 0xa89573);
        block(sx, 0, sz + 1, 2.2, 1.5, 0.9, 0xa89573);
      }

      const rnd = seededRand(7);
      for (let i = 0; i < 20; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 82 + rnd() * 85;
        const w = 20 + rnd() * 35;
        const h = 4 + rnd() * 8;
        const d = 20 + rnd() * 35;
        block(Math.cos(a) * r, -1.2, Math.sin(a) * r, w, h, d, 0xc4a373, { solid: false, rotY: rnd() * 3 });
      }
    },
  },

  harbor: {
    id: 'harbor',
    name: 'HARBOR 9',
    size: 100,
    wallH: 9,
    desc: 'Container port. Tight lanes, warehouses and a crane in the middle.',
    skirt: 0x26313d,
    flags: [
      [-30, -13],
      [0, 0],
      [30, 13],
    ],
    look: {
      sky: 0x8998a8,
      fog: 0x8998a8,
      fogNear: 65,
      fogFar: 175,
      ground: 0x454b52,
      wall: 0x767c84,
    },
    build() {
      const rnd = seededRand(1309);
      const contCols = [0x45739c, 0x9e4b42, 0x437c4d, 0xbfa037, 0x8b949e, 0xc7cdd4, 0xa86730];
      const pickCol = () => contCols[Math.floor(rnd() * contCols.length)];
      const xs = [-39, -24, -9, 6, 21, 36];
      const rows: [number, number][] = [
        [-45, 0],
        [-37, 0],
        [-29, 0],
        [29, 1],
        [37, 1],
        [45, 1],
      ];
      for (const [rz, south] of rows) {
        for (const x of xs) {
          if (south && Math.abs(x) < 10) continue;
          if (rnd() < 0.28) continue;
          const rot = rnd() < 0.25;
          const w = rot ? 2.6 : 12;
          const d = rot ? 10 : 2.6;
          container(x, rz, w, d, 2.6, pickCol(), 0);
          if (rnd() < 0.35) container(x, rz, w, d, 2.6, pickCol(), 2.6);
        }
      }

      const hm = { wall: 0xa2a7ad, roof: 0x626b73 };
      house(-34, 0, 24, 16, 5.6, 'ew', hm, { doorW: 4.6, parapet: false });
      house(34, 0, 24, 16, 5.6, 'ew', hm, { doorW: 4.6, parapet: false });
      crateStack(-38, -4, 3, 1.5);
      crateStack(-30, 4, 2, 1.5);
      crateStack(-36, 5, 2, 1.4);
      crateStack(38, 4, 3, 1.5);
      crateStack(30, -4, 2, 1.5);
      crateStack(36, -5, 2, 1.4);

      house(0, 40, 16, 11, 4.0, 'n', { wall: 0xa2a7ad, roof: 0x626b73, stair: 0x767c84 }, { stairs: 'e' });

      const steel = 0xc29e38;
      for (const px of [-9, 9]) {
        for (const pz of [-6, 6]) block(px, 0, pz, 1.1, 8, 1.1, steel);
        block(px, 8, 0, 1.4, 1.1, 14, steel);
      }
      block(0, 9.1, 0, 20, 1.0, 1.6, steel);

      for (const [x, z, len, rot] of [
        [-14, 12, 5, false],
        [14, -12, 5, false],
        [-14, -12, 5, true],
        [14, 12, 5, true],
        [0, 16, 6, false],
        [0, -16, 6, false],
        [-4, -6, 4, true],
        [4, 6, 4, true],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }
      for (const [x, z, n, sz] of [
        [-18, 18, 2, 1.5],
        [18, -18, 2, 1.5],
        [-6, 12, 2, 1.4],
        [6, -12, 2, 1.4],
        [-20, -2, 3, 1.5],
        [20, 2, 3, 1.5],
      ]) {
        crateStack(x, z, n, sz);
      }

      for (const z of [-20, 20]) {
        block(0, 0, z - 0.7, 98, 0.05, 0.12, 0x889098, { solid: false });
        block(0, 0, z + 0.7, 98, 0.05, 0.12, 0x889098, { solid: false });
      }
      for (let x = -44; x <= 44; x += 8) block(x, 0, 0, 3, 0.02, 0.15, 0xdad5bd, { solid: false });

      for (let i = 0; i < 20; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 64 + rnd() * 70;
        const w = 6 + rnd() * 14;
        const h = 8 + rnd() * 34;
        const d = 6 + rnd() * 14;
        block(Math.cos(a) * r, 0, Math.sin(a) * r, w, h, d, 0x333c48, { solid: false, rotY: rnd() * 3 });
      }
    },
  },

  tower: {
    id: 'tower',
    name: 'BLACKOUT TOWER',
    size: 100,
    wallH: 9,
    desc: 'A 3-storey tower with exterior stairs to a rooftop nest, surrounded by a low yard.',
    skirt: 0x202429,
    flags: [
      [0, 0],
      [-32, -28],
      [32, 28],
    ],
    look: {
      sky: 0x4b5362,
      fog: 0x4b5362,
      fogNear: 65,
      fogFar: 185,
      ground: 0x373c44,
      wall: 0x565d66,
    },
    build() {
      const wallCol = 0x8f97a0;
      const slabCol = 0x4c525b;
      const stairCol = 0x6f767f;
      const trimCol = 0xd3742f;
      const lowCol = 0x6a7079;
      const cx = 0;
      const cz = 0;
      const w = 20;
      const d = 16;
      const fh = 3.8;
      const steps = 12;
      const rise = fh / steps;
      const run = 1.0;
      const stairW = 2.4;

      towerFloorWalls(cx, cz, w, d, 0, fh, wallCol);
      towerFloorWalls(cx, cz, w, d, fh, fh, wallCol);
      towerFloorWalls(cx, cz, w, d, fh * 2, fh, wallCol);
      block(cx, fh - 0.3, cz, w + 0.6, 0.3, d + 0.6, slabCol);
      block(cx, fh * 2 - 0.3, cz, w + 0.6, 0.3, d + 0.6, slabCol);
      block(cx, fh * 3 - 0.3, cz, w + 1.0, 0.3, d + 1.0, slabCol);
      for (const y of [fh, fh * 2]) block(cx, y - 0.08, cz, w + 0.7, 0.16, d + 0.7, trimCol, { solid: false });
      towerRoofParapet(cx, cz, w, d, fh * 3, 1.0, lowCol);

      towerFlight(cx, cz + d / 2 + steps * run, 'n', 0, steps, rise, run, stairW, stairCol);
      towerLanding(cx, cz + d / 2 + 0.5, fh, slabCol);
      towerFlight(cx, cz - d / 2 - steps * run, 's', fh, steps, rise, run, stairW, stairCol);
      towerLanding(cx, cz - d / 2 - 0.5, fh * 2, slabCol);
      towerFlight(cx, cz + d / 2 + steps * run, 'n', fh * 2, steps, rise, run, stairW, stairCol);
      towerLanding(cx, cz + d / 2 + 0.5, fh * 3, slabCol);

      crateStack(cx - 5, cz + 1, 2, 1.5, fh * 3);
      crateStack(cx + 4, cz - 3, 2, 1.4, fh * 3);
      barrier(cx + 2, cz + 4, 3, true, fh * 3);

      crateStack(cx - 4, cz - 2, 2, 1.5);
      crateStack(cx + 5, cz + 2, 2, 1.4);
      barrier(cx - 2, cz + 5, 3, false);

      const hm = { wall: wallCol, roof: slabCol };
      house(-34, -30, 11, 9, 3.2, 'e', hm);
      house(34, 28, 11, 9, 3.2, 'w', hm);
      house(-30, 30, 9, 8, 3.0, 'n', hm);
      house(30, -30, 9, 8, 3.0, 's', hm);

      container(-16, 14, 10, 2.6, 2.6, 0x45739c, 0);
      container(16, -14, 10, 2.6, 2.6, 0x9e4b42, 0);
      container(-7.5, -24, 9, 2.6, 2.6, 0x7b838c, 0);
      container(7.5, 24, 9, 2.6, 2.6, 0xa86730, 0);

      for (const [x, z, n, sz] of [
        [-12, -4, 2, 1.5],
        [12, 4, 2, 1.5],
        [-18, -16, 3, 1.4],
        [18, 16, 3, 1.4],
        [-8, 20, 2, 1.5],
        [8, -20, 2, 1.5],
        [-40, 4, 2, 1.5],
        [40, -4, 2, 1.5],
      ]) {
        crateStack(x, z, n, sz);
      }
      for (const [x, z, len, rot] of [
        [-10, 10, 5, false],
        [10, -10, 5, false],
        [-14, -10, 5, true],
        [14, 10, 5, true],
        [-6.5, 13, 4.5, false],
        [6.5, -13, 4.5, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      const rnd = seededRand(4821);
      for (let i = 0; i < 16; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 70 + rnd() * 60;
        const bw = 6 + rnd() * 12;
        const bh2 = 10 + rnd() * 30;
        const bd2 = 6 + rnd() * 12;
        block(Math.cos(a) * r, 0, Math.sin(a) * r, bw, bh2, bd2, 0x262b33, { solid: false });
      }
    },
  },

  killhouse: {
    id: 'killhouse',
    name: 'KILLHOUSE 24',
    size: 64,
    wallH: 8,
    desc: 'Ultra-fast CQC training range. Plywood breach rooms and dual steel catwalks.',
    skirt: 0x3b3a36,
    flags: [
      [-19, 0],
      [0, 0],
      [19, 0],
    ],
    look: {
      sky: 0xa2bfd6,
      fog: 0xaec6d9,
      fogNear: 70,
      fogFar: 180,
      ground: 0x52504c,
      wall: 0x4b4f57,
    },
    build() {
      const ply = 0xb58d58;
      const plyDark = 0x8f6c40;
      const steel = 0x3f4650;
      const trim = 0xd69a2d;
      const conc = 0x737880;

      // Central breach pavilion (open on all 4 sides, roof catwalk)
      wallRun('x', -6.5, -6.5, 6.5, 3.0, ply, [{ c: 0, w: 3.8, type: 'door' }], 0.45);
      wallRun('x', 6.5, -6.5, 6.5, 3.0, ply, [{ c: 0, w: 3.8, type: 'door' }], 0.45);
      wallRun('z', -6.5, -6.5, 6.5, 3.0, ply, [{ c: 0, w: 3.8, type: 'door' }], 0.45);
      wallRun('z', 6.5, -6.5, 6.5, 3.0, ply, [{ c: 0, w: 3.8, type: 'door' }], 0.45);
      // Center waist-high cover inside pavilion (leaves (0,0) clear)
      block(-3.3, 0, -3.3, 1.2, 1.1, 1.2, plyDark);
      block(3.3, 0, 3.3, 1.2, 1.1, 1.2, plyDark);

      // 4 corner breach bays with windows & doorways
      const hm = { wall: ply, roof: plyDark, stair: steel };
      house(-21, -15.5, 11, 9, 3.0, 'es', hm, { doorW: 3.2, parapet: false });
      house(21, 15.5, 11, 9, 3.0, 'wn', hm, { doorW: 3.2, parapet: false });
      house(-21, 15.5, 11, 9, 3.0, 'en', hm, { doorW: 3.2, parapet: false });
      house(21, -15.5, 11, 9, 3.0, 'ws', hm, { doorW: 3.2, parapet: false });

      // Raised North & South steel overlook catwalks
      for (const sz of [-25, 25]) {
        const sign = sz < 0 ? 1 : -1;
        block(0, 2.5, sz, 22, 0.3, 4.2, steel);
        block(0, 2.8, sz + sign * 1.95, 22, 0.85, 0.25, conc);
        // Support legs
        for (const px of [-10, 0, 10]) {
          block(px, 0, sz - sign * 1.7, 0.45, 2.5, 0.45, steel);
        }
        // Twin entry stairs from East & West ends
        stairRun(-11 - 6 * 0.9, sz, 'e', 6, 2.8 / 6, 0.9, 2.2, steel);
        stairRun(11 + 6 * 0.9, sz, 'w', 6, 2.8 / 6, 0.9, 2.2, steel);
      }

      // Flanking shoot-house partitions & crate stacks
      for (const [x, z, len, rot] of [
        [-11, 0, 4.5, true],
        [11, 0, 4.5, true],
        [0, -13, 5.5, false],
        [0, 13, 5.5, false],
        [-13, -10, 4.0, false],
        [13, 10, 4.0, false],
        [-13, 10, 4.0, false],
        [13, -10, 4.0, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      for (const [x, z, n, sz] of [
        [-8, -17, 2, 1.4],
        [8, 17, 2, 1.4],
        [-8, 17, 2, 1.4],
        [8, -17, 2, 1.4],
        [-25, 0, 2, 1.5],
        [25, 0, 2, 1.5],
      ]) {
        crateStack(x, z, n, sz);
      }

      // Tire stack barrels (solid) + painted lane lines (non-solid)
      for (const [bx, bz] of [
        [-15, -4],
        [-15, 4],
        [15, -4],
        [15, 4],
        [-5, -18],
        [5, 18],
      ]) {
        addCylinder(bx, 0, bz, 0.55, 1.05, 0x26292e, true);
      }
      block(0, 0, -11, 48, 0.03, 0.25, trim, { solid: false });
      block(0, 0, 11, 48, 0.03, 0.25, trim, { solid: false });

      // Outside compound observation towers & backdrop
      for (const [ox, oz] of [
        [-48, -40],
        [48, -40],
        [-48, 40],
        [48, 40],
        [0, -52],
        [0, 52],
      ]) {
        block(ox, 0, oz, 10, 14, 10, 0x5c6470, { solid: false });
      }
    },
  },

  arctic: {
    id: 'arctic',
    name: 'FROSTLINE STATION',
    size: 112,
    wallH: 9,
    desc: 'Snowbound polar research base with twin labs, cryo silos, and a raised helipad.',
    skirt: 0xc2d5e3,
    flags: [
      [-34, 12],
      [0, 0],
      [34, -12],
    ],
    look: {
      sky: 0xb7d5e8,
      fog: 0xcbe0ee,
      fogNear: 75,
      fogFar: 215,
      ground: 0xdce8f0,
      wall: 0x6f8494,
    },
    build() {
      const labWall = 0x5d7a8c;
      const labRoof = 0x3b4e5c;
      const trimOrange = 0xd96b27;
      const steel = 0x768896;
      const snow = 0xeff6fb;
      const ice = 0x9fc2d9;
      const darkPad = 0x3e4750;

      // Central Cryo Fuel Yard (2 large silos flanking open center lane)
      addCylinder(-9, 0, -7, 2.3, 4.8, 0xd8e0e6, true);
      addCylinder(9, 0, 7, 2.3, 4.8, 0xd8e0e6, true);
      block(-9, 4.8, -7, 3.4, 0.3, 3.4, trimOrange, { solid: false });
      block(9, 4.8, 7, 3.4, 0.3, 3.4, trimOrange, { solid: false });
      block(-12, 0, 7, 4.5, 1.5, 1.8, steel);
      block(12, 0, -7, 4.5, 1.5, 1.8, steel);

      // Raised Helipad Deck in North-Center (0, -28)
      const hx = 0;
      const hz = -28;
      block(hx, 0, hz, 18, 2.4, 16, darkPad);
      // Orange helipad border & H markings
      block(hx, 2.41, hz - 6.8, 14, 0.04, 0.35, trimOrange, { solid: false });
      block(hx, 2.41, hz + 6.8, 14, 0.04, 0.35, trimOrange, { solid: false });
      block(hx - 2.2, 2.41, hz, 0.6, 0.04, 5.2, 0xf2f6f8, { solid: false });
      block(hx + 2.2, 2.41, hz, 0.6, 0.04, 5.2, 0xf2f6f8, { solid: false });
      block(hx, 2.41, hz, 4.4, 0.04, 0.7, 0xf2f6f8, { solid: false });
      // Twin stair approaches to helipad
      stairRun(hx - 9 - 6 * 1.0, hz, 'e', 6, 2.4 / 6, 1.0, 2.8, steel);
      stairRun(hx + 9 + 6 * 1.0, hz, 'w', 6, 2.4 / 6, 1.0, 2.8, steel);
      crateStack(hx - 6, hz - 5, 2, 1.4, 2.4);
      crateStack(hx + 6, hz + 5, 2, 1.4, 2.4);

      // Modular Research Labs (West & East)
      const hm = { wall: labWall, roof: labRoof, stair: steel };
      house(-34, -8, 16, 12, 3.6, 'en', hm, { doorW: 3.8, stairs: 'w' });
      house(34, 8, 16, 12, 3.6, 'ws', hm, { doorW: 3.8, stairs: 'e' });
      house(-28, 30, 12, 10, 3.4, 'ne', hm, { doorW: 3.4 });
      house(28, -30, 12, 10, 3.4, 'sw', hm, { doorW: 3.4 });

      // South Supply Depot & Orange Cargo Containers
      house(0, 34, 18, 11, 3.8, 'ns', hm, { doorW: 4.2, parapet: false });
      container(-18, -22, 11, 2.6, 2.6, trimOrange, 0);
      container(18, 22, 11, 2.6, 2.6, trimOrange, 0);
      container(-38, 14, 2.6, 10, 2.6, labWall, 0);
      container(38, -14, 2.6, 10, 2.6, labWall, 0);

      // Comms Radar Tower in NE corner
      const rx = 40;
      const rz = -38;
      for (const [lx, lz] of [
        [-2, -2],
        [2, -2],
        [-2, 2],
        [2, 2],
      ]) {
        block(rx + lx, 0, rz + lz, 0.55, 5.2, 0.55, steel);
      }
      block(rx, 5.2, rz, 5.2, 0.35, 5.2, labRoof);
      block(rx, 5.55, rz, 1.2, 2.8, 1.2, steel, { solid: false });
      block(rx, 7.6, rz, 4.6, 2.6, 0.4, snow, { solid: false, rotY: 0.6 });

      // Snowdrifts & glacial ice cover blocks
      for (const [sx, sz, sw, sh, sd] of [
        [-14, -40, 8, 1.3, 4],
        [14, 40, 8, 1.3, 4],
        [-44, -36, 9, 2.2, 6],
        [44, 36, 9, 2.2, 6],
        [0, -14, 5, 1.0, 2.2],
        [0, 14, 5, 1.0, 2.2],
      ]) {
        block(sx, 0, sz, sw, sh, sd, snow);
        block(sx + 0.6, 0, sz + 0.4, sw * 0.55, sh + 0.4, sd * 0.55, ice);
      }

      for (const [x, z, len, rot] of [
        [-6, 4, 4.5, true],
        [6, -4, 4.5, true],
        [-20, 12, 6, false],
        [20, -12, 6, false],
        [-20, -6, 5, true],
        [20, 6, 5, true],
        [0, 22, 6, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      for (const [x, z, n, sz] of [
        [-24, 2, 2, 1.5],
        [24, -2, 2, 1.5],
        [-12, 22, 3, 1.4],
        [12, -22, 3, 1.4],
        [-42, 0, 2, 1.5],
        [42, 0, 2, 1.5],
      ]) {
        crateStack(x, z, n, sz);
      }

      // Distant jagged glacial peaks outside map
      const rnd = seededRand(9021);
      for (let i = 0; i < 24; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 74 + rnd() * 85;
        const w = 14 + rnd() * 26;
        const h = 12 + rnd() * 34;
        const d = 14 + rnd() * 26;
        block(Math.cos(a) * r, -1, Math.sin(a) * r, w, h, d, i % 2 ? 0xaec8dc : 0xd0e2ee, {
          solid: false,
          rotY: rnd() * 3,
        });
      }
    },
  },

  metro: {
    id: 'metro',
    name: 'TRANSIT CONCOURSE',
    size: 96,
    wallH: 9,
    desc: 'Brutalist rail depot with parked metro cars, ticket kiosks, and dual mezzanine decks.',
    skirt: 0x22272e,
    flags: [
      [-28, 0],
      [0, 0],
      [28, 0],
    ],
    look: {
      sky: 0x6c7c8e,
      fog: 0x6c7c8e,
      fogNear: 68,
      fogFar: 185,
      ground: 0x3a3f47,
      wall: 0x666d78,
    },
    build() {
      const conc = 0x8f9499;
      const darkConc = 0x525861;
      const trainBlue = 0x2e5e8c;
      const trainSilver = 0xb9c2cc;
      const brass = 0xc79238;
      const rail = 0x7a8088;

      // Helper for parked subway railcar with open walk-through doorways
      const metroCar = (cx: number, cz: number, len: number, col: number) => {
        const w = len;
        const d = 3.1;
        const h = 3.1;
        // Side walls with 2 doorways so players can cut through cars
        const ops = [
          { c: cx - len * 0.25, w: 2.4, type: 'door' as const },
          { c: cx + len * 0.25, w: 2.4, type: 'door' as const },
        ];
        wallRun('x', cz - d / 2, cx - w / 2, cx + w / 2, h, col, ops, 0.35);
        wallRun('x', cz + d / 2, cx - w / 2, cx + w / 2, h, col, ops, 0.35);
        block(cx - w / 2 + 0.2, 0, cz, 0.4, h, d, col);
        block(cx + w / 2 - 0.2, 0, cz, 0.4, h, d, col);
        block(cx, h, cz, w + 0.15, 0.32, d + 0.15, trainSilver);
        block(cx, 1.35, cz, w + 0.08, 0.18, d + 0.08, brass, { solid: false });
      };

      // Rail tracks at z = -15 and z = +15
      for (const rz of [-15, 15]) {
        block(0, 0, rz - 0.85, 92, 0.06, 0.16, rail, { solid: false });
        block(0, 0, rz + 0.85, 92, 0.06, 0.16, rail, { solid: false });
      }
      // 4 parked railcars staggered along the two tracks with wide crossing gaps
      metroCar(-23, -15, 18, trainBlue);
      metroCar(19, -15, 18, trainBlue);
      metroCar(-19, 15, 18, trainBlue);
      metroCar(23, 15, 18, trainBlue);

      // Raised North & South Mezzanine Overlooks (y = 2.6m)
      for (const sz of [-34, 34]) {
        const sign = sz < 0 ? 1 : -1;
        block(0, 0, sz, 66, 2.6, 10, darkConc);
        // Parapet railing facing center tracks (leave gaps for stairs)
        block(-19, 2.6, sz + sign * 4.8, 22, 0.9, 0.35, conc);
        block(19, 2.6, sz + sign * 4.8, 22, 0.9, 0.35, conc);
        // Twin front staircases down to trackside concourse + outer stairs
        stairRun(-3.2, sz + sign * (5 + 6 * 0.95), sign > 0 ? 'n' : 's', 6, 2.6 / 6, 0.95, 3.0, conc);
        stairRun(3.2, sz + sign * (5 + 6 * 0.95), sign > 0 ? 'n' : 's', 6, 2.6 / 6, 0.95, 3.0, conc);
        // Cover blocks up on mezzanine
        barrier(-18, sz, 4.5, true, 2.6);
        barrier(18, sz, 4.5, true, 2.6);
        crateStack(-27, sz - sign * 2, 2, 1.4, 2.6);
        crateStack(27, sz - sign * 2, 2, 1.4, 2.6);
      }

      // Brutalist canopy columns flanking the central platform
      for (const px of [-24, -12, 12, 24]) {
        for (const pz of [-8, 8]) {
          block(px, 0, pz, 1.1, 5.2, 1.1, conc);
        }
      }

      // Central Ticket Kiosks (offset from [0,0] so mid flag & spawn stay clean)
      const km = { wall: conc, roof: darkConc };
      house(-14, 0, 6.5, 5.0, 2.8, 'ew', km, { doorW: 2.8, windows: false, parapet: false });
      house(14, 0, 6.5, 5.0, 2.8, 'ew', km, { doorW: 2.8, windows: false, parapet: false });

      // Platform benches & barriers
      for (const [x, z, len, rot] of [
        [-5.2, -5.2, 3.2, false],
        [5.2, 5.2, 3.2, false],
        [-5.2, 5.2, 3.2, false],
        [5.2, -5.2, 3.2, false],
        [-36, -6, 5, true],
        [36, 6, 5, true],
        [-36, 6, 5, true],
        [36, -6, 5, true],
        [-12, -23, 5, false],
        [12, 23, 5, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      for (const [x, z, n, sz] of [
        [-20, 0, 2, 1.4],
        [20, 0, 2, 1.4],
        [-40, 0, 3, 1.5],
        [40, 0, 3, 1.5],
        [-35, -22, 2, 1.4],
        [35, 22, 2, 1.4],
      ]) {
        crateStack(x, z, n, sz);
      }

      // Brutalist station skyline outside
      const rnd = seededRand(3318);
      for (let i = 0; i < 22; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 64 + rnd() * 75;
        const w = 10 + rnd() * 18;
        const h = 10 + rnd() * 38;
        const d = 10 + rnd() * 18;
        block(Math.cos(a) * r, 0, Math.sin(a) * r, w, h, d, 0x2c323b, { solid: false });
      }
    },
  },

  ruins: {
    id: 'ruins',
    name: 'REDWOOD COMPOUND',
    size: 118,
    wallH: 9,
    desc: 'Mossy stone courtyard, watchtower, and bunker cabins beneath a deep forest canopy.',
    skirt: 0x2b3d25,
    flags: [
      [-36, -10],
      [0, 0],
      [36, 10],
    ],
    look: {
      sky: 0x8fb39b,
      fog: 0x99b8a2,
      fogNear: 68,
      fogFar: 205,
      ground: 0x3e5436,
      wall: 0x62695b,
    },
    build() {
      const stone = 0x7e8476;
      const stoneDark = 0x575d51;
      const wood = 0x6b4d31;
      const bark = 0x543c26;
      const leafA = 0x2e5e32;
      const leafB = 0x3c753d;
      const moss = 0x4f6b40;

      // Central Ancient Courtyard (open corners & wide archways around [0,0])
      wallRun('x', -11, -11, 11, 2.8, stone, [{ c: 0, w: 4.8, type: 'door' }], 0.7);
      wallRun('x', 11, -11, 11, 2.8, stone, [{ c: 0, w: 4.8, type: 'door' }], 0.7);
      wallRun('z', -11, -11, 11, 2.8, stone, [{ c: 0, w: 4.8, type: 'door' }], 0.7);
      wallRun('z', 11, -11, 11, 2.8, stone, [{ c: 0, w: 4.8, type: 'door' }], 0.7);
      // Courtyard moss pillars & low cover
      for (const [px, pz] of [
        [-6, -6],
        [6, -6],
        [-6, 6],
        [6, 6],
      ]) {
        addCylinder(px, 0, pz, 0.75, 4.0, stone, true);
      }
      block(-4.2, 0, 0, 1.1, 1.05, 3.2, stoneDark);
      block(4.2, 0, 0, 1.1, 1.05, 3.2, stoneDark);

      // Timber & Stone Outpost Cabins in 4 quadrants
      const hm = { wall: stone, roof: wood, stair: wood };
      house(-34, -30, 12, 10, 3.4, 'es', hm, { doorW: 3.4, stairs: 'n' });
      house(34, 30, 12, 10, 3.4, 'wn', hm, { doorW: 3.4, stairs: 's' });
      house(-36, 26, 11, 9, 3.2, 'en', hm, { doorW: 3.4 });
      house(36, -26, 11, 9, 3.2, 'ws', hm, { doorW: 3.4 });

      // Central North & South Timber Watchplatforms
      for (const [wx, wz, sdir] of [
        [0, -34, 'e'],
        [0, 34, 'w'],
      ] as [number, number, 'e' | 'w'][]) {
        for (const [lx, lz] of [
          [-2.6, -2.6],
          [2.6, -2.6],
          [-2.6, 2.6],
          [2.6, 2.6],
        ]) {
          block(wx + lx, 0, wz + lz, 0.65, 3.2, 0.65, wood);
        }
        block(wx, 3.2, wz, 6.4, 0.35, 6.4, wood);
        block(wx, 3.55, wz - 3.0, 6.2, 0.85, 0.25, stoneDark);
        block(wx, 3.55, wz + 3.0, 6.2, 0.85, 0.25, stoneDark);
        const dir = sdir === 'e' ? 'w' : 'e';
        const sx = wx + (sdir === 'e' ? 3.2 + 7 * 0.95 : -3.2 - 7 * 0.95);
        stairRun(sx, wz, dir, 7, 3.55 / 7, 0.95, 2.2, wood);
      }

      // Redwood Trees (solid trunk collider, high non-solid layered leaf canopy)
      const treeSpots: [number, number, number][] = [
        [-22, -14, 0.8],
        [22, 14, 0.8],
        [-20, 14, 0.75],
        [20, -14, 0.75],
        [-48, -6, 0.9],
        [48, 6, 0.9],
        [-46, 12, 0.85],
        [46, -12, 0.85],
        [-16, -42, 0.85],
        [16, 42, 0.85],
        [-22, 42, 0.8],
        [22, -42, 0.8],
        [-46, -44, 0.95],
        [46, 44, 0.95],
        [-46, 44, 0.9],
        [46, -44, 0.9],
      ];
      for (let i = 0; i < treeSpots.length; i++) {
        const [tx, tz, r] = treeSpots[i];
        const th = 9.5 + (i % 3) * 1.6;
        addCylinder(tx, 0, tz, r, th, bark, true);
        block(tx, th - 2.6, tz, 6.4, 2.2, 6.4, i % 2 ? leafA : leafB, { solid: false });
        block(tx, th - 0.6, tz, 4.4, 2.0, 4.4, i % 2 ? leafB : leafA, { solid: false });
      }

      // Fallen logs, mossy stone blocks & crates along woodland lanes
      for (const [lx, lz, w, d] of [
        [-24, 0, 1.1, 6.0],
        [24, 0, 1.1, 6.0],
        [-12, -22, 5.4, 1.1],
        [12, 22, 5.4, 1.1],
        [-12, 22, 5.4, 1.1],
        [12, -22, 5.4, 1.1],
      ]) {
        block(lx, 0, lz, w, 1.0, d, bark);
        block(lx, 1.0, lz, w * 0.7, 0.14, d * 0.7, moss, { solid: false });
      }

      for (const [x, z, n, sz] of [
        [-28, -16, 2, 1.5],
        [28, 16, 2, 1.5],
        [-16, 6, 2, 1.4],
        [16, -6, 2, 1.4],
        [-42, -18, 3, 1.4],
        [42, 18, 3, 1.4],
      ]) {
        crateStack(x, z, n, sz);
      }

      // Dense outer forest ring outside playable perimeter
      const rnd = seededRand(5512);
      for (let i = 0; i < 32; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 70 + rnd() * 75;
        const tx = Math.cos(a) * r;
        const tz = Math.sin(a) * r;
        const th = 12 + rnd() * 14;
        addCylinder(tx, 0, tz, 1.1, th, bark, false);
        block(tx, th - 3.5, tz, 8, 5, 8, i % 2 ? leafA : leafB, { solid: false, rotY: rnd() * 3 });
      }
    },
  },

  ironvalley: {
    id: 'ironvalley',
    name: 'IRONVALLEY',
    size: 624,
    wallH: 10,
    br: true,
    desc: '8x Erangel & Verdansk valley: downtown core, airfield, shipyard, military base, quarry & river towns.',
    skirt: 0x3b4d31,
    flags: [
      [-180, 0],
      [0, 0],
      [180, 0],
    ],
    look: {
      sky: 0x9ec0d6,
      fog: 0xb7cedb,
      fogNear: 210,
      fogFar: 560,
      ground: 0x4b633c,
      wall: 0x5c645a,
    },
    build() {
      const conc = 0x8d9399;
      const concDark = 0x585f66;
      const brick = 0x945b47;
      const roof = 0x484f57;
      const wood = 0x705133;
      const bark = 0x523922;
      const leaf = 0x356936;
      const road = 0x3a3e44;
      const steel = 0x646f7a;

      // Cross-valley paved highways & outer ring loop connecting all POIs
      block(0, 0, 0, 608, 0.04, 8.5, road, { solid: false });
      block(0, 0, 0, 8.5, 0.04, 608, road, { solid: false });
      block(0, 0, -185, 380, 0.04, 7.0, road, { solid: false });
      block(0, 0, 185, 380, 0.04, 7.0, road, { solid: false });
      block(-185, 0, 0, 7.0, 0.04, 380, road, { solid: false });
      block(185, 0, 0, 7.0, 0.04, 380, road, { solid: false });
      for (let i = -288; i <= 288; i += 14) {
        block(i, 0.01, 0, 5.2, 0.03, 0.25, 0xd8c982, { solid: false });
        block(0, 0.01, i, 0.25, 0.03, 5.2, 0xd8c982, { solid: false });
      }

      // Downtown City Plaza near center-west & center-east
      const city = { wall: conc, roof: concDark, stair: concDark };
      const town = { wall: brick, roof, stair: wood };
      house(-28, 22, 16, 12, 4.0, 'es', city, { doorW: 3.8, stairs: 'n' });
      house(-52, 24, 14, 12, 3.8, 'en', town, { doorW: 3.6, stairs: 'w' });
      house(-28, 48, 14, 11, 3.8, 'ns', town, { doorW: 3.6 });
      house(28, -22, 16, 12, 4.0, 'wn', city, { doorW: 3.8, stairs: 's' });
      house(52, -24, 14, 12, 3.8, 'ws', town, { doorW: 3.6, stairs: 'e' });
      house(28, -48, 14, 11, 3.8, 'ns', town, { doorW: 3.6 });

      // Central Crossroads Memorial Plaza (open center for endgames)
      for (const [cx, cz] of [
        [-14, -14],
        [14, 14],
        [-14, 14],
        [14, -14],
      ]) {
        block(cx, 0, cz, 5.5, 1.3, 1.2, concDark);
      }

      // Inner NW Military Compound (-66, -64)
      wallRun('x', -86, -88, -44, 3.0, concDark, [{ c: -66, w: 6, type: 'door' }], 0.8);
      wallRun('x', -42, -88, -44, 3.0, concDark, [{ c: -66, w: 6, type: 'door' }], 0.8);
      wallRun('z', -88, -86, -42, 3.0, concDark, [{ c: -64, w: 6, type: 'door' }], 0.8);
      wallRun('z', -44, -86, -42, 3.0, concDark, [{ c: -64, w: 6, type: 'door' }], 0.8);
      house(-72, -68, 16, 11, 3.8, 'es', city, { doorW: 4.0, stairs: 'n' });
      house(-56, -56, 14, 10, 3.6, 'wn', city, { doorW: 3.8 });
      container(-74, -50, 11, 2.6, 2.6, 0x437c4d, 0);
      container(-56, -74, 11, 2.6, 2.6, 0x45739c, 0);

      // Inner SE Industrial Lumber & Depot Yard (66, 64)
      house(64, 58, 22, 14, 4.8, 'nw', { wall: 0x737d87, roof: concDark }, { doorW: 4.4, parapet: false });
      house(78, 82, 13, 10, 3.4, 'nw', town, { doorW: 3.4, stairs: 's' });
      container(48, 74, 12, 2.6, 2.6, 0x9e4b42, 0);
      container(48, 74, 12, 2.6, 2.6, 0xa86730, 2.6);
      container(82, 46, 2.6, 12, 2.6, 0x45739c, 0);

      // Inner NE Radio Hill & SW Farmstead
      house(68, -68, 15, 11, 3.8, 'ws', town, { doorW: 3.8, stairs: 'e' });
      house(86, -48, 11, 10, 3.4, 'w', town, { doorW: 3.4 });
      addCylinder(52, 0, -76, 2.4, 5.2, 0x9aa2aa, true);
      addCylinder(58, 0, -76, 2.4, 5.2, 0x9aa2aa, true);
      house(-68, 68, 14, 11, 3.6, 'en', town, { doorW: 3.6, stairs: 'w' });
      house(-86, 48, 11, 10, 3.4, 'e', town, { doorW: 3.4 });
      house(0, 82, 15, 11, 3.6, 'n', city, { doorW: 3.6, stairs: 'e' });
      house(0, -82, 15, 11, 3.6, 's', city, { doorW: 3.6, stairs: 'w' });

      // === OUTER 8x EXPANSION POIs ===

      // 1. Far NW Airfield & Hangars (-215, -215)
      block(-215, 0, -238, 136, 0.04, 14, road, { solid: false });
      for (let rx = -270; rx <= -160; rx += 16) block(rx, 0.01, -238, 6, 0.03, 0.4, 0xebeff2, { solid: false });
      house(-250, -210, 22, 15, 5.0, 'ns', { wall: steel, roof: concDark }, { doorW: 5.2, parapet: false });
      house(-205, -210, 22, 15, 5.0, 'ns', { wall: steel, roof: concDark }, { doorW: 5.2, parapet: false });
      house(-164, -206, 14, 12, 4.2, 'ws', city, { doorW: 3.8, stairs: 'e' });
      addCylinder(-162, 0, -264, 2.8, 5.6, 0x9aa2aa, true);
      addCylinder(-172, 0, -264, 2.8, 5.6, 0x9aa2aa, true);
      container(-232, -262, 12, 2.6, 2.6, 0x437c4d, 0);
      container(-202, -262, 12, 2.6, 2.6, 0x45739c, 0);
      truckProp(-230, -238, true, 0x5c6e58, 0x3b4a39);

      // 2. Far NE Power Plant & Quarry (215, -215)
      for (const [sx, sz] of [
        [200, -240],
        [226, -240],
        [200, -214],
        [226, -214],
      ]) {
        addCylinder(sx, 0, sz, 4.2, 8.0, conc, true);
        block(sx, 8.0, sz, 5.2, 0.35, 5.2, concDark, { solid: false });
      }
      house(248, -196, 18, 14, 4.2, 'wn', city, { doorW: 4.2, stairs: 's' });
      house(182, -182, 15, 11, 3.8, 'es', town, { doorW: 3.8 });
      container(216, -172, 12, 2.6, 2.6, 0xa86730, 0);
      container(238, -262, 12, 2.6, 2.6, 0x9e4b42, 0);
      barrier(214, -194, 7, false);

      // 3. Far SE Port Shipyard & Container Yard (215, 215)
      house(192, 224, 24, 15, 5.0, 'ew', { wall: 0x737d87, roof: concDark }, { doorW: 4.8, parapet: false });
      house(246, 200, 20, 14, 4.6, 'ns', city, { doorW: 4.4, stairs: 'w' });
      const portCols = [0x45739c, 0x9e4b42, 0x437c4d, 0xbfa037, 0xa86730];
      for (let ci = 0; ci < 5; ci++) {
        const cx = 178 + (ci % 3) * 26;
        const cz = 172 + Math.floor(ci / 3) * 16;
        container(cx, cz, 12, 2.6, 2.6, portCols[ci % portCols.length], 0);
        if (ci % 2 === 0) container(cx, cz, 12, 2.6, 2.6, portCols[(ci + 2) % portCols.length], 2.6);
      }
      for (const px of [210, 228]) {
        for (const pz of [246, 258]) block(px, 0, pz, 1.2, 8.5, 1.2, 0xc29e38);
        block(px, 8.5, 252, 1.4, 1.1, 14, 0xc29e38);
      }
      block(219, 9.6, 252, 22, 1.0, 1.6, 0xc29e38);

      // 4. Far SW Metro Town & Hospital (-215, 215)
      house(-215, 222, 22, 15, 4.2, 'nes', city, { doorW: 4.2, stairs: 'w' });
      house(-250, 205, 15, 11, 3.8, 'e', town, { doorW: 3.6, stairs: 'n' });
      house(-178, 205, 15, 11, 3.8, 'w', town, { doorW: 3.6, stairs: 's' });
      house(-215, 256, 16, 12, 3.8, 'n', city, { doorW: 3.8 });
      house(-252, 248, 14, 11, 3.6, 'en', town, { doorW: 3.6 });
      house(-178, 248, 14, 11, 3.6, 'wn', town, { doorW: 3.6 });
      marketStall(-215, 198, true, 0xa83a2e, wood);
      truckProp(-235, 185, true, 0xe8edf2, 0x9e4b42);

      // 5. Four Cardinal Outer Villages & Checkpoints
      house(-18, -225, 16, 12, 3.8, 'es', town, { doorW: 3.8, stairs: 'n' });
      house(20, -238, 14, 11, 3.6, 'ws', city, { doorW: 3.6 });
      house(-18, 225, 16, 12, 3.8, 'en', town, { doorW: 3.8, stairs: 's' });
      house(20, 238, 14, 11, 3.6, 'wn', city, { doorW: 3.6 });
      house(-235, -20, 16, 12, 3.8, 'se', town, { doorW: 3.8, stairs: 'w' });
      house(-245, 22, 14, 11, 3.6, 'ne', city, { doorW: 3.6 });
      house(235, -20, 16, 12, 3.8, 'sw', city, { doorW: 3.8, stairs: 'e' });
      house(245, 22, 14, 11, 3.6, 'nw', town, { doorW: 3.6 });

      // Highway convoy trucks & mid-field barns
      truckProp(-24, 0, true, 0x5c6e58, 0x3b4a39);
      truckProp(28, 0, true, 0x7a6a4a, 0x4d5a42);
      truckProp(0, -34, false, 0x626870, 0x45739c);
      truckProp(0, 36, false, 0x8b5a42, 0x5c4234);
      truckProp(-135, 0, true, 0x5c6e58, 0x3b4a39);
      truckProp(135, 0, true, 0x7a6a4a, 0x4d5a42);
      truckProp(0, -145, false, 0x626870, 0x45739c);
      truckProp(0, 145, false, 0x8b5a42, 0x5c4234);

      const rnd = seededRand(8101);
      // Natural trees & granite boulders across the vast 8x valley
      for (let i = 0; i < 165; i++) {
        const tx = -296 + rnd() * 592;
        const tz = -296 + rnd() * 592;
        if (Math.abs(tx) < 12 || Math.abs(tz) < 12) continue;
        if (Math.abs(Math.abs(tx) - 185) < 9 || Math.abs(Math.abs(tz) - 185) < 9) continue;
        let blocked = false;
        for (const c of COLLIDERS) {
          if (tx > c.minX - 4 && tx < c.maxX + 4 && tz > c.minZ - 4 && tz < c.maxZ + 4) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        if (i % 3 === 0) {
          block(tx, 0, tz, 3.0 + rnd() * 2.5, 1.5 + rnd() * 1.1, 2.6 + rnd() * 2.5, 0x737980);
        } else {
          const th = 9.0 + rnd() * 5;
          addCylinder(tx, 0, tz, 0.75, th, bark, true);
          block(tx, th - 2.6, tz, 6.2, 2.6, 6.2, leaf, { solid: false });
        }
      }

      for (const [bx, bz, n, sz] of [
        [-10, 40, 2, 1.5],
        [12, -40, 2, 1.5],
        [-42, -16, 2, 1.5],
        [42, 16, 2, 1.5],
        [-84, 0, 3, 1.5],
        [84, 0, 3, 1.5],
        [-130, -130, 3, 1.5],
        [130, 130, 3, 1.5],
        [-130, 130, 3, 1.5],
        [130, -130, 3, 1.5],
      ]) {
        crateStack(bx, bz, n, sz);
      }

      // Outer mountain skyline ridges beyond 624m boundary
      for (let i = 0; i < 38; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 355 + rnd() * 210;
        block(Math.cos(a) * r, -1, Math.sin(a) * r, 38 + rnd() * 64, 20 + rnd() * 48, 38 + rnd() * 64, 0x475946, {
          solid: false,
          rotY: rnd() * 3,
        });
      }
    },
  },

  scorchbasin: {
    id: 'scorchbasin',
    name: 'SCORCH BASIN',
    size: 624,
    wallH: 10,
    br: true,
    desc: '8x Miramar badlands: central oasis, mega-refineries, canyon estates, rail depot & mesa towers.',
    skirt: 0xb39162,
    flags: [
      [-180, 20],
      [0, 0],
      [180, -20],
    ],
    look: {
      sky: 0xc8dced,
      fog: 0xe3cca6,
      fogNear: 220,
      fogFar: 580,
      ground: 0xc7a777,
      wall: 0xa6875c,
    },
    build() {
      const adobe = 0xd6b889;
      const adobeDark = 0xaa8b60;
      const roof = 0x876c4d;
      const rust = 0x9e5932;
      const steel = 0x6c757e;
      const mesa = 0xb5885b;
      const road = 0x8c7758;

      const hm = { wall: adobe, roof, stair: adobeDark };

      // Desert highway & outer canyon ring trail
      block(0, 0, 0, 608, 0.04, 8.5, road, { solid: false });
      block(0, 0, 0, 8.5, 0.04, 608, road, { solid: false });
      block(0, 0, -185, 380, 0.04, 7.0, road, { solid: false });
      block(0, 0, 185, 380, 0.04, 7.0, road, { solid: false });
      block(-185, 0, 0, 7.0, 0.04, 380, road, { solid: false });
      block(185, 0, 0, 7.0, 0.04, 380, road, { solid: false });

      // Central Oasis Plaza & Market
      block(0, 0, 0, 7.5, 0.7, 7.5, adobeDark);
      for (const x of [-28, -16, 16, 28]) {
        marketStall(x, x > 0 ? 11 : -11, true, x % 16 === 0 ? 0xa83a2e : 0x2e5a8a, 0x6b4a2a);
      }

      // Inner Valley Settlements
      const settlements: [number, number, number, number, number, string, ('n' | 's' | 'e' | 'w') | null][] = [
        [-34, -32, 16, 12, 3.8, 'es', 'n'],
        [-58, -28, 12, 10, 3.4, 'ew', null],
        [34, 32, 16, 12, 3.8, 'wn', 's'],
        [58, 28, 12, 10, 3.4, 'ew', null],
        [-72, 58, 18, 14, 4.0, 'ne', 'w'],
        [-52, 74, 12, 10, 3.4, 'nw', null],
        [72, -58, 18, 14, 4.0, 'sw', 'e'],
        [52, -74, 12, 10, 3.4, 'se', null],
        [0, -78, 15, 11, 3.8, 'se', null],
        [0, 78, 15, 11, 3.8, 'nw', null],
        [-84, 0, 14, 11, 3.6, 'e', 's'],
        [84, 0, 14, 11, 3.6, 'w', 'n'],
      ];
      for (const h of settlements) {
        house(h[0], h[1], h[2], h[3], h[4], h[5], hm, { stairs: h[6] || undefined });
      }

      // Inner Oil Refinery Compound (-64, -68)
      for (const [sx, sz] of [
        [-72, -76],
        [-58, -76],
        [-72, -60],
        [-58, -60],
      ]) {
        addCylinder(sx, 0, sz, 3.2, 6.2, steel, true);
        block(sx, 6.2, sz, 4.2, 0.28, 4.2, rust, { solid: false });
      }
      house(-42, -68, 14, 11, 4.0, 'ws', { wall: steel, roof: rust, stair: steel }, { doorW: 3.8, stairs: 'n' });

      // Inner Sniper Overlook Towers
      for (const [tx, tz] of [
        [66, 68],
        [-24, 44],
        [-210, 140],
        [210, -140],
      ]) {
        for (const [lx, lz] of [
          [-2.5, -2.5],
          [2.5, -2.5],
          [-2.5, 2.5],
          [2.5, 2.5],
        ]) {
          block(tx + lx, 0, tz + lz, 0.7, 5.2, 0.7, adobeDark);
        }
        block(tx, 5.2, tz, 6.8, 0.4, 6.8, roof);
        block(tx, 5.6, tz - 3.1, 6.8, 0.9, 0.3, adobe);
        block(tx, 5.6, tz + 3.1, 6.8, 0.9, 0.3, adobe);
        stairRun(tx - 3.4 - 11 * 1.0, tz, 'e', 11, 5.6 / 11, 1.0, 2.2, adobeDark);
      }

      // === OUTER 8x DESERT REGIONS ===

      // 1. Far NW Mega Petrochemical Refinery (-215, -215)
      for (const [sx, sz] of [
        [-235, -238],
        [-212, -238],
        [-235, -212],
        [-212, -212],
        [-190, -238],
        [-190, -212],
      ]) {
        addCylinder(sx, 0, sz, 3.6, 7.2, steel, true);
        block(sx, 7.2, sz, 4.6, 0.32, 4.6, rust, { solid: false });
      }
      house(-245, -182, 20, 13, 4.4, 'ne', { wall: steel, roof: rust, stair: steel }, { doorW: 4.2, stairs: 'w' });
      container(-180, -182, 12, 2.6, 2.6, rust, 0);
      container(-180, -182, 12, 2.6, 2.6, steel, 2.6);

      // 2. Far NE Canyon Hacienda Estate (215, -215)
      wallRun('x', -245, 185, 245, 3.0, adobeDark, [{ c: 215, w: 6.5, type: 'door' }], 0.8);
      wallRun('x', -185, 185, 245, 3.0, adobeDark, [{ c: 215, w: 6.5, type: 'door' }], 0.8);
      wallRun('z', 185, -245, -185, 3.0, adobeDark, [{ c: -215, w: 6.5, type: 'door' }], 0.8);
      wallRun('z', 245, -245, -185, 3.0, adobeDark, [{ c: -215, w: 6.5, type: 'door' }], 0.8);
      house(215, -215, 20, 14, 4.2, 'nesw', hm, { doorW: 4.0, stairs: 'n' });
      house(170, -230, 14, 11, 3.6, 'es', hm, { doorW: 3.6 });
      house(258, -200, 14, 11, 3.6, 'ws', hm, { doorW: 3.6 });

      // 3. Far SE Desert Rail Yard & Depot (215, 215)
      house(205, 205, 22, 14, 4.6, 'nw', { wall: steel, roof, stair: steel }, { doorW: 4.4, stairs: 'e' });
      house(242, 232, 16, 12, 3.8, 'wn', hm, { doorW: 3.8 });
      house(178, 242, 14, 11, 3.6, 'ne', hm, { doorW: 3.6 });
      container(235, 185, 12, 2.6, 2.6, rust, 0);
      container(205, 248, 12, 2.6, 2.6, 0xbfa037, 0);
      truckProp(222, 226, true, 0x7a6a4a, 0x5c4f38);

      // 4. Far SW Pueblo Ruins & Oasis (-215, 215)
      house(-205, 210, 18, 13, 4.0, 'es', hm, { doorW: 4.0, stairs: 'n' });
      house(-240, 230, 16, 12, 3.8, 'ne', hm, { doorW: 3.6 });
      house(-180, 245, 15, 11, 3.6, 'nw', hm, { doorW: 3.6, stairs: 'w' });
      house(-235, 185, 14, 10, 3.4, 'se', hm, { doorW: 3.4 });
      marketStall(-212, 234, true, 0xa83a2e, 0x6b4a2a);
      marketStall(-226, 234, true, 0xc9902f, 0x6b4a2a);

      // 5. Four Cardinal Desert Outposts
      house(0, -235, 16, 12, 3.8, 'sew', hm, { doorW: 3.8, stairs: 'n' });
      house(0, 235, 16, 12, 3.8, 'new', hm, { doorW: 3.8, stairs: 's' });
      house(-235, 0, 16, 12, 3.8, 'nes', hm, { doorW: 3.8, stairs: 'w' });
      house(235, 0, 16, 12, 3.8, 'nws', hm, { doorW: 3.8, stairs: 'e' });

      // Convoy trucks & sandstone mesa boulders
      truckProp(-46, 0, true, 0x7a6a4a, 0x5c4f38);
      truckProp(46, 0, true, 0x4d6a52, 0x7a6a4a);
      truckProp(0, -44, false, 0x8a5b3e, 0x62432e);
      truckProp(0, 44, false, 0x6e7362, 0x4b4f43);
      truckProp(-135, 0, true, 0x7a6a4a, 0x5c4f38);
      truckProp(135, 0, true, 0x4d6a52, 0x7a6a4a);

      const rnd = seededRand(4119);
      for (let i = 0; i < 145; i++) {
        const rx = -296 + rnd() * 592;
        const rz = -296 + rnd() * 592;
        if (Math.abs(rx) < 12 || Math.abs(rz) < 12) continue;
        if (Math.abs(Math.abs(rx) - 185) < 9 || Math.abs(Math.abs(rz) - 185) < 9) continue;
        let bad = false;
        for (const c of COLLIDERS) {
          if (rx > c.minX - 4.5 && rx < c.maxX + 4.5 && rz > c.minZ - 4.5 && rz < c.maxZ + 4.5) {
            bad = true;
            break;
          }
        }
        if (bad) continue;
        block(rx, 0, rz, 3.6 + rnd() * 5.2, 1.5 + rnd() * 2.6, 3.4 + rnd() * 5.0, mesa);
      }

      for (const [x, z, len, rot] of [
        [-22, -14, 6, false],
        [22, 14, 6, false],
        [-22, 14, 6, true],
        [22, -14, 6, true],
        [-48, 34, 7, false],
        [48, -34, 7, false],
        [-130, 0, 7, true],
        [130, 0, 7, true],
        [0, -130, 7, false],
        [0, 130, 7, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      // Outer canyon mesas
      for (let i = 0; i < 36; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 355 + rnd() * 220;
        block(Math.cos(a) * r, -1, Math.sin(a) * r, 38 + rnd() * 64, 20 + rnd() * 52, 38 + rnd() * 64, mesa, {
          solid: false,
          rotY: rnd() * 3,
        });
      }
    },
  },

  blacksite: {
    id: 'blacksite',
    name: 'BLACKSITE ISLAND',
    size: 480,
    wallH: 10,
    br: true,
    desc: '8x fortified island: central prison citadel, naval drydocks, bio-labs, radar cliffs & helipads.',
    skirt: 0x1d3142,
    flags: [
      [-136, -24],
      [0, 0],
      [136, 24],
    ],
    look: {
      sky: 0x84a5be,
      fog: 0x94b0c4,
      fogNear: 180,
      fogFar: 460,
      ground: 0x4b5159,
      wall: 0x69717a,
    },
    build() {
      const conc = 0x8c939b;
      const concDark = 0x4f565f;
      const steel = 0x646f7a;
      const trim = 0xd3742f;
      const road = 0x3b4048;
      const hm = { wall: conc, roof: concDark, stair: steel };

      // Island perimeter road ring & main crossways
      block(0, 0, 0, 464, 0.04, 7.5, road, { solid: false });
      block(0, 0, 0, 7.5, 0.04, 464, road, { solid: false });
      block(0, 0, -135, 280, 0.04, 6.5, road, { solid: false });
      block(0, 0, 135, 280, 0.04, 6.5, road, { solid: false });
      block(-135, 0, 0, 6.5, 0.04, 280, road, { solid: false });
      block(135, 0, 0, 6.5, 0.04, 280, road, { solid: false });

      // Central 2-level Fortress / Prison Courtyard Block (cx=0, cz=0)
      wallRun('x', -14, -18, 18, 3.8, conc, [{ c: 0, w: 5.2, type: 'door' }], 0.7);
      wallRun('x', 14, -18, 18, 3.8, conc, [{ c: 0, w: 5.2, type: 'door' }], 0.7);
      wallRun('z', -18, -14, 14, 3.8, conc, [{ c: 0, w: 5.2, type: 'door' }], 0.7);
      wallRun('z', 18, -14, 14, 3.8, conc, [{ c: 0, w: 5.2, type: 'door' }], 0.7);
      for (const [px, pz] of [
        [-9, -7],
        [9, -7],
        [-9, 7],
        [9, 7],
      ]) {
        block(px, 0, pz, 1.3, 3.8, 1.3, concDark);
      }
      barrier(-6, 0, 4.5, true);
      barrier(6, 0, 4.5, true);

      // Side Prison Wings with Roof Stairs
      house(-28, 0, 14, 18, 3.8, 'ew', hm, { doorW: 4.0, stairs: 'n' });
      house(28, 0, 14, 18, 3.8, 'ew', hm, { doorW: 4.0, stairs: 's' });

      // Inner Harbor Docks & Cargo Containers
      const contCols = [0x45739c, 0x9e4b42, 0x437c4d, 0xbfa037, 0xa86730];
      const rnd = seededRand(6161);
      for (const cx of [-52, -30, -8, 14, 36, 54]) {
        for (const cz of [-56, -42]) {
          if (rnd() < 0.2) continue;
          const col = contCols[Math.floor(rnd() * contCols.length)];
          container(cx, cz, 12, 2.6, 2.6, col, 0);
          if (rnd() < 0.4) container(cx, cz, 12, 2.6, 2.6, contCols[Math.floor(rnd() * contCols.length)], 2.6);
        }
      }
      house(-58, -18, 16, 12, 4.2, 'es', hm, { doorW: 4.0, parapet: false });
      house(58, -18, 16, 12, 4.2, 'ws', hm, { doorW: 4.0, parapet: false });

      // South Helipad #1 & Command Bunkers
      for (const [hx, hz] of [
        [0, 46],
        [-170, 168],
      ]) {
        block(hx, 0, hz, 20, 2.2, 16, concDark);
        block(hx - 2.2, 2.21, hz, 0.65, 0.04, 5.2, 0xf2f6f8, { solid: false });
        block(hx + 2.2, 2.21, hz, 0.65, 0.04, 5.2, 0xf2f6f8, { solid: false });
        block(hx, 2.21, hz, 4.4, 0.04, 0.7, 0xf2f6f8, { solid: false });
        block(hx, 2.21, hz - 7.0, 16, 0.04, 0.35, trim, { solid: false });
        stairRun(hx - 10 - 5 * 1.0, hz, 'e', 5, 2.2 / 5, 1.0, 2.8, steel);
        stairRun(hx + 10 + 5 * 1.0, hz, 'w', 5, 2.2 / 5, 1.0, 2.8, steel);
      }

      house(-50, 44, 16, 12, 3.6, 'ne', hm, { doorW: 3.8, stairs: 'w' });
      house(50, 44, 16, 12, 3.6, 'nw', hm, { doorW: 3.8, stairs: 'e' });
      house(-32, 68, 14, 10, 3.4, 'ne', hm, { doorW: 3.4 });
      house(32, 68, 14, 10, 3.4, 'nw', hm, { doorW: 3.4 });

      // === OUTER 8x ISLAND SECTORS ===

      // 1. Far NW Chemical Bio-Lab (-168, -168)
      house(-168, -162, 20, 14, 4.2, 'es', hm, { doorW: 4.2, stairs: 'n' });
      house(-196, -186, 15, 11, 3.8, 'es', hm, { doorW: 3.8 });
      for (const [tx, tz] of [
        [-144, -188],
        [-156, -188],
        [-144, -174],
        [-156, -174],
      ]) {
        addCylinder(tx, 0, tz, 2.5, 5.2, steel, true);
        block(tx, 5.2, tz, 3.4, 0.25, 3.4, trim, { solid: false });
      }

      // 2. Far NE Naval Shipyard & Drydock (168, -168)
      house(162, -182, 22, 14, 4.8, 'ws', hm, { doorW: 4.4, parapet: false });
      house(192, -152, 16, 12, 4.0, 'wn', hm, { doorW: 3.8, stairs: 'e' });
      for (let ci = 0; ci < 6; ci++) {
        const cx = 148 + (ci % 3) * 20;
        const cz = -150 - Math.floor(ci / 3) * 14;
        container(cx, cz, 12, 2.6, 2.6, contCols[ci % contCols.length], 0);
      }

      // 3. Far SE Coastal Radar Battery & Bunkers (168, 168)
      house(165, 168, 18, 13, 4.0, 'nw', hm, { doorW: 4.0, stairs: 's' });
      house(192, 194, 15, 11, 3.8, 'nw', hm, { doorW: 3.6 });
      house(145, 196, 14, 10, 3.6, 'ne', hm, { doorW: 3.4 });
      addCylinder(195, 0, 150, 2.6, 5.6, steel, true);
      block(195, 5.6, 150, 4.8, 2.4, 0.45, 0xd8e0e6, { solid: false, rotY: 0.7 });

      // 4. Far SW Living Quarters & Barracks (-168, 168)
      house(-198, 145, 15, 11, 3.8, 'es', hm, { doorW: 3.6, stairs: 'w' });
      house(-142, 198, 15, 11, 3.8, 'nw', hm, { doorW: 3.6 });
      house(-198, 198, 16, 12, 3.8, 'ne', hm, { doorW: 3.8 });

      // Cardinal Coastal Checkpoints
      house(0, -182, 16, 12, 3.8, 'sew', hm, { doorW: 3.8, stairs: 'n' });
      house(0, 182, 16, 12, 3.8, 'new', hm, { doorW: 3.8, stairs: 's' });
      house(-182, 0, 16, 12, 3.8, 'nes', hm, { doorW: 3.8, stairs: 'w' });
      house(182, 0, 16, 12, 3.8, 'nws', hm, { doorW: 3.8, stairs: 'e' });

      // Fuel tanks & cover crates
      addCylinder(-44, 0, 16, 2.2, 4.2, steel, true);
      addCylinder(44, 0, -16, 2.2, 4.2, steel, true);
      for (const [x, z, n, sz] of [
        [-14, -26, 2, 1.5],
        [14, 26, 2, 1.5],
        [-38, 22, 3, 1.4],
        [38, -22, 3, 1.4],
        [-68, 12, 2, 1.5],
        [68, -12, 2, 1.5],
        [-115, -115, 3, 1.5],
        [115, 115, 3, 1.5],
      ]) {
        crateStack(x, z, n, sz);
      }

      for (let i = 0; i < 65; i++) {
        const bx = -225 + rnd() * 450;
        const bz = -225 + rnd() * 450;
        if (Math.abs(bx) < 80 && Math.abs(bz) < 80) continue;
        if (Math.abs(bx) < 10 || Math.abs(bz) < 10) continue;
        let bad = false;
        for (const c of COLLIDERS) {
          if (bx > c.minX - 4 && bx < c.maxX + 4 && bz > c.minZ - 4 && bz < c.maxZ + 4) {
            bad = true;
            break;
          }
        }
        if (bad) continue;
        if (i % 2 === 0) barrier(bx, bz, 5.5, i % 4 === 0);
        else crateStack(bx, bz, 2, 1.5);
      }

      // Coastal cliff & sea freighter silhouettes
      for (let i = 0; i < 32; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 275 + rnd() * 165;
        block(Math.cos(a) * r, -1, Math.sin(a) * r, 24 + rnd() * 40, 12 + rnd() * 36, 24 + rnd() * 40, 0x2a3b4c, {
          solid: false,
          rotY: rnd() * 3,
        });
      }
    },
  },

  frostpeak: {
    id: 'frostpeak',
    name: 'FROSTPEAK RIDGE',
    size: 566,
    wallH: 10,
    br: true,
    desc: '8x Vikendi alpine tundra: frozen airfield, cosmodrome launchpad, ski resort village & castle keep.',
    skirt: 0xc2d5e3,
    flags: [
      [-160, 0],
      [0, 0],
      [160, 0],
    ],
    look: {
      sky: 0xb7d5e8,
      fog: 0xd0e3ef,
      fogNear: 200,
      fogFar: 540,
      ground: 0xdfeaf2,
      wall: 0x677c8c,
    },
    build() {
      const snow = 0xeef6fb;
      const ice = 0xa2c4db;
      const timber = 0x6e4e32;
      const slate = 0x455663;
      const lab = 0x5c7787;
      const orange = 0xd96b27;
      const tarmac = 0x3b434b;

      // Central Frozen Airstrip Runway & Cross Alpine Highway
      block(0, 0, 0, 536, 0.04, 12, tarmac, { solid: false });
      block(0, 0, 0, 8.0, 0.04, 536, tarmac, { solid: false });
      for (let x = -252; x <= 252; x += 16) {
        block(x, 0.01, 0, 6.0, 0.03, 0.35, 0xe8edf2, { solid: false });
      }
      block(0, 0, -165, 340, 0.04, 6.5, tarmac, { solid: false });
      block(0, 0, 165, 340, 0.04, 6.5, tarmac, { solid: false });
      block(-165, 0, 0, 6.5, 0.04, 340, tarmac, { solid: false });
      block(165, 0, 0, 6.5, 0.04, 340, tarmac, { solid: false });

      // Inner Alpine Lodge & Flanking Hangars
      const lodgeM = { wall: timber, roof: slate, stair: timber };
      const labM = { wall: lab, roof: slate, stair: slate };
      house(0, -34, 24, 14, 4.2, 'sew', lodgeM, { doorW: 4.4, stairs: 'n' });
      house(-46, -24, 18, 13, 4.6, 'sn', labM, { doorW: 4.6, parapet: false });
      house(46, -24, 18, 13, 4.6, 'sn', labM, { doorW: 4.6, parapet: false });

      // Inner South Bunker Complex & Village Cabins
      house(0, 36, 22, 13, 4.2, 'new', labM, { doorW: 4.4, stairs: 's' });
      house(-46, 26, 15, 11, 3.6, 'en', lodgeM, { doorW: 3.6, stairs: 'w' });
      house(46, 26, 15, 11, 3.6, 'wn', lodgeM, { doorW: 3.6, stairs: 'e' });

      // Inner Quadrant Outposts
      house(-68, -64, 14, 11, 3.6, 'es', lodgeM, { doorW: 3.6 });
      house(68, -64, 14, 11, 3.6, 'ws', labM, { doorW: 3.6 });
      house(-68, 64, 14, 11, 3.6, 'en', labM, { doorW: 3.6 });
      house(68, 64, 14, 11, 3.6, 'wn', lodgeM, { doorW: 3.6 });

      // === OUTER 8x TUNDRA REGIONS ===

      // 1. Far NW Cosmodrome Launch Pad (-195, -195)
      block(-195, 0, -195, 28, 2.4, 24, tarmac);
      stairRun(-195 - 14 - 6 * 1.0, -195, 'e', 6, 2.4 / 6, 1.0, 3.0, slate);
      stairRun(-195 + 14 + 6 * 1.0, -195, 'w', 6, 2.4 / 6, 1.0, 3.0, slate);
      for (const [sx, sz] of [
        [-224, -220],
        [-224, -170],
        [-166, -220],
        [-166, -170],
      ]) {
        addCylinder(sx, 0, sz, 2.6, 6.2, 0xd8e0e6, true);
        block(sx, 6.2, sz, 3.6, 0.3, 3.6, orange, { solid: false });
      }
      house(-195, -234, 18, 12, 4.0, 'sew', labM, { doorW: 4.0, stairs: 'n' });

      // 2. Far NE Alpine Ski Resort Village (195, -195)
      house(195, -195, 22, 14, 4.2, 'nesw', lodgeM, { doorW: 4.2, stairs: 'n' });
      house(162, -218, 14, 10, 3.6, 'es', lodgeM, { doorW: 3.4 });
      house(228, -218, 14, 10, 3.6, 'ws', lodgeM, { doorW: 3.4 });
      house(162, -168, 14, 10, 3.6, 'en', lodgeM, { doorW: 3.4 });
      house(228, -168, 14, 10, 3.6, 'wn', lodgeM, { doorW: 3.4 });

      // 3. Far SE Frozen Hangar & Rail Yard (195, 195)
      house(185, 212, 22, 14, 4.8, 'nw', labM, { doorW: 4.6, parapet: false });
      house(225, 180, 20, 13, 4.6, 'sw', labM, { doorW: 4.6, parapet: false });
      container(172, 182, 12, 2.6, 2.6, orange, 0);
      container(220, 225, 12, 2.6, 2.6, lab, 0);
      container(220, 225, 12, 2.6, 2.6, orange, 2.6);

      // 4. Far SW Polar Castle Keep & Observatory (-195, 195)
      const stoneM = { wall: 0x7e8476, roof: slate, stair: timber };
      wallRun('x', 172, -220, -170, 3.2, 0x7e8476, [{ c: -195, w: 6.0, type: 'door' }], 0.8);
      wallRun('x', 220, -220, -170, 3.2, 0x7e8476, [{ c: -195, w: 6.0, type: 'door' }], 0.8);
      wallRun('z', -220, 172, 220, 3.2, 0x7e8476, [{ c: 196, w: 6.0, type: 'door' }], 0.8);
      wallRun('z', -170, 172, 220, 3.2, 0x7e8476, [{ c: 196, w: 6.0, type: 'door' }], 0.8);
      house(-195, 196, 18, 14, 4.2, 'nesw', stoneM, { doorW: 4.0, stairs: 'w' });
      addCylinder(-236, 0, 196, 2.5, 5.4, 0xd8e0e6, true);

      // Cardinal Airfield & Mountain Checkpoints
      house(0, -210, 16, 12, 3.8, 'sew', labM, { doorW: 3.8, stairs: 'n' });
      house(0, 210, 16, 12, 3.8, 'new', labM, { doorW: 3.8, stairs: 's' });
      house(-215, -18, 16, 12, 4.0, 'es', labM, { doorW: 4.0 });
      house(215, 18, 16, 12, 4.0, 'wn', labM, { doorW: 4.0 });

      // Runway orange supply containers & radar tanks
      container(-24, -13, 11, 2.6, 2.6, orange, 0);
      container(24, 13, 11, 2.6, 2.6, orange, 0);
      container(-68, 12, 11, 2.6, 2.6, lab, 0);
      container(68, -12, 11, 2.6, 2.6, lab, 0);
      addCylinder(-26, 0, 26, 2.3, 4.6, 0xd8e0e6, true);
      addCylinder(26, 0, -26, 2.3, 4.6, 0xd8e0e6, true);

      // Snowbanks, pines & tactical barriers across the 8x tundra
      const rnd = seededRand(7722);
      for (let i = 0; i < 140; i++) {
        const px = -268 + rnd() * 536;
        const pz = -268 + rnd() * 536;
        if (Math.abs(pz) < 12 || Math.abs(px) < 10) continue;
        if (Math.abs(Math.abs(px) - 165) < 9 || Math.abs(Math.abs(pz) - 165) < 9) continue;
        let bad = false;
        for (const c of COLLIDERS) {
          if (px > c.minX - 4 && px < c.maxX + 4 && pz > c.minZ - 4 && pz < c.maxZ + 4) {
            bad = true;
            break;
          }
        }
        if (bad) continue;
        if (i % 3 === 0) {
          block(px, 0, pz, 6.2, 1.4, 3.4, snow);
          block(px + 0.5, 0, pz, 3.4, 1.9, 2.0, ice);
        } else {
          const th = 9.5 + rnd() * 5;
          addCylinder(px, 0, pz, 0.7, th, 0x4b3624, true);
          block(px, th - 2.6, pz, 5.6, 2.4, 5.6, 0x2b543b, { solid: false });
          block(px, th - 1.2, pz, 3.8, 1.3, 3.8, snow, { solid: false });
        }
      }

      for (const [x, z, len, rot] of [
        [-14, 0, 5, true],
        [14, 0, 5, true],
        [-38, 0, 5, true],
        [38, 0, 5, true],
        [-125, 0, 6, true],
        [125, 0, 6, true],
        [0, -18, 6, false],
        [0, 18, 6, false],
      ] as [number, number, number, boolean][]) {
        barrier(x, z, len, rot);
      }

      // Distant glacial peaks
      for (let i = 0; i < 36; i++) {
        const a = rnd() * Math.PI * 2;
        const r = 325 + rnd() * 200;
        block(Math.cos(a) * r, -1, Math.sin(a) * r, 34 + rnd() * 54, 24 + rnd() * 56, 34 + rnd() * 54, i % 2 ? 0xb4cde0 : snow, {
          solid: false,
          rotY: rnd() * 3,
        });
      }
    },
  },
};

export const MAP_ORDER = ['yard', 'outpost', 'harbor', 'tower', 'killhouse', 'arctic', 'metro', 'ruins'] as const;
export const BR_MAP_ORDER = ['ironvalley', 'scorchbasin', 'blacksite', 'frostpeak'] as const;
