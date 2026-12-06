import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  Audio2,
  CFG,
  clamp,
  lerp,
  makeShadedBox,
  makeShadedCylinder,
  pick,
  rand,
  randi,
  SCRATCH,
  TEAM,
  TEAM_COLOR,
  UNLIT_VERTEX_MAT,
  V3,
} from './core';
import {
  createBotCharacterVisual,
  disposeBotCharacterVisual,
  isCharacterLibraryReady,
  resetBotCharacterAnim,
  triggerBotHitAnim,
  triggerBotShotAnim,
  updateBotCharacterAnim,
} from './characterLibrary';
import { addTeamScore, type BotEntity, type BotRig, type CombatEntity, emitGunshotNoise, G, isEnemy, shareTeamIntel } from './state';
import { FX, WEAPONS, weaponHasMuzzleBurst } from './weapons';
import {
  type ClimbLedgeResult,
  depenetrateEntityXZ,
  findClimbLedge,
  groundHeightAt,
  hasColliderOverlap,
  hasHeadroomAt,
  hasLOS,
  overlaps3D,
  queryCollidersInBounds,
  traceWorld,
  WORLD_SIZE,
} from './world';

/* ------------------------------------------------------------
   NAVIGATION GRID + BINARY-HEAP A* (Pre-allocated buffers)
   ------------------------------------------------------------ */
export const NAV = {
  cell: 2,
  min: 0,
  size: 0,
  blocked: new Uint8Array(0),
  mainRegion: new Uint8Array(0),
};

let astarG = new Float32Array(0);
let astarF = new Float32Array(0);
let astarCame = new Int32Array(0);
let astarInOpen = new Uint8Array(0);
let astarHeap = new Int32Array(0);
let astarHeapPos = new Int32Array(0);
let astarSeenStamp = new Uint32Array(0);
let astarSeenCounter = 1;
let astarHeapLen = 0;

export function buildNav(): void {
  const half = WORLD_SIZE / 2;
  NAV.cell = 2;
  NAV.min = -half;
  NAV.size = Math.floor(WORLD_SIZE / NAV.cell);
  const N = NAV.size * NAV.size;
  NAV.blocked = new Uint8Array(N);

  for (let gz = 0; gz < NAV.size; gz++) {
    for (let gx = 0; gx < NAV.size; gx++) {
      const x = NAV.min + (gx + 0.5) * NAV.cell;
      const z = NAV.min + (gz + 0.5) * NAV.cell;
      let blocked = false;
      queryCollidersInBounds(x - 0.8, x + 0.8, z - 0.8, z + 0.8, (c) => {
        if (c.maxY <= CFG.stepHeight + 0.01 || c.minY >= 1.72) return;
        if (overlaps3D(c, x, CFG.stepHeight, z, 0.8, 1.72 - CFG.stepHeight)) {
          blocked = true;
          return true;
        }
      });
      NAV.blocked[gz * NAV.size + gx] = blocked ? 1 : 0;
    }
  }

  // Mark largest connected walkable region so spawns never land in isolated pockets
  const seen = new Uint8Array(N);
  const stack: number[] = [];
  let bestCells: number[] = [];
  for (let start = 0; start < N; start++) {
    if (NAV.blocked[start] || seen[start]) continue;
    const comp: number[] = [];
    seen[start] = 1;
    stack.push(start);
    while (stack.length > 0) {
      const c = stack.pop()!;
      comp.push(c);
      const gx = c % NAV.size;
      const gz = Math.floor(c / NAV.size);
      if (gx + 1 < NAV.size) {
        const ni = c + 1;
        if (!NAV.blocked[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
      if (gx - 1 >= 0) {
        const ni = c - 1;
        if (!NAV.blocked[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
      if (gz + 1 < NAV.size) {
        const ni = c + NAV.size;
        if (!NAV.blocked[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
      if (gz - 1 >= 0) {
        const ni = c - NAV.size;
        if (!NAV.blocked[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (comp.length > bestCells.length) bestCells = comp;
  }
  NAV.mainRegion = new Uint8Array(N);
  for (let k = 0; k < bestCells.length; k++) NAV.mainRegion[bestCells[k]] = 1;

  if (astarG.length !== N) {
    astarG = new Float32Array(N);
    astarF = new Float32Array(N);
    astarCame = new Int32Array(N);
    astarInOpen = new Uint8Array(N);
    astarHeap = new Int32Array(N);
    astarHeapPos = new Int32Array(N);
    astarSeenStamp = new Uint32Array(N);
    astarSeenCounter = 1;
  }
}

export function navIndex(x: number, z: number): number {
  const gx = Math.floor((x - NAV.min) / NAV.cell);
  const gz = Math.floor((z - NAV.min) / NAV.cell);
  if (gx < 0 || gz < 0 || gx >= NAV.size || gz >= NAV.size) return -1;
  return gz * NAV.size + gx;
}

export function navCellCenter(i: number): THREE.Vector3 {
  const gx = i % NAV.size;
  const gz = Math.floor(i / NAV.size);
  return new V3(NAV.min + (gx + 0.5) * NAV.cell, 0, NAV.min + (gz + 0.5) * NAV.cell);
}

function heapSwap(a: number, b: number): void {
  const va = astarHeap[a];
  const vb = astarHeap[b];
  astarHeap[a] = vb;
  astarHeap[b] = va;
  astarHeapPos[vb] = a;
  astarHeapPos[va] = b;
}

function heapUp(idx: number): void {
  while (idx > 0) {
    const parent = (idx - 1) >> 1;
    if (astarF[astarHeap[idx]] >= astarF[astarHeap[parent]]) break;
    heapSwap(idx, parent);
    idx = parent;
  }
}

function heapPush(node: number): void {
  const idx = astarHeapLen++;
  astarHeap[idx] = node;
  astarHeapPos[node] = idx;
  heapUp(idx);
}

function heapPop(): number {
  const top = astarHeap[0];
  const last = --astarHeapLen;
  if (last > 0) {
    const tail = astarHeap[last];
    astarHeap[0] = tail;
    astarHeapPos[tail] = 0;
    let idx = 0;
    while (true) {
      const l = idx * 2 + 1;
      const r = l + 1;
      let smallest = idx;
      if (l < last && astarF[astarHeap[l]] < astarF[astarHeap[smallest]]) smallest = l;
      if (r < last && astarF[astarHeap[r]] < astarF[astarHeap[smallest]]) smallest = r;
      if (smallest === idx) break;
      heapSwap(idx, smallest);
      idx = smallest;
    }
  }
  return top;
}

function hasWalkCorridor(ax: number, az: number, bx: number, bz: number): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return true;
  const px = (-dz / dist) * 0.42;
  const pz = (dx / dist) * 0.42;
  const pA = SCRATCH.v6;
  const pB = SCRATCH.v7;
  // Center checks at shin/sill height (0.55m) and chest height (1.35m) prevent cutting through windows & low barriers
  if (!hasLOS(pA.set(ax, 0.55, az), pB.set(bx, 0.55, bz))) return false;
  if (!hasLOS(pA.set(ax, 1.35, az), pB.set(bx, 1.35, bz))) return false;
  // Lateral capsule-width checks prevent clipping building & container corners
  if (!hasLOS(pA.set(ax + px, 0.65, az + pz), pB.set(bx + px, 0.65, bz + pz))) return false;
  if (!hasLOS(pA.set(ax - px, 0.65, az - pz), pB.set(bx - px, 0.65, bz - pz))) return false;
  return true;
}

function smoothPath(path: THREE.Vector3[]): THREE.Vector3[] {
  if (path.length < 3) return path;
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    for (; j > i + 1; j--) {
      if (hasWalkCorridor(path[i].x, path[i].z, path[j].x, path[j].z)) break;
    }
    out.push(path[j]);
    i = j;
  }
  return out;
}

function nearestWalkableNav(x: number, z: number, radiusCells: number): number {
  const idx = navIndex(x, z);
  if (idx >= 0 && !NAV.blocked[idx]) return idx;
  if (NAV.size === 0) return -1;
  const gx0 = Math.floor((x - NAV.min) / NAV.cell);
  const gz0 = Math.floor((z - NAV.min) / NAV.cell);
  let best = -1;
  let bd = 1e9;
  for (let dz = -radiusCells; dz <= radiusCells; dz++) {
    for (let dx = -radiusCells; dx <= radiusCells; dx++) {
      const gx = gx0 + dx;
      const gz = gz0 + dz;
      if (gx < 0 || gz < 0 || gx >= NAV.size || gz >= NAV.size) continue;
      const i = gz * NAV.size + gx;
      if (NAV.blocked[i]) continue;
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  }
  return best;
}

export function findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  if (NAV.size === 0) return [];
  const start = nearestWalkableNav(from.x, from.z, 2);
  const goal = nearestWalkableNav(to.x, to.z, 4);
  if (start < 0 || goal < 0) return [];
  if (start === goal) return [navCellCenter(goal)];

  astarSeenCounter++;
  if (astarSeenCounter >= 0xfffffffe) {
    astarSeenStamp.fill(0);
    astarSeenCounter = 1;
  }
  const stamp = astarSeenCounter;
  astarHeapLen = 0;

  const gxT = goal % NAV.size;
  const gzT = Math.floor(goal / NAV.size);
  const h = (idx: number) => {
    const dx = Math.abs((idx % NAV.size) - gxT);
    const dz = Math.abs(Math.floor(idx / NAV.size) - gzT);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };

  astarSeenStamp[start] = stamp;
  astarG[start] = 0;
  astarF[start] = h(start);
  astarCame[start] = -1;
  astarInOpen[start] = 1;
  heapPush(start);

  const maxIter = NAV.size > 150 ? 12000 : 6500;
  let bestNode = start;
  let bestH = astarF[start];
  let iter = 0;

  while (astarHeapLen > 0 && iter++ < maxIter) {
    const cur = heapPop();
    astarInOpen[cur] = 0;
    const curH = h(cur);
    if (curH < bestH) {
      bestH = curH;
      bestNode = cur;
    }
    if (cur === goal) {
      bestNode = cur;
      break;
    }

    const cx = cur % NAV.size;
    const cz = Math.floor(cur / NAV.size);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= NAV.size || nz >= NAV.size) continue;
        const ni = nz * NAV.size + nx;
        if (NAV.blocked[ni]) continue;
        if (dx && dz && (NAV.blocked[cz * NAV.size + nx] || NAV.blocked[nz * NAV.size + cx])) continue;
        if (astarSeenStamp[ni] !== stamp) {
          astarSeenStamp[ni] = stamp;
          astarG[ni] = Infinity;
          astarF[ni] = Infinity;
          astarCame[ni] = -1;
          astarInOpen[ni] = 0;
        }
        const step = dx && dz ? Math.SQRT2 : 1;
        const ng = astarG[cur] + step;
        if (ng < astarG[ni]) {
          astarCame[ni] = cur;
          astarG[ni] = ng;
          astarF[ni] = ng + h(ni);
          if (!astarInOpen[ni]) {
            astarInOpen[ni] = 1;
            heapPush(ni);
          } else {
            heapUp(astarHeapPos[ni]);
          }
        }
      }
    }
  }

  if (bestNode === start) return [];
  const path: THREE.Vector3[] = [];
  let c = bestNode;
  while (c !== -1) {
    path.push(navCellCenter(c));
    c = astarCame[c];
  }
  path.reverse();
  return smoothPath(path);
}

/* ------------------------------------------------------------
   ZERO-GC MOVEMENT / COLLISION (SPATIAL GRID)
   ------------------------------------------------------------ */
export function moveEntity(ent: CombatEntity, dt: number, radius: number, height: number): void {
  const pos = ent.pos;
  const vel = ent.vel;
  const half = WORLD_SIZE / 2 - radius - 0.1;

  // Recover cleanly if already embedded in a corner or edge before sweeping
  depenetrateEntityXZ(pos, radius, height);

  // Horizontal X then Z with adaptive sub-stepping (prevents thin-wall tunneling at high speed)
  const dx = vel.x * dt;
  const dz = vel.z * dt;
  const horiz = Math.hypot(dx, dz);
  const subSteps = horiz > radius * 0.5 ? Math.min(8, Math.ceil(horiz / (radius * 0.5))) : 1;
  const stepDx = dx / subSteps;
  const stepDz = dz / subSteps;

  for (let s = 0; s < subSteps; s++) {
    if (stepDx !== 0) {
      const oldX = pos.x;
      pos.x += stepDx;
      let blocked = false;
      let stepY = pos.y;
      queryCollidersInBounds(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius, (c) => {
        if (!overlaps3D(c, pos.x, pos.y, pos.z, radius, height)) return;
        const ledge = c.maxY - pos.y;
        if (ent.grounded && ledge > 0 && ledge <= CFG.stepHeight) {
          const candY = c.maxY + 0.001;
          if (candY > stepY) stepY = candY;
          return;
        }
        blocked = true;
        return true;
      });
      if (!blocked && stepY > pos.y) {
        if (!hasColliderOverlap(pos.x, stepY, pos.z, radius, height)) {
          pos.y = stepY;
        } else {
          blocked = true;
        }
      }
      if (blocked) {
        pos.x = oldX;
        vel.x = 0;
      }
    }

    if (stepDz !== 0) {
      const oldZ = pos.z;
      pos.z += stepDz;
      let blocked = false;
      let stepY = pos.y;
      queryCollidersInBounds(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius, (c) => {
        if (!overlaps3D(c, pos.x, pos.y, pos.z, radius, height)) return;
        const ledge = c.maxY - pos.y;
        if (ent.grounded && ledge > 0 && ledge <= CFG.stepHeight) {
          const candY = c.maxY + 0.001;
          if (candY > stepY) stepY = candY;
          return;
        }
        blocked = true;
        return true;
      });
      if (!blocked && stepY > pos.y) {
        if (!hasColliderOverlap(pos.x, stepY, pos.z, radius, height)) {
          pos.y = stepY;
        } else {
          blocked = true;
        }
      }
      if (blocked) {
        pos.z = oldZ;
        vel.z = 0;
      }
    }
  }

  // Swept vertical landing so fast drops / parachutes never tunnel through thin roofs or floor slabs
  const prevY = pos.y;
  vel.y += CFG.gravity * dt;
  pos.y += vel.y * dt;
  const ground = groundHeightAt(pos.x, pos.z, pos.y, radius, prevY);
  if (pos.y <= ground) {
    pos.y = ground;
    if (vel.y < 0) vel.y = 0;
    ent.grounded = true;
  } else {
    ent.grounded = false;
  }

  // Ceiling
  if (vel.y > 0) {
    queryCollidersInBounds(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius, (c) => {
      if (!overlaps3D(c, pos.x, pos.y, pos.z, radius, height)) return;
      if (pos.y + height > c.minY && pos.y < c.minY) {
        pos.y = c.minY - height - 0.01;
        vel.y = 0;
        return true;
      }
    });
  }

  // Push cleanly off any roof lip / corner seam and clamp inside arena perimeter
  depenetrateEntityXZ(pos, radius, height);
  pos.x = clamp(pos.x, -half, half);
  pos.z = clamp(pos.z, -half, half);
  if (pos.y < -5) {
    pos.y = 0;
    vel.set(0, 0, 0);
  }
}

export function resolveCharacterContacts(): void {
  const targets = G.targets;
  const n = targets.length;
  if (n < 2) return;
  const minDist = CFG.playerRadius * 1.9;
  const minDistSq = minDist * minDist;
  const half = WORLD_SIZE / 2 - CFG.playerRadius - 0.1;

  for (let i = 0; i < n; i++) {
    const a = targets[i];
    if (!a.alive || a.climbing || (a as { deploying?: boolean }).deploying) continue;
    const hA = a.crouching ? 1.1 : 1.75;
    for (let j = i + 1; j < n; j++) {
      const b = targets[j];
      if (!b.alive || b.climbing || (b as { deploying?: boolean }).deploying) continue;
      const hB = b.crouching ? 1.1 : 1.75;
      if (a.pos.y >= b.pos.y + hB - 0.05 || b.pos.y >= a.pos.y + hA - 0.05) continue;

      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minDistSq) continue;

      let nx: number;
      let nz: number;
      let d: number;
      if (dSq < 1e-8) {
        const ang = i * 2.1 + j * 1.3;
        nx = Math.cos(ang);
        nz = Math.sin(ang);
        d = 0;
      } else {
        d = Math.sqrt(dSq);
        nx = dx / d;
        nz = dz / d;
      }

      const push = (minDist - d) * 0.5;
      a.pos.x = clamp(a.pos.x - nx * push, -half, half);
      a.pos.z = clamp(a.pos.z - nz * push, -half, half);
      b.pos.x = clamp(b.pos.x + nx * push, -half, half);
      b.pos.z = clamp(b.pos.z + nz * push, -half, half);

      depenetrateEntityXZ(a.pos, CFG.playerRadius, hA);
      depenetrateEntityXZ(b.pos, CFG.playerRadius, hB);
      a.pos.x = clamp(a.pos.x, -half, half);
      a.pos.z = clamp(a.pos.z, -half, half);
      b.pos.x = clamp(b.pos.x, -half, half);
      b.pos.z = clamp(b.pos.z, -half, half);

      const relVn = (b.vel.x - a.vel.x) * nx + (b.vel.z - a.vel.z) * nz;
      if (relVn < 0) {
        const imp = relVn * 0.5;
        a.vel.x += nx * imp;
        a.vel.z += nz * imp;
        b.vel.x -= nx * imp;
        b.vel.z -= nz * imp;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    const e = targets[i];
    if (!e.alive) continue;
    if (e.isBot) {
      (e as BotEntity).mesh.position.copy(e.pos);
    } else if (e.isPlayer && G.camera) {
      G.camera.position.x = e.pos.x;
      G.camera.position.z = e.pos.z;
    }
  }
}

/* ------------------------------------------------------------
   RAY vs ENTITY SPHERES (Zero GC)
   ------------------------------------------------------------ */
function raySphere(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  cx: number,
  cy: number,
  cz: number,
  r: number
): number {
  const ex = ox - cx;
  const ey = oy - cy;
  const ez = oz - cz;
  const b = 2 * (ex * dx + ey * dy + ez * dz);
  const c = ex * ex + ey * ey + ez * ez - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return Infinity;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / 2;
  const t2 = (-b + sq) / 2;
  if (t1 > 0.02) return t1;
  if (t2 > 0.02) return t2;
  return Infinity;
}

const SPHERE_Y = [1.63, 1.36, 1.02, 0.6];
const SPHERE_R = [0.19, 0.33, 0.32, 0.29];

export interface ShotHit {
  type: 'none' | 'world' | 'entity';
  dist: number;
  normal: number;
  entity: CombatEntity | null;
  head: boolean;
  point: THREE.Vector3;
}

const SHOT_OUT: ShotHit = {
  type: 'none',
  dist: 0,
  normal: 0,
  entity: null,
  head: false,
  point: new V3(),
};

export function traceShot(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  maxDist: number,
  shooter: CombatEntity
): ShotHit {
  const w = traceWorld(origin, dir, maxDist);
  let bestType: 'none' | 'world' | 'entity' = w.hit ? 'world' : 'none';
  let bestDist = w.hit ? w.dist : maxDist;
  const bestNormal = w.hit ? w.normal : 0;
  let bestEntity: CombatEntity | null = null;
  let bestHead = false;

  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;
  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  const targets = G.targets;
  for (let i = 0; i < targets.length; i++) {
    const e = targets[i];
    if (e === shooter || !e.alive) continue;
    if (!isEnemy(shooter, e)) continue;
    const scale = e.crouching ? 0.78 : 1;
    const ex = e.pos.x;
    const ey = e.pos.y;
    const ez = e.pos.z;
    for (let s = 0; s < 4; s++) {
      const t = raySphere(ox, oy, oz, dx, dy, dz, ex, ey + SPHERE_Y[s] * scale, ez, SPHERE_R[s]);
      if (t < bestDist) {
        bestDist = t;
        bestType = 'entity';
        bestEntity = e;
        bestHead = s === 0;
      }
    }
  }

  SHOT_OUT.type = bestType;
  SHOT_OUT.dist = bestDist;
  SHOT_OUT.normal = bestNormal;
  SHOT_OUT.entity = bestEntity;
  SHOT_OUT.head = bestHead;
  SHOT_OUT.point.copy(origin).addScaledVector(dir, bestDist);
  return SHOT_OUT;
}

/* ------------------------------------------------------------
   BOTS (Unlit merged static body + zero animations)
   ------------------------------------------------------------ */
const BOT_NAMES = [
  'VIPER',
  'HAVOC',
  'ROOK',
  'SPECTER',
  'TALON',
  'JACKAL',
  'REAPER',
  'NOMAD',
  'GHOST',
  'SABER',
  'CINDER',
  'ONYX',
  'WRENCH',
  'KESTREL',
  'MAVERICK',
  'SABLE',
  'HUNTER',
  'BOLT',
  'DIESEL',
  'ZERO',
];

let botIdCounter = 1;

export const BOT_ROLES: Record<string, { weps: string[]; pref: [number, number]; flank: number; nades: number; weight: number }> = {
  rifleman: { weps: ['ar', 'aug', 'zastava', 'burst', 'sks'], pref: [10, 20], flank: 0.15, nades: 1, weight: 4 },
  rusher: { weps: ['smg', 'pp2000', 'honeybadger', 'shotgun', 'tacpistol'], pref: [4, 9], flank: 0.55, nades: 1, weight: 3 },
  marksman: { weps: ['sks', 'tabuk', 'dmr', 'sniper', 'vks'], pref: [24, 42], flank: 0.0, nades: 0, weight: 1.7 },
  support: { weps: ['lmg', 'ar'], pref: [14, 24], flank: 0.1, nades: 2, weight: 2 },
};

function pickBotRole(): string {
  const names = Object.keys(BOT_ROLES);
  let total = 0;
  for (const n of names) total += BOT_ROLES[n].weight;
  let r = Math.random() * total;
  for (const n of names) {
    r -= BOT_ROLES[n].weight;
    if (r <= 0) return n;
  }
  return 'rifleman';
}

const botUpperGeoCache: Record<number, THREE.BufferGeometry> = {};
const botRifleGeoCache: Record<string, THREE.BufferGeometry> = {};
let botArmGeo: THREE.BufferGeometry | null = null;
let botLegGeo: THREE.BufferGeometry | null = null;
let botRingGeo: THREE.RingGeometry | null = null;

let botBodyEnemyMat: THREE.MeshBasicMaterial | null = null;
let botBodyAllyMat: THREE.MeshBasicMaterial | null = null;
let botOutlineEnemyMat: THREE.MeshBasicMaterial | null = null;
let botOutlineAllyMat: THREE.MeshBasicMaterial | null = null;

/**
 * Averages normals across coincident vertex positions so extruded BackSide
 * outline shells stay watertight with zero cracks at sharp 90-degree box edges.
 */
function ensureSmoothNormalAttribute(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (geo.attributes.smoothNormal) return geo;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  if (!pos || !norm) return geo;

  const accum = new Map<string, [number, number, number]>();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const entry = accum.get(key);
    if (entry) {
      entry[0] += norm.getX(i);
      entry[1] += norm.getY(i);
      entry[2] += norm.getZ(i);
    } else {
      accum.set(key, [norm.getX(i), norm.getY(i), norm.getZ(i)]);
    }
  }

  for (const entry of accum.values()) {
    const len = Math.hypot(entry[0], entry[1], entry[2]);
    if (len > 1e-5) {
      entry[0] /= len;
      entry[1] /= len;
      entry[2] /= len;
    } else {
      entry[0] = 0;
      entry[1] = 1;
      entry[2] = 0;
    }
  }

  const smooth = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    const entry = accum.get(key)!;
    const i3 = i * 3;
    smooth[i3] = entry[0];
    smooth[i3 + 1] = entry[1];
    smooth[i3 + 2] = entry[2];
  }
  geo.setAttribute('smoothNormal', new THREE.BufferAttribute(smooth, 3));
  return geo;
}

function createBotBodyMaterial(isHostile: boolean): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glowColor = new THREE.Color(isHostile ? 0xff463a : 0x38b4ff);
  const rimStrength = isHostile ? 0.44 : 0.34;
  const rimPower = isHostile ? 2.05 : 2.25;
  mat.customProgramCacheKey = () => (isHostile ? 'bot_rim_enemy' : 'bot_rim_ally');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = { value: glowColor };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uRimPower = { value: rimPower };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 smoothNormal;
varying vec3 vRimViewNormal;
varying vec3 vRimViewDir;`
      )
      .replace(
        '#include <project_vertex>',
        `vRimViewNormal = normalize( normalMatrix * normalize( mix( normal, smoothNormal, 0.72 ) ) );
#include <project_vertex>
vRimViewDir = normalize( -mvPosition.xyz );`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimPower;
varying vec3 vRimViewNormal;
varying vec3 vRimViewDir;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float rimNdotV = max( dot( normalize( vRimViewNormal ), normalize( vRimViewDir ) ), 0.0 );
float rimFactor = pow( 1.0 - rimNdotV, uRimPower ) * uRimStrength;
outgoingLight = mix( outgoingLight, uRimColor, rimFactor * 0.55 ) + uRimColor * ( rimFactor * 0.45 );
#include <opaque_fragment>`
      );
  };
  return mat;
}

function getBotBodyMaterial(isHostile: boolean): THREE.MeshBasicMaterial {
  if (isHostile) {
    if (!botBodyEnemyMat) botBodyEnemyMat = createBotBodyMaterial(true);
    return botBodyEnemyMat;
  }
  if (!botBodyAllyMat) botBodyAllyMat = createBotBodyMaterial(false);
  return botBodyAllyMat;
}

function createBotOutlineMaterial(isHostile: boolean): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: isHostile ? 0xff3b30 : 0x38b4ff,
    side: THREE.BackSide,
    transparent: true,
    opacity: isHostile ? 0.5 : 0.4,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
    fog: true,
  });
  const outlineWidth = isHostile ? 0.022 : 0.018;
  mat.customProgramCacheKey = () => (isHostile ? 'bot_outline_enemy' : 'bot_outline_ally');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uOutlineWidth = { value: outlineWidth };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec3 smoothNormal;
uniform float uOutlineWidth;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 outlineMv = modelViewMatrix * vec4( transformed, 1.0 );
float outlineDistScale = clamp( -outlineMv.z * 0.042, 1.0, 2.5 );
transformed += smoothNormal * ( uOutlineWidth * outlineDistScale );`
      );
  };
  return mat;
}

function getBotOutlineMaterial(isHostile: boolean): THREE.MeshBasicMaterial {
  if (isHostile) {
    if (!botOutlineEnemyMat) botOutlineEnemyMat = createBotOutlineMaterial(true);
    return botOutlineEnemyMat;
  }
  if (!botOutlineAllyMat) botOutlineAllyMat = createBotOutlineMaterial(false);
  return botOutlineAllyMat;
}

function mergePartGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ni = geos.map((g) => {
    if (g.index) {
      const n = g.toNonIndexed();
      g.dispose();
      return n;
    }
    return g;
  });
  const merged = mergeGeometries(ni, false);
  for (const g of ni) g.dispose();
  return merged;
}

function getBotUpperGeo(team: number): THREE.BufferGeometry {
  if (botUpperGeoCache[team]) return botUpperGeoCache[team];

  const col = TEAM_COLOR[team] || 0xff5a48;
  const dark = team === TEAM.BLUE ? 0x2678d4 : 0xd43d2f;
  const skin = 0xc9936d;
  const suit = 0x525b68;
  const gear = 0x303640;

  // Coordinates relative to waist pivot at y = 0.86
  const merged = mergePartGeos([
    makeShadedBox(0, 0.39, 0, 0.52, 0.62, 0.3, suit),
    makeShadedBox(0, 0.44, 0.01, 0.56, 0.42, 0.35, dark),
    makeShadedBox(0, 0.66, 0, 0.74, 0.14, 0.28, col),
    makeShadedBox(0, 0.81, 0, 0.31, 0.31, 0.31, skin),
    makeShadedBox(0, 0.92, 0, 0.35, 0.15, 0.35, gear),
    makeShadedBox(0, 0.81, 0.16, 0.24, 0.1, 0.05, col),
  ]);
  ensureSmoothNormalAttribute(merged);
  botUpperGeoCache[team] = merged;
  return merged;
}

function getBotRifleGeo(roleName: string): THREE.BufferGeometry {
  if (botRifleGeoCache[roleName]) return botRifleGeoCache[roleName];
  const gear = 0x303640;
  const accent = 0x555d69;
  const rifleScale = roleName === 'marksman' ? 1.35 : roleName === 'rusher' ? 0.72 : roleName === 'support' ? 1.15 : 1;
  const merged = mergePartGeos([
    makeShadedBox(0, 0, 0.06, 0.08, 0.1, 0.72 * rifleScale, gear),
    makeShadedBox(0, -0.1, -0.02, 0.05, 0.14, 0.09, accent),
    makeShadedCylinder(0, 0.01, 0.06 + 0.36 * rifleScale, 0.024, 0.024, 0.16, 6, gear, Math.PI / 2),
  ]);
  botRifleGeoCache[roleName] = merged;
  return merged;
}

function buildBotMesh(team: number, roleName: string): { group: THREE.Group; ring: THREE.Mesh; rig: BotRig } {
  const g = new THREE.Group();
  const suit = 0x525b68;
  const gear = 0x303640;

  if (!botRingGeo) {
    botRingGeo = new THREE.RingGeometry(0.42, 0.52, 12);
  }

  const isHostile = !G.mode || G.mode.ffa || team !== TEAM.BLUE;
  const visualTeam = isHostile ? TEAM.RED : TEAM.BLUE;

  const rifle = new THREE.Group();
  const rifleMesh = new THREE.Mesh(getBotRifleGeo(roleName), UNLIT_VERTEX_MAT);
  rifle.add(rifleMesh);

  const col = TEAM_COLOR[visualTeam] || 0xff5a48;
  const ringMat = new THREE.MeshBasicMaterial({
    color: col,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(botRingGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  const charAnim = createBotCharacterVisual(isHostile, rifle);
  if (charAnim) {
    g.add(charAnim.modelRoot);
    const dummyGroup = new THREE.Group();
    const dummyMesh = new THREE.Mesh();
    return {
      group: g,
      ring,
      rig: {
        upper: dummyGroup,
        armL: dummyMesh,
        armR: dummyMesh,
        legL: dummyMesh,
        legR: dummyMesh,
        rifle,
        outlines: [],
        charAnim,
        isHostile,
      },
    };
  }

  // Fallback procedural rig if GLB is still preloading on immediate deploy
  if (!botArmGeo) {
    botArmGeo = ensureSmoothNormalAttribute(mergePartGeos([makeShadedBox(0, -0.22, 0, 0.14, 0.48, 0.14, suit)]));
  }
  if (!botLegGeo) {
    botLegGeo = ensureSmoothNormalAttribute(mergePartGeos([makeShadedBox(0, -0.42, 0, 0.17, 0.82, 0.18, gear)]));
  }

  const bodyMat = getBotBodyMaterial(isHostile);
  const outlineMat = getBotOutlineMaterial(isHostile);
  const upperGeo = getBotUpperGeo(visualTeam);

  const proceduralGroup = new THREE.Group();

  const upper = new THREE.Group();
  upper.position.set(0, 0.86, 0);
  const torso = new THREE.Mesh(upperGeo, bodyMat);
  const torsoOutline = new THREE.Mesh(upperGeo, outlineMat);
  upper.add(torso, torsoOutline);

  const armL = new THREE.Mesh(botArmGeo, bodyMat);
  armL.position.set(-0.32, 0.56, 0.02);
  armL.rotation.x = -0.95;
  const armLOutline = new THREE.Mesh(botArmGeo, outlineMat);
  armL.add(armLOutline);

  const armR = new THREE.Mesh(botArmGeo, bodyMat);
  armR.position.set(0.32, 0.56, 0.02);
  armR.rotation.x = -0.95;
  const armROutline = new THREE.Mesh(botArmGeo, outlineMat);
  armR.add(armROutline);
  upper.add(armL, armR);

  rifle.position.set(0.24, 0.42, 0.36);
  rifle.rotation.x = 0.05;
  upper.add(rifle);

  const legL = new THREE.Mesh(botLegGeo, bodyMat);
  legL.position.set(-0.14, 0.85, 0);
  const legLOutline = new THREE.Mesh(botLegGeo, outlineMat);
  legL.add(legLOutline);

  const legR = new THREE.Mesh(botLegGeo, bodyMat);
  legR.position.set(0.14, 0.85, 0);
  const legROutline = new THREE.Mesh(botLegGeo, outlineMat);
  legR.add(legROutline);

  proceduralGroup.add(upper, legL, legR);
  g.add(proceduralGroup);

  const outlines = [torsoOutline, armLOutline, armROutline, legLOutline, legROutline];
  return {
    group: g,
    ring,
    rig: {
      upper,
      armL,
      armR,
      legL,
      legR,
      rifle,
      outlines,
      proceduralGroup,
      charAnim: null,
      isHostile,
    },
  };
}

function ensureBotCharacterUpgraded(bot: BotEntity): void {
  if (bot.rig.charAnim || !isCharacterLibraryReady()) return;
  const isHostile = bot.rig.isHostile ?? (!G.mode || G.mode.ffa || bot.team !== TEAM.BLUE);
  const charAnim = createBotCharacterVisual(isHostile, bot.rig.rifle);
  if (!charAnim) return;

  if (bot.rig.proceduralGroup && bot.rig.proceduralGroup.parent) {
    bot.rig.proceduralGroup.parent.remove(bot.rig.proceduralGroup);
  }
  bot.rig.proceduralGroup = undefined;
  bot.rig.outlines = [];
  bot.rig.charAnim = charAnim;
  bot.mesh.add(charAnim.modelRoot);
  bot.mesh.rotation.set(0, bot.yaw, 0);
  bot.mesh.position.copy(bot.pos);
}

export function cleanupBotVisuals(bot: BotEntity): void {
  disposeBotCharacterVisual(bot);
  if (bot.mesh && bot.mesh.parent) {
    bot.mesh.parent.remove(bot.mesh);
  }
}

export function pickSpawnPoint(team: number): THREE.Vector3 {
  const half = WORLD_SIZE / 2 - 6;
  let best: THREE.Vector3 | null = null;
  let bestScore = -1e9;
  for (let attempt = 0; attempt < 48; attempt++) {
    const x = rand(-half, half);
    const z = rand(-half, half);
    const i = navIndex(x, z);
    if (i < 0 || NAV.blocked[i] || (NAV.mainRegion.length && !NAV.mainRegion[i])) continue;
    if (hasColliderOverlap(x, 0, z, CFG.playerRadius + 0.18, 1.75)) continue;
    let score = 0;
    for (const e of G.targets) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (isEnemy({ team, name: '', pos: SCRATCH.v0, vel: SCRATCH.v1, yaw: 0, hp: 1, alive: true, crouching: false, grounded: true, kills: 0, deaths: 0 }, e)) {
        score += Math.min(d, 45);
      } else {
        score += Math.min(d, 20) * 0.15;
      }
    }
    if (G.mode && G.mode.id === 'dom') score += (team === TEAM.BLUE ? z : -z) * 0.7;
    if (score > bestScore) {
      bestScore = score;
      best = new V3(x, 0, z);
    }
  }
  if (best) return best;
  const fallback = navCellCenter(Math.floor((NAV.size * NAV.size) / 2));
  depenetrateEntityXZ(fallback, CFG.playerRadius + 0.1, 1.75);
  return fallback;
}

export function createBot(team: number, skill?: number, roleName?: string): BotEntity {
  roleName = roleName || pickBotRole();
  const { group, ring, rig } = buildBotMesh(team, roleName);
  const role = BOT_ROLES[roleName];
  const brStarters = ['pistol', 'pistol', 'shotgun', 'pp2000', 'smg'];
  const wdef = WEAPONS[G.mode.br ? pick(brStarters) : pick(role.weps)];
  const spawn = pickSpawnPoint(team);
  const id = botIdCounter++;
  const bot: BotEntity = {
    id,
    isBot: true,
    name: BOT_NAMES[(id * 3) % BOT_NAMES.length] + (id > BOT_NAMES.length ? '_' + id : ''),
    team,
    skill: skill === undefined ? rand(0.42, 0.86) : skill,
    pos: spawn.clone(),
    vel: new V3(),
    yaw: rand(0, 6.28),
    hp: CFG.botHp,
    maxHp: CFG.botHp,
    alive: true,
    mesh: group,
    ring,
    rig,
    grounded: false,
    crouching: false,
    target: null,
    lastSeen: null,
    lastSeenAt: 0,
    path: [],
    pathIdx: 0,
    pathGoal: null,
    repathAt: 0,
    fireCd: 0,
    burst: 0,
    burstShots: 0,
    burstPause: 0,
    role: roleName,
    wdef,
    mag: wdef.mag,
    pref: rand(role.pref[0], role.pref[1]),
    flanker: Math.random() < role.flank,
    flankSide: Math.random() < 0.5 ? -1 : 1,
    objBot: true,
    objGoal: null,
    objUntil: 0,
    intelT: -1,
    intelGoal: null,
    intelUntil: 0,
    noiseGoal: null,
    noiseUntil: 0,
    patrolPoint: null,
    patrolUntil: 0,
    nades: role.nades,
    nadeCd: G.time + rand(3, 9),
    hurtAt: -99,
    coverPos: null,
    coverUntil: 0,
    coverCd: 0,
    heardT: -1,
    reloading: false,
    reloadEnd: 0,
    reloadDur: 1,
    sprinting: false,
    sliding: false,
    slideTime: 0,
    slideCd: G.time + rand(1, 4),
    slideDir: new V3(0, 0, 1),
    climbing: false,
    climbTime: 0,
    climbDur: 0.45,
    climbIsVault: false,
    climbNeedCrouch: false,
    climbStart: new V3(),
    climbPeakY: 0,
    climbEnd: new V3(),
    walkPhase: rand(0, 6.28),
    aimErr: new V3(),
    aimErrT: 0,
    respawnAt: 0,
    deathT: 0,
    deathDir: -1,
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeUntil: 0,
    reactionEnd: 0,
    lastPos: spawn.clone(),
    stuckAnchor: spawn.clone(),
    stuckCheckAt: G.time + 0.45,
    stuckFailCount: 0,
    stuck: 0,
    swarmOffset: rand(-3, 3),
    lastShotAt: -99,
    lastAttacker: null,
    kills: 0,
    deaths: 0,
  };
  bot.mesh.position.copy(bot.pos);
  return bot;
}

function resetBotPose(bot: BotEntity): void {
  const { upper, armL, armR, legL, legR, rifle } = bot.rig;
  upper.position.set(0, 0.86, 0);
  upper.rotation.set(0, 0, 0);
  legL.position.set(-0.14, 0.85, 0);
  legL.rotation.set(0, 0, 0);
  legR.position.set(0.14, 0.85, 0);
  legR.rotation.set(0, 0, 0);
  armL.rotation.set(-0.95, 0, 0);
  armR.rotation.set(-0.95, 0, 0);
  rifle.position.set(0.24, 0.42, 0.36);
  rifle.rotation.set(0.05, 0, 0);
}

export function respawnBot(bot: BotEntity): void {
  const sp = pickSpawnPoint(bot.team);
  bot.pos.copy(sp);
  bot.pos.y = 0;
  bot.vel.set(0, 0, 0);
  bot.hp = CFG.botHp;
  bot.alive = true;
  bot.deathT = 0;
  bot.deathDir = -1;
  bot.sprinting = false;
  bot.sliding = false;
  bot.slideTime = 0;
  bot.climbing = false;
  bot.climbTime = 0;
  bot.crouching = false;
  bot.mag = bot.wdef.mag;
  bot.nades = BOT_ROLES[bot.role].nades;
  bot.nadeCd = G.time + rand(4, 10);
  bot.coverPos = null;
  bot.coverUntil = 0;
  bot.hurtAt = -99;
  bot.reloading = false;
  bot.lastShotAt = -99;
  bot.lastAttacker = null;
  bot.path = [];
  bot.pathIdx = 0;
  bot.target = null;
  bot.lastSeen = null;
  bot.objGoal = null;
  bot.objUntil = 0;
  bot.lastPos.copy(sp);
  bot.stuckAnchor.copy(sp);
  bot.stuckCheckAt = G.time + 0.45;
  bot.stuckFailCount = 0;
  bot.stuck = 0;
  bot.ring.visible = true;
  for (let i = 0; i < bot.rig.outlines.length; i++) bot.rig.outlines[i].visible = true;
  if (bot.rig.charAnim) {
    resetBotCharacterAnim(bot.rig.charAnim);
  } else {
    resetBotPose(bot);
  }
  bot.mesh.rotation.set(0, bot.yaw, 0);
  bot.mesh.position.copy(bot.pos);
  bot.mesh.visible = true;
}

// Callback hooks wired by player/modes/engine modules
let onPlayerKillHook: (victim: CombatEntity, head: boolean) => void = () => {};
let onRegisterKillHook: (attacker: CombatEntity, victim: CombatEntity, weaponName: string) => void = () => {};
let onBotThrowNadeHook: (pos: THREE.Vector3, vel: THREE.Vector3, owner: CombatEntity) => void = () => {};
let onDamagePlayerHook: (amount: number, attacker: CombatEntity | null, weaponName: string, isHead?: boolean) => void = () => {};
let onBrDeathLootHook: (x: number, y: number, z: number, weaponId: string, atts?: string[]) => void = () => {};
let onBotTryLootHook: (pos: THREE.Vector3, curWeaponId: string) => string | null = () => null;

export function setEntityHooks(hooks: {
  onPlayerKill: (victim: CombatEntity, head: boolean) => void;
  onRegisterKill: (attacker: CombatEntity, victim: CombatEntity, weaponName: string) => void;
  onBotThrowNade: (pos: THREE.Vector3, vel: THREE.Vector3, owner: CombatEntity) => void;
  onDamagePlayer: (amount: number, attacker: CombatEntity | null, weaponName: string, isHead?: boolean) => void;
  onBrDeathLoot?: (x: number, y: number, z: number, weaponId: string, atts?: string[]) => void;
  onBotTryLoot?: (pos: THREE.Vector3, curWeaponId: string) => string | null;
}): void {
  onPlayerKillHook = hooks.onPlayerKill;
  onRegisterKillHook = hooks.onRegisterKill;
  onBotThrowNadeHook = hooks.onBotThrowNade;
  onDamagePlayerHook = hooks.onDamagePlayer;
  if (hooks.onBrDeathLoot) onBrDeathLootHook = hooks.onBrDeathLoot;
  if (hooks.onBotTryLoot) onBotTryLootHook = hooks.onBotTryLoot;
}

export function damageEntity(
  e: CombatEntity,
  amount: number,
  isHead: boolean,
  attacker: CombatEntity | null,
  weaponName: string
): void {
  if (!e.alive) return;
  if (e.isPlayer) onDamagePlayerHook(amount, attacker, weaponName, isHead);
  else if (e.isBot) damageBot(e as BotEntity, amount, isHead, attacker, weaponName);
}

export function damageBot(
  bot: BotEntity,
  amount: number,
  isHead: boolean,
  attacker: CombatEntity | null,
  weaponName: string
): void {
  if (!bot.alive) return;
  bot.hp -= amount;
  bot.hurtAt = G.time;
  if (attacker && attacker.isPlayer) {
    G.hud.onShowHitmarker(isHead, bot.hp <= 0);
    Audio2.hitmark();
  }
  bot.aimErrT = 0.42 / Math.max(0.6, G.diff.aimTrack);
  const flinch = 0.065 / Math.max(0.6, G.diff.aimTrack);
  bot.aimErr.x += rand(-flinch, flinch);
  bot.aimErr.y += rand(-flinch * 0.7, flinch * 0.7);
  if (bot.hp > 0 && attacker && attacker.alive && isEnemy(bot, attacker)) {
    triggerBotHitAnim(bot, isHead, G.time);
    bot.lastAttacker = attacker;
    if (!bot.noiseGoal) bot.noiseGoal = attacker.pos.clone();
    else bot.noiseGoal.copy(attacker.pos);
    bot.noiseUntil = G.time + 4.5;
    if (!bot.target || !bot.target.alive) {
      bot.target = attacker;
      if (!bot.lastSeen) bot.lastSeen = attacker.pos.clone();
      else bot.lastSeen.copy(attacker.pos);
      bot.lastSeenAt = G.time;
      bot.reactionEnd = Math.max(bot.reactionEnd, G.time + lerp(0.32, 0.09, bot.skill) * G.diff.react);
    }
  }
  if (bot.hp <= 0) {
    bot.alive = false;
    bot.climbing = false;
    bot.deathT = 0;
    bot.deaths++;
    if (attacker) {
      const dot = (attacker.pos.x - bot.pos.x) * Math.sin(bot.yaw) + (attacker.pos.z - bot.pos.z) * Math.cos(bot.yaw);
      bot.deathDir = dot >= 0 ? -1 : 1;
    } else {
      bot.deathDir = Math.random() < 0.5 ? -1 : 1;
    }
    bot.ring.visible = false;
    for (let i = 0; i < bot.rig.outlines.length; i++) bot.rig.outlines[i].visible = false;
    bot.mesh.visible = true;
    const deathCol = isEnemy(G.player, bot) ? TEAM_COLOR[TEAM.RED] : TEAM_COLOR[TEAM.BLUE];
    FX.deathBurst(SCRATCH.v9.set(bot.pos.x, bot.pos.y + 1.15, bot.pos.z), deathCol);
    if (G.mode.br) {
      onBrDeathLootHook(bot.pos.x, bot.pos.y, bot.pos.z, bot.wdef.id, bot.wdef.atts);
    } else if (attacker && attacker.isPlayer && Math.random() < 0.45) {
      spawnAmmoDrop(bot.pos.x, bot.pos.y, bot.pos.z);
    }

    G.killfeed.push({
      killer: attacker ? attacker.name : 'WORLD',
      victim: bot.name,
      head: !!isHead,
      weapon: weaponName || 'VK-4',
      t: 6,
      killerTeam: attacker ? attacker.team : 0,
      victimTeam: bot.team,
    });
    if (G.killfeed.length > 6) G.killfeed.shift();
    G.hud.onFeedChanged();

    if (attacker) {
      attacker.kills = (attacker.kills || 0) + 1;
      if (attacker.isPlayer) {
        onPlayerKillHook(bot, isHead);
      } else {
        addTeamScore(attacker.team, 1);
      }
      onRegisterKillHook(attacker, bot, weaponName);
    }
    bot.respawnAt = G.time + CFG.respawnTime;
    Audio2.kill();
    if (isHead && attacker && attacker.isPlayer) Audio2.headshot();
  }
}

const PATH_DIR_OUT = { x: 0, z: 0, dx: 0, dz: 0 };

function botPathStep(bot: BotEntity, goal: THREE.Vector3): typeof PATH_DIR_OUT | null {
  const goalShifted =
    !bot.pathGoal || Math.hypot(bot.pathGoal.x - goal.x, bot.pathGoal.z - goal.z) > 2.4;
  if (bot.repathAt < G.time || !bot.path.length || goalShifted) {
    bot.path = findPath(bot.pos, goal);
    bot.pathIdx = bot.path.length > 1 ? 1 : 0;
    if (!bot.pathGoal) bot.pathGoal = goal.clone();
    else bot.pathGoal.copy(goal);
    bot.repathAt = G.time + (NAV.size > 150 ? rand(1.1, 1.8) : rand(0.55, 1.0));
  }
  while (bot.pathIdx < bot.path.length) {
    const wp = bot.path[bot.pathIdx];
    const dx = wp.x - bot.pos.x;
    const dz = wp.z - bot.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.25) {
      bot.pathIdx++;
      continue;
    }
    PATH_DIR_OUT.x = dx / d;
    PATH_DIR_OUT.z = dz / d;
    PATH_DIR_OUT.dx = dx;
    PATH_DIR_OUT.dz = dz;
    return PATH_DIR_OUT;
  }
  // Fallback direct steering if already past final path node and slightly offset from exact goal
  const gdx = goal.x - bot.pos.x;
  const gdz = goal.z - bot.pos.z;
  const gd = Math.hypot(gdx, gdz);
  if (gd > 1.35) {
    PATH_DIR_OUT.x = gdx / gd;
    PATH_DIR_OUT.z = gdz / gd;
    PATH_DIR_OUT.dx = gdx;
    PATH_DIR_OUT.dz = gdz;
    return PATH_DIR_OUT;
  }
  return null;
}

function findCover(bot: BotEntity, threat: THREE.Vector3): THREE.Vector3 | null {
  const eye = SCRATCH.v2.set(threat.x, threat.y + 1.5, threat.z);
  const testPt = SCRATCH.v3;
  const threatDist = Math.hypot(threat.x - bot.pos.x, threat.z - bot.pos.z);
  let best: THREE.Vector3 | null = null;
  let bestScore = 1e9;
  for (let k = 0; k < 20; k++) {
    const a = Math.random() * 6.283;
    const r = rand(3, 12.5);
    const x = bot.pos.x + Math.cos(a) * r;
    const z = bot.pos.z + Math.sin(a) * r;
    const ni = navIndex(x, z);
    if (ni < 0 || NAV.blocked[ni]) continue;
    const gx = ni % NAV.size;
    const gz = Math.floor(ni / NAV.size);
    const cx = NAV.min + (gx + 0.5) * NAV.cell;
    const cz = NAV.min + (gz + 0.5) * NAV.cell;
    testPt.set(cx, 1.05, cz);
    if (hasLOS(eye, testPt)) continue;
    const dBot = Math.hypot(cx - bot.pos.x, cz - bot.pos.z);
    const dThreat = Math.hypot(cx - threat.x, cz - threat.z);
    // Penalize cover spots that pull the bot closer to the enemy
    const rushPenalty = dThreat < threatDist - 1.0 ? (threatDist - dThreat) * 3.0 : 0;
    const score = dBot + rushPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = new V3(cx, 0, cz);
    }
  }
  return best;
}

function freeNavPoint(x: number, z: number): THREE.Vector3 | null {
  const ni = navIndex(x, z);
  if (ni >= 0 && !NAV.blocked[ni]) return new V3(x, 0, z);
  return null;
}

function botThrowNade(bot: BotEntity, target: CombatEntity): void {
  bot.nades--;
  bot.nadeCd = G.time + rand(10, 16);
  const from = new V3(bot.pos.x, bot.pos.y + 1.5, bot.pos.z);
  const toX = target.pos.x + rand(-1.5, 1.5);
  const toZ = target.pos.z + rand(-1.5, 1.5);
  const dx = toX - from.x;
  const dz = toZ - from.z;
  const hd = Math.hypot(dx, dz) || 1;
  const T = 0.9 + hd / 34;
  const g = CFG.gravity * 0.9;
  const vy = (target.pos.y - from.y - 0.5 * g * T * T) / T;
  const vel = new V3((dx / hd) * (hd / T), vy, (dz / hd) * (hd / T));
  onBotThrowNadeHook(from, vel, bot);
  Audio2.swap();
}

function botIdleGoal(bot: BotEntity): THREE.Vector3 | null {
  if (bot.lastSeen && G.time - bot.lastSeenAt < 6.5) return bot.lastSeen;

  if (G.mode.id === 'dom' && G.flags.length) {
    // Check if current objective flag is already secured by our team while another flag needs attention
    let needRefresh = !bot.objGoal || bot.objUntil < G.time;
    if (!needRefresh && bot.objGoal) {
      let curFlag = null;
      let anyNeedCap = false;
      for (let i = 0; i < G.flags.length; i++) {
        const f = G.flags[i];
        if (f.owner !== bot.team || (f.capTeam >= 0 && f.capTeam !== bot.team)) anyNeedCap = true;
        if (Math.hypot(f.x - bot.objGoal.x, f.z - bot.objGoal.z) < 5.5) curFlag = f;
      }
      if (anyNeedCap && curFlag && curFlag.owner === bot.team && curFlag.capTeam < 0) {
        needRefresh = true;
      }
    }
    if (needRefresh) {
      let bestF = null;
      let bestScore = 1e9;
      for (let i = 0; i < G.flags.length; i++) {
        const f = G.flags[i];
        const enemyCappingOurFlag = f.owner === bot.team && f.capTeam >= 0 && f.capTeam !== bot.team;
        if (f.owner === bot.team && !enemyCappingOurFlag) continue;
        const d = Math.hypot(f.x - bot.pos.x, f.z - bot.pos.z);
        // Priority: defend contested friendly flag, finish nearby cap, spread squads across A/B/C
        const defendBonus = enemyCappingOurFlag ? -26 : 0;
        const nearBonus = d < 24 ? -12 : 0;
        const spreadBias = ((i + bot.id) % G.flags.length) * 7.5;
        const score = d + defendBonus + nearBonus + spreadBias;
        if (score < bestScore) {
          bestScore = score;
          bestF = f;
        }
      }
      if (!bestF) {
        // Team holds all flags cleanly: defend mid or assigned flag perimeter
        bestF = G.flags[bot.id % G.flags.length];
      }
      const ox = rand(-2.4, 2.4);
      const oz = rand(-2.4, 2.4);
      const navPt = freeNavPoint(bestF.x + ox, bestF.z + oz);
      if (!bot.objGoal) bot.objGoal = new V3();
      if (navPt) bot.objGoal.copy(navPt);
      else bot.objGoal.set(bestF.x, 0, bestF.z);
      bot.objUntil = G.time + rand(2.6, 4.4);
    }
    return bot.objGoal;
  }

  // React to the closest recent enemy gunshot (from bots OR player)
  let bestGs = null;
  let bestGsD = 1e9;
  for (let i = 0; i < G.gunshots.length; i++) {
    const gs = G.gunshots[i];
    if (G.time - gs.t > 4.5 || !gs.shooter || !gs.shooter.alive || !isEnemy(bot, gs.shooter)) continue;
    const d = Math.hypot(gs.x - bot.pos.x, gs.z - bot.pos.z);
    if (d < gs.r + 12 + G.diff.hearBonus && d < bestGsD) {
      bestGsD = d;
      bestGs = gs;
    }
  }
  if (bestGs && bot.heardT !== bestGs.t) {
    bot.heardT = bestGs.t;
    const gx = bestGs.x + rand(-3.5, 3.5);
    const gz = bestGs.z + rand(-3.5, 3.5);
    const navPt = freeNavPoint(gx, gz);
    if (!bot.noiseGoal) bot.noiseGoal = navPt || new V3(bestGs.x, 0, bestGs.z);
    else if (navPt) bot.noiseGoal.copy(navPt);
    else bot.noiseGoal.set(bestGs.x, 0, bestGs.z);
    bot.noiseUntil = G.time + 5.2;
  }
  if (bot.noiseGoal && bot.noiseUntil > G.time) return bot.noiseGoal;

  // Squad intel sharing in team modes (reliable, no 2% gate)
  if (!G.mode.ffa) {
    const intel = G.intel[bot.team];
    const intelDist = intel ? Math.hypot(intel.pos.x - bot.pos.x, intel.pos.z - bot.pos.z) : 999;
    if (
      intel &&
      G.time - intel.t < 7.0 &&
      intelDist > 8 &&
      intelDist < 62 &&
      (bot.intelT !== intel.t || bot.intelUntil < G.time)
    ) {
      bot.intelT = intel.t;
      let gp = intel.pos.clone();
      if (bot.flanker) {
        const vx = intel.pos.x - bot.pos.x;
        const vz = intel.pos.z - bot.pos.z;
        const l = Math.hypot(vx, vz) || 1;
        const wide = freeNavPoint(
          intel.pos.x - (vz / l) * 12 * bot.flankSide,
          intel.pos.z + (vx / l) * 12 * bot.flankSide
        );
        if (wide) gp = wide;
      }
      bot.intelGoal = gp;
      bot.intelUntil = G.time + 3.2;
    }
    if (bot.intelGoal && bot.intelUntil > G.time) return bot.intelGoal;

    // Back up nearby teammates or the player who are actively fighting or taking fire
    if (!G.mode.br) {
      let allyFocus: CombatEntity | null = null;
      let allyBestD = 54;
      for (let i = 0; i < G.targets.length; i++) {
        const e = G.targets[i];
        if (e === bot || !e.alive || isEnemy(bot, e)) continue;
        const fighting =
          (e.isBot && !!(e as BotEntity).target) ||
          (e.lastShotAt ?? -99) > G.time - 2.4 ||
          (e.isBot && G.time - (e as BotEntity).hurtAt < 2.6);
        if (!fighting) continue;
        const d = Math.hypot(e.pos.x - bot.pos.x, e.pos.z - bot.pos.z);
        if (d > 8 && d < allyBestD) {
          allyBestD = d;
          allyFocus = e;
        }
      }
      if (allyFocus) {
        if (!bot.patrolPoint || bot.patrolUntil < G.time || Math.hypot(bot.patrolPoint.x - allyFocus.pos.x, bot.patrolPoint.z - allyFocus.pos.z) > 18) {
          const ang = ((bot.id % 6) / 6) * Math.PI * 2;
          const r = rand(5, 10);
          bot.patrolPoint =
            freeNavPoint(allyFocus.pos.x + Math.cos(ang) * r, allyFocus.pos.z + Math.sin(ang) * r) ||
            allyFocus.pos.clone();
          bot.patrolUntil = G.time + rand(2.2, 3.6);
        }
        return bot.patrolPoint;
      }
    }
  }

  if (G.mode.survival && G.player && G.player.alive) {
    if (!bot.patrolPoint || bot.patrolUntil < G.time) {
      bot.patrolPoint =
        freeNavPoint(G.player.pos.x + rand(-6, 6), G.player.pos.z + rand(-6, 6)) || G.player.pos.clone();
      bot.patrolUntil = G.time + rand(2.5, 4.5);
    }
    return bot.patrolPoint;
  }

  if (G.mode.br && G.zone.active) {
    const z = G.zone;
    const dCur = Math.hypot(bot.pos.x - z.curX, bot.pos.z - z.curZ);
    const needRotateIn = dCur > Math.max(8, z.curR * 0.86) || (z.shrinking && Math.hypot(bot.pos.x - z.nextX, bot.pos.z - z.nextZ) > Math.max(10, z.nextR * 1.1));
    if (needRotateIn) {
      if (!bot.patrolPoint || bot.patrolUntil < G.time || Math.hypot(bot.patrolPoint.x - z.nextX, bot.patrolPoint.z - z.nextZ) > Math.max(12, z.nextR * 0.9)) {
        const safeR = Math.max(4, z.nextR * 0.65);
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * safeR;
        const tx = z.nextX + Math.cos(a) * r;
        const tz = z.nextZ + Math.sin(a) * r;
        bot.patrolPoint = freeNavPoint(tx, tz) || new V3(z.nextX, 0, z.nextZ);
        bot.patrolUntil = G.time + rand(3.5, 6);
        bot.path = [];
      }
      return bot.patrolPoint;
    }
  }

  if (!bot.patrolPoint || bot.patrolUntil < G.time) {
    const half = WORLD_SIZE / 2 - 5;
    bot.patrolPoint = null;
    for (let i = 0; i < 20; i++) {
      // Bias team-mode patrols toward active central lanes & squad pushes rather than empty perimeter corners
      const laneSpan = !G.mode.ffa && !G.mode.br ? half * 0.62 : half * 0.85;
      let px = rand(-laneSpan, laneSpan);
      let pz = rand(-laneSpan, laneSpan);
      if (!G.mode.ffa && !G.mode.br && G.player && G.player.alive && bot.team === G.player.team && bot.id % 2 === 0 && i < 6) {
        const pFwdX = -Math.sin(G.player.yaw);
        const pFwdZ = -Math.cos(G.player.yaw);
        px = clamp(G.player.pos.x + pFwdX * rand(8, 18) + rand(-10, 10), -half, half);
        pz = clamp(G.player.pos.z + pFwdZ * rand(8, 18) + rand(-10, 10), -half, half);
      } else if (G.mode.br && G.zone.active) {
        const safeR = Math.max(6, G.zone.curR * 0.82);
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random()) * safeR;
        px = clamp(G.zone.curX + Math.cos(a) * r, -half, half);
        pz = clamp(G.zone.curZ + Math.sin(a) * r, -half, half);
      }
      const ni = navIndex(px, pz);
      if (ni >= 0 && !NAV.blocked[ni]) {
        bot.patrolPoint = new V3(px, 0, pz);
        break;
      }
    }
    bot.patrolUntil = G.time + rand(4, 7.5);
  }
  return bot.patrolPoint;
}

const BOT_CLIMB_OUT: ClimbLedgeResult = {
  valid: false,
  isVault: false,
  ledgeY: 0,
  peakY: 0,
  landX: 0,
  landY: 0,
  landZ: 0,
  needCrouch: false,
};

function startBotClimb(bot: BotEntity, c: ClimbLedgeResult): void {
  bot.climbing = true;
  bot.sprinting = false;
  bot.sliding = false;
  bot.climbTime = 0;
  const dh = Math.max(0.4, c.peakY - bot.pos.y);
  bot.climbDur = clamp(0.36 + dh * 0.14, 0.4, 0.65);
  bot.climbIsVault = c.isVault;
  bot.climbNeedCrouch = c.needCrouch;
  bot.climbStart.copy(bot.pos);
  bot.climbPeakY = c.peakY;
  bot.climbEnd.set(c.landX, c.landY, c.landZ);
  bot.vel.set(0, 0, 0);
  bot.grounded = false;
  bot.crouching = c.isVault;
  const cdx = c.landX - bot.pos.x;
  const cdz = c.landZ - bot.pos.z;
  if (cdx * cdx + cdz * cdz > 1e-4) {
    bot.yaw = Math.atan2(cdx, cdz);
  }
}

export function updateBot(bot: BotEntity, dt: number): void {
  const wd = bot.wdef;
  ensureBotCharacterUpgraded(bot);

  if (!bot.alive) {
    bot.deathT += dt;
    if (bot.rig.charAnim) {
      bot.mesh.rotation.set(0, bot.yaw, 0);
      bot.mesh.position.copy(bot.pos);
      updateBotCharacterAnim(bot, dt, G.time);
      if (bot.deathT > 2.05) {
        bot.mesh.visible = false;
      }
    } else {
      const k = Math.min(1, bot.deathT / 0.34);
      const ease = 1 - (1 - k) * (1 - k);
      bot.mesh.rotation.x = bot.deathDir * (Math.PI / 2) * ease;
      bot.mesh.rotation.z = bot.deathDir * 0.14 * ease;
      bot.mesh.position.y = bot.pos.y + 0.14 * ease;
      if (bot.deathT > 1.08) {
        bot.mesh.visible = false;
      }
    }
    if (!G.mode.br && G.time >= bot.respawnAt) respawnBot(bot);
    return;
  }

  if (bot.climbing) {
    bot.climbTime += dt;
    const p = clamp(bot.climbTime / Math.max(0.25, bot.climbDur), 0, 1);
    const hxProg = p < 0.35 ? (p / 0.35) * 0.18 : 0.18 + ((p - 0.35) / 0.65) * 0.82;
    const smoothHx = hxProg * hxProg * (3 - 2 * hxProg);
    bot.pos.x = lerp(bot.climbStart.x, bot.climbEnd.x, smoothHx);
    bot.pos.z = lerp(bot.climbStart.z, bot.climbEnd.z, smoothHx);
    if (bot.climbIsVault) {
      if (p < 0.52) {
        const u = p / 0.52;
        const su = u * (2 - u);
        bot.pos.y = lerp(bot.climbStart.y, bot.climbPeakY, su);
      } else {
        const d = (p - 0.52) / 0.48;
        const sd = d * d;
        bot.pos.y = lerp(bot.climbPeakY, bot.climbEnd.y, sd);
      }
    } else {
      const upP = clamp(p / 0.72, 0, 1);
      const su = 1 - (1 - upP) * (1 - upP);
      bot.pos.y = lerp(bot.climbStart.y, bot.climbEnd.y, su);
    }

    bot.crouching = bot.climbIsVault ? p < 0.86 : bot.climbNeedCrouch && p > 0.6;
    bot.sprinting = false;
    bot.sliding = false;
    bot.vel.set(0, 0, 0);

    const cdx = bot.climbEnd.x - bot.climbStart.x;
    const cdz = bot.climbEnd.z - bot.climbStart.z;
    if (cdx * cdx + cdz * cdz > 1e-4) {
      bot.yaw = Math.atan2(cdx, cdz);
    }

    if (bot.rig.charAnim) {
      updateBotCharacterAnim(bot, dt, G.time);
    } else {
      // Articulated climbing animation fallback: rifle slung across torso, hand-over-hand reach/pull
      const { upper, armL, armR, legL, legR, rifle } = bot.rig;
      const climbBlend = clamp(dt * 18, 0, 1);
      const cycle = p * Math.PI * 2.15;
      const reachL = 0.5 + 0.5 * Math.sin(cycle);
      const reachR = 0.5 + 0.5 * Math.sin(cycle + Math.PI);
      const hoist = Math.sin(p * Math.PI);

      upper.position.y = lerp(upper.position.y, 0.82 + hoist * 0.04, climbBlend);
      upper.rotation.x = lerp(upper.rotation.x, p < 0.58 ? 0.34 : 0.16 * (1 - p), climbBlend);
      upper.rotation.z = lerp(upper.rotation.z, Math.sin(cycle) * 0.09 * hoist, climbBlend);

      armL.rotation.set(
        lerp(-0.9, -2.72, reachL) * (1 - p * 0.25),
        0.22 - reachL * 0.14,
        -0.16
      );
      armR.rotation.set(
        lerp(-0.9, -2.72, reachR) * (1 - p * 0.25),
        -0.22 + reachR * 0.14,
        0.16
      );

      legL.position.y = lerp(legL.position.y, 0.84 + reachL * 0.16, climbBlend);
      legR.position.y = lerp(legR.position.y, 0.84 + reachR * 0.16, climbBlend);
      legL.rotation.x = lerp(-0.18, -1.32, reachL);
      legR.rotation.x = lerp(-0.18, -1.32, reachR);

      rifle.position.set(lerp(rifle.position.x, -0.05, climbBlend), lerp(rifle.position.y, 0.26, climbBlend), lerp(rifle.position.z, 0.2, climbBlend));
      rifle.rotation.set(lerp(rifle.rotation.x, -0.62, climbBlend), lerp(rifle.rotation.y, -1.15, climbBlend), lerp(rifle.rotation.z, 0.42, climbBlend));
    }

    if (p >= 1) {
      bot.climbing = false;
      bot.pos.copy(bot.climbEnd);
      bot.vel.set(0, 0, 0);
      bot.grounded = true;
      bot.lastPos.copy(bot.pos);
      depenetrateEntityXZ(bot.pos, CFG.playerRadius, bot.climbNeedCrouch ? 1.15 : 1.7);
      if (bot.crouching && !bot.climbNeedCrouch && !hasHeadroomAt(bot.pos.x, bot.pos.y, bot.pos.z, CFG.playerRadius, 1.7)) {
        bot.crouching = true;
      } else {
        bot.crouching = bot.climbNeedCrouch;
      }
      bot.stuck = 0;
    }

    bot.mesh.position.copy(bot.pos);
    bot.mesh.rotation.y = bot.yaw;
    return;
  }

  // Battle Royale weapon scavenging for bots when idle
  if (G.mode.br && !bot.target && Math.random() < dt * 2.2) {
    const upgradedId = onBotTryLootHook(bot.pos, bot.wdef.id);
    if (upgradedId && WEAPONS[upgradedId]) {
      bot.wdef = WEAPONS[upgradedId];
      bot.mag = bot.wdef.mag;
      bot.reloading = false;
    }
  }

  if (G.time - bot.hurtAt > 5 && bot.hp < bot.maxHp) {
    bot.hp = Math.min(bot.maxHp, bot.hp + 14 * dt);
  }

  // Perception (zero-GC, symmetric across bots & player, multi-height LOS for cover peeking)
  const eyeY = bot.crouching ? 1.05 : 1.5;
  const eye = SCRATCH.v1.set(bot.pos.x, bot.pos.y + eyeY, bot.pos.z);
  const targetPosTmp = SCRATCH.v2;
  const fwdX = Math.sin(bot.yaw);
  const fwdZ = Math.cos(bot.yaw);
  const recentlyHurt = G.time - bot.hurtAt < 1.8;
  const hearDist = 28 + G.diff.hearBonus;
  const prevTarget = bot.target;

  const canSeeEntity = (ent: CombatEntity): boolean => {
    const chestY = ent.pos.y + (ent.crouching ? 0.88 : 1.25);
    if (hasLOS(eye, targetPosTmp.set(ent.pos.x, chestY, ent.pos.z))) return true;
    const headY = ent.pos.y + (ent.crouching ? 1.08 : 1.58);
    return hasLOS(eye, targetPosTmp.set(ent.pos.x, headY, ent.pos.z));
  };

  let target: CombatEntity | null = null;
  let targetDist = 1e9;
  let bestScore = 1e9;
  const maxSpotDist = G.mode.br ? 115 : 80;
  for (let i = 0; i < G.targets.length; i++) {
    const e = G.targets[i];
    if (e === bot || !e.alive || !isEnemy(bot, e)) continue;
    const ddx = e.pos.x - bot.pos.x;
    const ddz = e.pos.z - bot.pos.z;
    const d = Math.hypot(ddx, ddz);
    if (d > maxSpotDist) continue;
    const invD = d > 1e-4 ? 1 / d : 1;
    const dot = ddx * invD * fwdX + ddz * invD * fwdZ;
    const firingRecently = (e.lastShotAt ?? -99) > G.time - 1.8 && d < hearDist;
    const hurtByThis = bot.lastAttacker === e && G.time - bot.hurtAt < 2.8;
    if (dot < G.diff.fovDot && d > 9 && !(recentlyHurt && d < 28) && !firingRecently && !hurtByThis) continue;
    if (!canSeeEntity(e)) continue;
    // Prefer finishing weak enemies & maintaining lock on current threat unless a much closer enemy jumps in
    const lowHpBonus = e.hp < 40 ? 0.78 : 1.0;
    const score = d * lowHpBonus * (e === prevTarget ? 0.72 : 1.0);
    if (score < bestScore) {
      bestScore = score;
      targetDist = d;
      target = e;
    }
  }

  if (target) {
    bot.target = target;
    if (!bot.lastSeen) bot.lastSeen = target.pos.clone();
    else bot.lastSeen.copy(target.pos);
    bot.lastSeenAt = G.time;
    shareTeamIntel(bot.team, target.pos);
    if (target !== prevTarget) {
      bot.reactionEnd = G.time + lerp(0.36, 0.1, bot.skill) * G.diff.react;
    }
  } else if (bot.target && (!bot.target.alive || bot.lastSeenAt < G.time - 1.6)) {
    bot.target = null;
  }

  // Movement intent (zero-GC)
  const desired = SCRATCH.v3.set(0, 0, 0);
  let speed = 4.6 + bot.skill * 1.65;
  let wantSprint = false;
  let covering = false;

  if (bot.target && bot.target.alive) {
    const t = bot.target;
    const canSee = canSeeEntity(t);
    const dx = t.pos.x - bot.pos.x;
    const dz = t.pos.z - bot.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = dx / d;
    const nz = dz / d;
    const preferred = bot.pref + (1 - bot.skill) * 4;

    // Clear finished cover once reloaded & healthy enough
    if (bot.coverPos && !bot.reloading && bot.hp >= 62 && G.time > bot.coverUntil - 1.2) {
      bot.coverPos = null;
      bot.coverUntil = 0;
    }

    const needCover = bot.hp < 40 + G.diff.level * 5 || (bot.reloading && d < 24);
    covering = !!(bot.coverPos && G.time < bot.coverUntil);
    if (!covering && needCover && G.time > bot.coverCd) {
      bot.coverCd = G.time + 8.5 / Math.max(0.35, G.diff.tacticalReact);
      if (Math.random() < clamp(G.diff.tacticalReact, 0.25, 1)) {
        const c = findCover(bot, t.pos);
        if (c) {
          bot.coverPos = c;
          bot.coverUntil = G.time + rand(2.2, 3.8);
          bot.path = [];
          covering = true;
        }
      }
    }

    if (covering && bot.coverPos) {
      const st = botPathStep(bot, bot.coverPos);
      if (st) desired.set(st.x, 0, st.z);
      wantSprint = true;
      speed = 6.9 + bot.skill * 0.9;
    } else if (!canSee && bot.lastSeen) {
      // Target briefly ducked behind cover: path aggressively toward lastSeen while keeping pre-aimed
      const st = botPathStep(bot, bot.lastSeen);
      if (st) desired.set(st.x, 0, st.z);
      if (!bot.reloading) {
        wantSprint = true;
        speed = 6.6 + bot.skill * 0.9;
      }
    } else {
      // Check if capping an unowned Domination flag — fight from inside cap ring rather than chasing off it
      let holdCapFlag = false;
      if (G.mode.id === 'dom' && G.flags.length) {
        for (let fi = 0; fi < G.flags.length; fi++) {
          const f = G.flags[fi];
          if (f.owner !== bot.team && Math.hypot(bot.pos.x - f.x, bot.pos.z - f.z) < 5.2) {
            holdCapFlag = true;
            break;
          }
        }
      }

      let forward = 0;
      if (!holdCapFlag) {
        if (d > preferred + 3) {
          forward = 1;
          if (d > preferred + 8 && !bot.reloading) wantSprint = true;
        } else if (d < preferred - 4) {
          forward = -0.75;
        }
      }
      if (bot.strafeUntil < G.time) {
        bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
        bot.strafeUntil = G.time + rand(0.6, 1.6) / Math.max(0.75, Math.sqrt(G.diff.tacticalReact));
      }
      let strafe = bot.strafeDir * (0.65 + 0.25 * clamp(G.diff.tacticalReact, 0.2, 1.2));
      if (!holdCapFlag && bot.flanker && d > preferred + 3) {
        strafe = bot.flankSide * 0.95;
        forward = 0.65;
        if (!bot.reloading) wantSprint = true;
      }
      if (wantSprint) speed = 6.8 + bot.skill * 0.85;
      desired.set(nx * forward - nz * strafe, 0, nz * forward + nx * strafe);
      if (desired.lengthSq() > 1e-6) {
        desired.normalize();
        // Wall-whisker check: don't blindly backpedal or strafe straight into a wall during combat
        const probe = traceWorld(eye, desired, 1.45);
        if (probe.hit) {
          bot.strafeDir *= -1;
          strafe = -strafe;
          if (forward < 0) forward = 0.15;
          desired.set(nx * forward - nz * strafe, 0, nz * forward + nx * strafe);
          if (desired.lengthSq() > 1e-6) desired.normalize();
        }
      }
    }

    const aimTargetPos = canSee || !bot.lastSeen ? t.pos : bot.lastSeen;
    const aimY = aimTargetPos.y + (canSee && t.crouching ? 1.0 : 1.35);
    const wantYaw = Math.atan2(aimTargetPos.x - bot.pos.x, aimTargetPos.z - bot.pos.z);
    const dyaw = ((wantYaw - bot.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const maxTurn = G.diff.turnSpeed * dt;
    bot.yaw += clamp(dyaw, -maxTurn, maxTurn);

    const aimSpeed = (5 + bot.skill * 9) * G.diff.aimTrack;
    bot.aimErr.x = lerp(bot.aimErr.x, 0, clamp(dt * aimSpeed, 0, 1));
    bot.aimErr.y = lerp(bot.aimErr.y, 0, clamp(dt * aimSpeed, 0, 1));
    if (bot.aimErrT > 0) bot.aimErrT -= dt;
    else if (Math.random() < dt * 0.8) {
      bot.aimErr.set(
        rand(-1, 1) * (1 - bot.skill) * 0.08 * G.diff.inaccMul,
        rand(-1, 1) * (1 - bot.skill) * 0.06 * G.diff.inaccMul,
        0
      );
    }

    const distFactor = clamp(d / 45, 0, 1);
    // Keep bots crisper when dueling other bots so AI firefights produce decisive kills
    const vsBotPrecision = t.isBot ? 0.65 : 1.0;
    const inaccuracy =
      ((1 - bot.skill) * 0.052 + distFactor * 0.034) *
      G.diff.inaccMul *
      vsBotPrecision *
      (wd.id === 'sniper' || wd.id === 'dmr' ? 0.45 : 1);
    const aimDir = SCRATCH.v4
      .set(t.pos.x - bot.pos.x, aimY - (bot.pos.y + eyeY), t.pos.z - bot.pos.z)
      .normalize();
    aimDir.x += rand(-1, 1) * inaccuracy + bot.aimErr.x * vsBotPrecision;
    aimDir.y += rand(-1, 1) * inaccuracy * 0.8 + bot.aimErr.y * vsBotPrecision;
    aimDir.z += rand(-1, 1) * inaccuracy;
    aimDir.normalize();

    const facing = Math.abs(dyaw) < 0.24;

    bot.fireCd -= dt;
    if (bot.reloading) {
      if (G.time > bot.reloadEnd) {
        bot.reloading = false;
        bot.mag = wd.mag;
      }
    } else if (bot.mag <= 0) {
      bot.reloading = true;
      bot.reloadDur = wd.reload * 0.9;
      bot.reloadEnd = G.time + bot.reloadDur;
    } else if (canSee && facing && bot.reactionEnd < G.time && bot.burstPause < G.time && d < wd.range * 1.15) {
      wantSprint = false;
      const semi = !wd.auto && !wd.burst;
      if (bot.burst <= 0) bot.burst = semi ? 1 : wd.burst ? 1 : t.isBot ? randi(4, 7) : randi(3, 6);
      if (bot.fireCd <= 0) {
        botFire(bot, eye, aimDir);
        bot.mag--;
        bot.burst--;
        if (wd.burst) {
          bot.burstShots = (bot.burstShots || 0) + 1;
          if (bot.burstShots >= wd.burst) {
            bot.burstShots = 0;
            bot.fireCd = (0.34 + (1 - bot.skill) * 0.25) * G.diff.fireCadenceMul;
          } else bot.fireCd = Math.max(0.08, (60 / wd.rpm) * G.diff.fireCadenceMul);
        } else if (semi) {
          bot.fireCd = (Math.max(60 / wd.rpm, 0.34) + (1 - bot.skill) * 0.36) * G.diff.fireCadenceMul;
        } else {
          bot.fireCd = Math.max(0.085, (60 / wd.rpm) * (1 + (1 - bot.skill) * 0.42) * G.diff.fireCadenceMul);
        }
        if (bot.burst <= 0) {
          const botDuelScale = t.isBot ? 0.55 : 1.0;
          bot.burstPause =
            G.time +
            rand(0.24, 0.62) * (1.4 - bot.skill * 0.6) * G.diff.burstPauseMul * botDuelScale * (semi ? 0.35 : 1);
        }
      }
    }

    if (
      bot.nades > 0 &&
      G.time > bot.nadeCd &&
      d > 10 &&
      d < 28 &&
      (canSee || G.time - bot.lastSeenAt < 1.5) &&
      Math.random() < dt * 0.55 * G.diff.tacticalReact
    ) {
      botThrowNade(bot, t);
    }
  } else {
    const goal = botIdleGoal(bot);
    if (goal) {
      const st = botPathStep(bot, goal);
      if (st) {
        desired.set(st.x, 0, st.z);
        // If chasing recent contact close-by, pre-aim toward lastSeen while moving
        const lookAtLastSeen = bot.lastSeen && G.time - bot.lastSeenAt < 4.5 && Math.hypot(bot.lastSeen.x - bot.pos.x, bot.lastSeen.z - bot.pos.z) < 18;
        const wantYaw = lookAtLastSeen
          ? Math.atan2(bot.lastSeen!.x - bot.pos.x, bot.lastSeen!.z - bot.pos.z)
          : Math.atan2(st.dx, st.dz);
        const dyaw = ((wantYaw - bot.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const idleTurn = G.diff.turnSpeed * 0.82 * dt;
        bot.yaw += clamp(dyaw, -idleTurn, idleTurn);
        if (!bot.reloading) {
          wantSprint = !lookAtLastSeen;
          speed = lookAtLastSeen ? 5.6 + bot.skill * 0.7 : 7.0 + bot.skill * 0.85;
        }
      }
    }
    if (bot.mag < wd.mag && !bot.reloading) {
      bot.reloading = true;
      bot.reloadDur = wd.reload * 0.8;
      bot.reloadEnd = G.time + bot.reloadDur;
    }
    if (bot.reloading && G.time > bot.reloadEnd) {
      bot.reloading = false;
      bot.mag = wd.mag;
    }
    bot.burst = 0;
  }

  for (let i = 0; i < G.projectiles.length; i++) {
    const pr = G.projectiles[i];
    if (pr.type !== 'frag') continue;
    const gx = bot.pos.x - pr.pos.x;
    const gz = bot.pos.z - pr.pos.z;
    const gd = Math.hypot(gx, gz);
    if (gd < 6.5 && Math.abs(pr.pos.y - bot.pos.y) < 4) {
      desired.set(gx / (gd || 1), 0, gz / (gd || 1));
      speed = 7.4;
      wantSprint = true;
      bot.path = [];
      break;
    }
  }

  // Tactical slide trigger while sprinting (scaled by bot level tactical reactivity)
  const tact = G.diff.tacticalReact;
  if (bot.sliding) {
    bot.slideTime -= dt;
    if (bot.slideTime <= 0 || !bot.grounded) {
      bot.sliding = false;
    }
  } else if (
    bot.grounded &&
    wantSprint &&
    desired.lengthSq() > 0.2 &&
    G.time >= bot.slideCd &&
    ((bot.target && targetDist > 5 && targetDist < 18 && Math.random() < dt * 2.1 * tact) ||
      (recentlyHurt && Math.random() < dt * 3.4 * tact) ||
      (covering && Math.random() < dt * 1.4 * tact))
  ) {
    bot.sliding = true;
    bot.slideTime = 0.56;
    bot.slideCd = G.time + rand(3.2, 6.0) / Math.max(0.5, tact);
    bot.slideDir.copy(desired).normalize();
  }

  const wasCrouching = bot.crouching;
  bot.crouching = bot.sliding;
  if (wasCrouching && !bot.crouching && !hasHeadroomAt(bot.pos.x, bot.pos.y, bot.pos.z, CFG.playerRadius, 1.7)) {
    bot.crouching = true;
  }
  bot.sprinting = wantSprint && !bot.sliding && !bot.crouching && !bot.reloading && desired.lengthSq() > 0.1;

  if (bot.sliding) {
    const slideProg = 1 - clamp(bot.slideTime / 0.56, 0, 1);
    const slideSpd = lerp(8.4, 3.4, slideProg);
    bot.vel.x = bot.slideDir.x * slideSpd;
    bot.vel.z = bot.slideDir.z * slideSpd;
  } else {
    const accel = 24;
    bot.vel.x = lerp(bot.vel.x, desired.x * speed, clamp(accel * dt, 0, 1));
    bot.vel.z = lerp(bot.vel.z, desired.z * speed, clamp(accel * dt, 0, 1));
  }
  moveEntity(bot, dt, CFG.playerRadius, bot.crouching ? 1.15 : 1.7);

  const moved = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
  const wantClimbCheck =
    !bot.sliding &&
    desired.lengthSq() > 0.12 &&
    (moved < 0.045 || (!bot.grounded && bot.vel.y > -6.0));
  if (wantClimbCheck && findClimbLedge(bot.pos.x, bot.pos.y, bot.pos.z, desired.x, desired.z, CFG.playerRadius, BOT_CLIMB_OUT)) {
    startBotClimb(bot, BOT_CLIMB_OUT);
    bot.lastPos.copy(bot.pos);
    bot.stuckAnchor.copy(bot.pos);
    bot.stuckCheckAt = G.time + 0.5;
    bot.stuckFailCount = 0;
    return;
  }

  // Time-averaged stuck recovery (frame-rate independent, detects corner scraping & deadlocks)
  if (desired.lengthSq() > 0.1 && !bot.sliding) {
    if (G.time >= bot.stuckCheckAt) {
      const disp = Math.hypot(bot.pos.x - bot.stuckAnchor.x, bot.pos.z - bot.stuckAnchor.z);
      bot.stuckAnchor.copy(bot.pos);
      bot.stuckCheckAt = G.time + 0.42;
      if (disp < 0.55) {
        bot.stuckFailCount++;
        bot.path = [];
        bot.repathAt = 0;
        bot.strafeDir *= -1;
        // Try angled ledge climb or perpendicular slide-out impulse
        const perpX = -desired.z * bot.strafeDir;
        const perpZ = desired.x * bot.strafeDir;
        if (findClimbLedge(bot.pos.x, bot.pos.y, bot.pos.z, perpX * 0.45 + desired.x * 0.85, perpZ * 0.45 + desired.z * 0.85, CFG.playerRadius, BOT_CLIMB_OUT)) {
          startBotClimb(bot, BOT_CLIMB_OUT);
          bot.lastPos.copy(bot.pos);
          return;
        }
        bot.vel.x += perpX * 4.5;
        bot.vel.z += perpZ * 4.5;
        bot.vel.y = Math.max(bot.vel.y, 4.2);
        if (bot.stuckFailCount >= 2) {
          bot.stuckFailCount = 0;
          bot.patrolPoint = null;
          bot.objGoal = null;
          bot.coverPos = null;
          bot.noiseGoal = null;
          bot.intelGoal = null;
        }
      } else {
        bot.stuckFailCount = 0;
      }
    }
  } else {
    bot.stuckAnchor.copy(bot.pos);
    bot.stuckCheckAt = G.time + 0.42;
    bot.stuckFailCount = 0;
  }
  bot.lastPos.copy(bot.pos);

  if (bot.rig.charAnim) {
    updateBotCharacterAnim(bot, dt, G.time);
  } else {
    // Articulated fallback animations: running, sprinting, sliding, reloading
    const hsp = Math.hypot(bot.vel.x, bot.vel.z);
    const { upper, armL, armR, legL, legR, rifle } = bot.rig;
    const blend = clamp(dt * 14, 0, 1);

    if (bot.sliding) {
      upper.position.y = lerp(upper.position.y, 0.44, blend);
      upper.rotation.x = lerp(upper.rotation.x, -0.42, blend);
      upper.rotation.z = lerp(upper.rotation.z, 0.08 * bot.strafeDir, blend);
      legL.position.y = lerp(legL.position.y, 0.42, blend);
      legR.position.y = lerp(legR.position.y, 0.42, blend);
      legL.rotation.x = lerp(legL.rotation.x, -1.28, blend);
      legR.rotation.x = lerp(legR.rotation.x, -0.92, blend);
    } else {
      legL.position.y = lerp(legL.position.y, 0.85, blend);
      legR.position.y = lerp(legR.position.y, 0.85, blend);
      if (bot.grounded && hsp > 0.35) {
        bot.walkPhase += dt * hsp * 2.15;
        const stride = clamp(hsp / 6.2, 0, 1.15) * (bot.sprinting ? 0.94 : 0.68);
        const swing = Math.sin(bot.walkPhase) * stride;
        const bounce = Math.abs(Math.sin(bot.walkPhase)) * (bot.sprinting ? 0.075 : 0.04);
        legL.rotation.x = swing;
        legR.rotation.x = -swing;
        upper.position.y = lerp(upper.position.y, 0.86 + bounce, blend);
        upper.rotation.x = lerp(upper.rotation.x, bot.sprinting ? 0.26 : 0.06, blend);
        upper.rotation.z = lerp(upper.rotation.z, Math.cos(bot.walkPhase) * (bot.sprinting ? 0.045 : 0.018), blend);
      } else {
        legL.rotation.x = lerp(legL.rotation.x, 0, blend);
        legR.rotation.x = lerp(legR.rotation.x, 0, blend);
        upper.position.y = lerp(upper.position.y, 0.86, blend);
        upper.rotation.x = lerp(upper.rotation.x, 0, blend);
        upper.rotation.z = lerp(upper.rotation.z, 0, blend);
      }
    }

    if (bot.reloading) {
      const dur = Math.max(0.4, bot.reloadDur || 1.5);
      const p = clamp(1 - (bot.reloadEnd - G.time) / dur, 0, 1);
      const swapWave = Math.sin(p * Math.PI * 2);
      rifle.position.set(lerp(rifle.position.x, 0.16, blend), lerp(rifle.position.y, 0.3, blend), lerp(rifle.position.z, 0.33, blend));
      rifle.rotation.set(lerp(rifle.rotation.x, 0.44, blend), lerp(rifle.rotation.y, 0.56, blend), lerp(rifle.rotation.z, 0.32, blend));
      armL.rotation.set(-0.72 - swapWave * 0.45, 0.42, 0.3);
      armR.rotation.set(-0.82, -0.15, 0);
    } else if (bot.sprinting) {
      const armSwing = Math.sin(bot.walkPhase) * 0.16;
      rifle.position.set(lerp(rifle.position.x, 0.1, blend), lerp(rifle.position.y, 0.34, blend), lerp(rifle.position.z, 0.32, blend));
      rifle.rotation.set(lerp(rifle.rotation.x, 0.18, blend), lerp(rifle.rotation.y, -0.72, blend), lerp(rifle.rotation.z, -0.35, blend));
      armL.rotation.set(-0.98 + armSwing, 0.48, 0);
      armR.rotation.set(-0.85 - armSwing, -0.28, 0);
    } else {
      const idleWave = hsp > 0.35 ? Math.sin(bot.walkPhase) * 0.08 : 0;
      rifle.position.set(lerp(rifle.position.x, 0.24, blend), lerp(rifle.position.y, 0.42, blend), lerp(rifle.position.z, 0.36, blend));
      rifle.rotation.set(lerp(rifle.rotation.x, 0.05, blend), lerp(rifle.rotation.y, 0, blend), lerp(rifle.rotation.z, 0, blend));
      armL.rotation.set(-1.02 + idleWave, 0.36, 0);
      armR.rotation.set(-0.98 - idleWave, -0.05, 0);
    }
  }

  bot.mesh.position.copy(bot.pos);
  bot.mesh.rotation.y = bot.yaw;
}

function botFire(bot: BotEntity, eye: THREE.Vector3, dir: THREE.Vector3): void {
  const wd = bot.wdef;
  triggerBotShotAnim(bot, G.time);
  if (!wd.suppressed) {
    bot.lastShotAt = G.time;
    emitGunshotNoise(bot, bot.pos.x, bot.pos.z, 26);
  }
  const dp = G.player ? Math.hypot(bot.pos.x - G.player.pos.x, bot.pos.z - G.player.pos.z) : 99;
  if (dp < 55) Audio2.shoot(wd.sfx);
  const muzzle = SCRATCH.v5.set(
    bot.pos.x + Math.sin(bot.yaw) * 0.5,
    bot.pos.y + (bot.crouching ? 0.95 : 1.35),
    bot.pos.z + Math.cos(bot.yaw) * 0.5
  );
  if (weaponHasMuzzleBurst(wd.id) && dp < 45) {
    const burstScale =
      (wd.pellets
        ? 1.25
        : wd.id === 'lmg' || wd.id === 'dmr' || wd.id === 'sks' || wd.id === 'tabuk'
          ? 1.1
          : wd.id === 'smg' || wd.id === 'pp2000' || wd.id === 'honeybadger' || wd.id === 'tacpistol'
            ? 0.85
            : 1.0) * (wd.suppressed ? 0.55 : 1.0);
    FX.muzzleBurst(muzzle, dir, burstScale);
  }
  const pellets = wd.pellets || 1;
  const pelletDir = SCRATCH.v8;
  for (let p = 0; p < pellets; p++) {
    if (pellets > 1) {
      pelletDir
        .copy(dir)
        .set(dir.x + rand(-1, 1) * 0.05, dir.y + rand(-1, 1) * 0.05, dir.z + rand(-1, 1) * 0.05)
        .normalize();
    } else {
      pelletDir.copy(dir);
    }
    const hit = traceShot(eye, pelletDir, wd.range * 1.3, bot);
    if (hit.type === 'entity' && hit.entity) {
      const vsPlayer = !!hit.entity.isPlayer;
      let body = vsPlayer
        ? wd.dmg * 0.25 * G.diff.dmg
        : wd.dmg * 0.72 * (0.88 + 0.12 * G.diff.dmg);
      if (hit.dist > wd.falloff[0]) {
        body *= lerp(1, 0.55, clamp((hit.dist - wd.falloff[0]) / (wd.falloff[1] - wd.falloff[0]), 0, 1));
      }
      const maxHead = vsPlayer ? 1.35 : 2.0;
      const dmg = hit.head ? body * Math.min(wd.headMul, maxHead) : body;
      damageEntity(hit.entity, dmg, hit.head, bot, wd.name);
    } else if (hit.type === 'world') {
      if (Math.random() < 0.4 && dp < 40) Audio2.impact();
    }
    FX.tracer(muzzle, hit.point, wd.tracer);
  }
}

/* ------------------------------------------------------------
   AMMO PICKUPS (Fixed map supply crates + enemy death drops, zero GC)
   ------------------------------------------------------------ */
interface AmmoPickupSlot {
  group: THREE.Group;
  box: THREE.Mesh;
  active: boolean;
  isCrate: boolean;
  x: number;
  baseY: number;
  z: number;
  respawnAt: number;
  expiresAt: number;
  phase: number;
}

const MAX_AMMO_CRATES = 3;
const MAX_AMMO_DROPS = 5;
let ammoRoot: THREE.Group | null = null;
let ammoBoxGeo: THREE.BufferGeometry | null = null;
let ammoRingGeo: THREE.RingGeometry | null = null;
let ammoRingMat: THREE.MeshBasicMaterial | null = null;
const ammoSlots: AmmoPickupSlot[] = [];
let ammoDropCursor = 0;

function ensureAmmoPool(scene: THREE.Scene): void {
  if (ammoRoot) {
    if (ammoRoot.parent !== scene) scene.add(ammoRoot);
    return;
  }
  ammoRoot = new THREE.Group();
  scene.add(ammoRoot);

  const parts = [
    makeShadedBox(0, 0, 0, 0.44, 0.24, 0.28, 0x2c4734),
    makeShadedBox(0, 0.04, 0, 0.46, 0.06, 0.1, 0xf2c94c),
    makeShadedBox(0, 0.13, 0, 0.22, 0.04, 0.16, 0x62f5a6),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  ammoBoxGeo = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();

  ammoRingGeo = new THREE.RingGeometry(0.4, 0.5, 14);
  ammoRingMat = new THREE.MeshBasicMaterial({
    color: 0x62f5a6,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });

  const total = MAX_AMMO_CRATES + MAX_AMMO_DROPS;
  for (let i = 0; i < total; i++) {
    const isCrate = i < MAX_AMMO_CRATES;
    const group = new THREE.Group();
    const box = new THREE.Mesh(ammoBoxGeo, UNLIT_VERTEX_MAT);
    if (!isCrate) box.scale.setScalar(0.82);
    box.position.y = 0.24;

    const ring = new THREE.Mesh(ammoRingGeo, ammoRingMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    if (!isCrate) ring.scale.setScalar(0.82);

    group.add(box, ring);
    group.visible = false;
    ammoRoot.add(group);
    ammoSlots.push({
      group,
      box,
      active: false,
      isCrate,
      x: 0,
      baseY: 0,
      z: 0,
      respawnAt: -1,
      expiresAt: Infinity,
      phase: i * 1.1,
    });
  }
}

export function clearAmmoPickups(): void {
  ammoDropCursor = 0;
  for (let i = 0; i < ammoSlots.length; i++) {
    const s = ammoSlots[i];
    s.active = false;
    s.respawnAt = -1;
    s.expiresAt = Infinity;
    s.group.visible = false;
  }
}

export function initAmmoPickups(scene: THREE.Scene): void {
  ensureAmmoPool(scene);
  clearAmmoPickups();

  const span = Math.max(12, WORLD_SIZE * 0.32);
  const anchors: [number, number][] = [
    [0, 0],
    [span, -span],
    [-span, span],
  ];

  for (let i = 0; i < MAX_AMMO_CRATES; i++) {
    const [ax, az] = anchors[i];
    const spot = freeNavPoint(ax, az) || new V3(ax, 0, az);
    const y = groundHeightAt(spot.x, spot.z, 2.5, 0.3);
    const s = ammoSlots[i];
    s.x = spot.x;
    s.baseY = y;
    s.z = spot.z;
    s.active = true;
    s.respawnAt = -1;
    s.expiresAt = Infinity;
    s.group.position.set(s.x, s.baseY, s.z);
    s.group.visible = true;
  }
}

export function spawnAmmoDrop(x: number, y: number, z: number): void {
  if (ammoSlots.length <= MAX_AMMO_CRATES) return;
  const idx = MAX_AMMO_CRATES + (ammoDropCursor++ % MAX_AMMO_DROPS);
  const s = ammoSlots[idx];
  const gy = groundHeightAt(x, z, y + 0.6, 0.25);
  s.x = x;
  s.baseY = gy;
  s.z = z;
  s.active = true;
  s.respawnAt = -1;
  s.expiresAt = G.time + 12;
  s.group.position.set(x, gy, z);
  s.group.visible = true;
}

export function updateAmmoPickups(
  dt: number,
  playerPos: THREE.Vector3,
  playerAlive: boolean,
  collectFn: (amountRatio: number, minMags: number) => number
): void {
  for (let i = 0; i < ammoSlots.length; i++) {
    const s = ammoSlots[i];
    if (!s.active) {
      if (s.isCrate && s.respawnAt >= 0 && G.time >= s.respawnAt) {
        s.active = true;
        s.respawnAt = -1;
        s.group.visible = true;
      }
      continue;
    }

    if (!s.isCrate && G.time >= s.expiresAt) {
      s.active = false;
      s.group.visible = false;
      continue;
    }

    s.phase += dt * 2.4;
    s.box.rotation.y += dt * 1.9;
    s.box.position.y = 0.24 + Math.sin(s.phase) * 0.055;

    if (!playerAlive) continue;
    const dx = playerPos.x - s.x;
    const dz = playerPos.z - s.z;
    if (dx * dx + dz * dz <= 1.85 * 1.85 && Math.abs(playerPos.y - s.baseY) <= 1.75) {
      const gained = collectFn(s.isCrate ? 0.5 : 0.3, s.isCrate ? 2 : 1);
      if (gained > 0) {
        s.active = false;
        s.group.visible = false;
        if (s.isCrate) s.respawnAt = G.time + 24;
      }
    }
  }
}

