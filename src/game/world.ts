import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CFG, makeShadedBox, makeShadedCylinder, SCRATCH, UNLIT_VERTEX_MAT } from './core';
import { disposeGrass, initGrass } from './grass';
import type { MapDef } from './maps';

export interface Collider {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  isCyl?: boolean;
}

export const COLLIDERS: Collider[] = [];
export let WORLD_SIZE = 76;

// Uniform 2D spatial hash grid for O(1) nearby collider queries and DDA raycasts
const GRID_CELL = 8;
let gridMin = -46;
let gridMax = 46;
let gridDim = 12;
let gridCells: number[][] = [];
let visitedStamp = new Uint32Array(0);
let stampCounter = 1;

let worldGroup: THREE.Group | null = null;
let staticGeos: THREE.BufferGeometry[] = [];
const groundMats: THREE.MeshBasicMaterial[] = [];

const MINIMAP_CACHE_SIZE = 1024;
let minimapCanvas: HTMLCanvasElement | null = null;
let minimapPxPerMeter = 1;
let minimapReady = false;

function bakeMinimapLayout(): void {
  if (typeof document === 'undefined') return;
  if (!minimapCanvas) {
    minimapCanvas = document.createElement('canvas');
    minimapCanvas.width = MINIMAP_CACHE_SIZE;
    minimapCanvas.height = MINIMAP_CACHE_SIZE;
  }
  const ctx = minimapCanvas.getContext('2d');
  if (!ctx) return;

  const S = Math.max(1, WORLD_SIZE);
  const half = S * 0.5;
  const pxPerM = MINIMAP_CACHE_SIZE / S;
  minimapPxPerMeter = pxPerM;

  ctx.clearRect(0, 0, MINIMAP_CACHE_SIZE, MINIMAP_CACHE_SIZE);

  // Subtle spatial grid lines so movement & orientation feel anchored
  const gridStep = S > 400 ? 48 : S > 160 ? 24 : 12;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let w = -half + gridStep; w < half; w += gridStep) {
    const p = (w + half) * pxPerM;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, MINIMAP_CACHE_SIZE);
    ctx.moveTo(0, p);
    ctx.lineTo(MINIMAP_CACHE_SIZE, p);
  }
  ctx.stroke();

  // Pass 1: Low cover (crates, barriers, vehicles)
  ctx.fillStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (c.minY >= 2.4 || c.maxY <= 0.22 || c.maxY > 1.7) continue;
    const x = (c.minX + half) * pxPerM;
    const z = (c.minZ + half) * pxPerM;
    const w = Math.max(1.5, (c.maxX - c.minX) * pxPerM);
    const d = Math.max(1.5, (c.maxZ - c.minZ) * pxPerM);
    if (c.isCyl) {
      ctx.beginPath();
      ctx.arc(x + w * 0.5, z + d * 0.5, Math.max(1.5, w * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(x, z, w, d);
      if (w >= 2.5 && d >= 2.5) ctx.strokeRect(x, z, w, d);
    }
  }

  // Pass 2: Full-height walls, buildings, and shipping containers
  ctx.fillStyle = 'rgba(203, 213, 225, 0.36)';
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.48)';
  ctx.lineWidth = 1;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (c.minY >= 2.4 || c.maxY <= 1.7) continue;
    const x = (c.minX + half) * pxPerM;
    const z = (c.minZ + half) * pxPerM;
    const w = Math.max(1.5, (c.maxX - c.minX) * pxPerM);
    const d = Math.max(1.5, (c.maxZ - c.minZ) * pxPerM);
    if (c.isCyl) {
      ctx.beginPath();
      ctx.arc(x + w * 0.5, z + d * 0.5, Math.max(1.5, w * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(x, z, w, d);
      if (w >= 2.5 && d >= 2.5) ctx.strokeRect(x, z, w, d);
    }
  }

  // Crisp arena perimeter border
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, MINIMAP_CACHE_SIZE - 2, MINIMAP_CACHE_SIZE - 2);

  minimapReady = true;
}

export function getMinimapLayout(): { canvas: HTMLCanvasElement; worldSize: number; pxPerMeter: number } | null {
  if (!minimapReady || !minimapCanvas) return null;
  return { canvas: minimapCanvas, worldSize: WORLD_SIZE, pxPerMeter: minimapPxPerMeter };
}

function pushGeo(geo: THREE.BufferGeometry): void {
  if (geo.index) {
    const ni = geo.toNonIndexed();
    geo.dispose();
    staticGeos.push(ni);
  } else {
    staticGeos.push(geo);
  }
}

export interface BlockOpts {
  solid?: boolean;
  rotY?: number;
}

export function addBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  colorHex: number,
  opts?: BlockOpts
): void {
  const rotY = opts?.rotY || 0;
  pushGeo(makeShadedBox(cx, cy, cz, w, h, d, colorHex, rotY));
  if (opts?.solid !== false) {
    COLLIDERS.push({
      minX: cx - w / 2,
      minY: cy - h / 2,
      minZ: cz - d / 2,
      maxX: cx + w / 2,
      maxY: cy + h / 2,
      maxZ: cz + d / 2,
    });
  }
}

// y is BASE of box
export function block(
  cx: number,
  baseY: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  colorHex: number,
  opts?: BlockOpts
): void {
  addBox(cx, baseY + h / 2, cz, w, h, d, colorHex, opts);
}

export function container(
  cx: number,
  cz: number,
  w: number,
  d: number,
  h: number,
  colorHex: number,
  baseY = 0
): void {
  block(cx, baseY, cz, w, h, d, colorHex);
}

export function crateStack(cx: number, cz: number, n: number, size: number, baseY = 0): number {
  let y = baseY;
  for (let i = 0; i < n; i++) {
    const s = size * (1 - i * 0.06);
    const off = i % 2 ? 0.12 : -0.1;
    block(cx + off, y, cz + off * 0.6, s, s, s, i % 2 ? 0xb58d50 : 0x9e773e);
    y += s;
  }
  return y;
}

export function barrier(cx: number, cz: number, len: number, rot: boolean, baseY = 0): void {
  const w = rot ? 0.5 : len;
  const d = rot ? len : 0.5;
  block(cx, baseY, cz, w, 1.1, d, 0x6c727a);
  block(cx, baseY + 1.1, cz, w * 0.8, 0.12, d * 0.8, 0x9aa0a8, { solid: false });
}

export function addCylinder(
  cx: number,
  baseY: number,
  cz: number,
  r: number,
  h: number,
  colorHex: number,
  solid = true
): void {
  pushGeo(makeShadedCylinder(cx, baseY + h / 2, cz, r, r, h, 8, colorHex));
  if (solid) {
    COLLIDERS.push({
      minX: cx - r,
      minY: baseY,
      minZ: cz - r,
      maxX: cx + r,
      maxY: baseY + h,
      maxZ: cz + r,
      isCyl: true,
    });
  }
}

function buildSpatialGrid(): void {
  const pad = 16;
  gridMin = -(WORLD_SIZE / 2 + pad);
  gridMax = WORLD_SIZE / 2 + pad;
  gridDim = Math.ceil((gridMax - gridMin) / GRID_CELL);
  const totalCells = gridDim * gridDim;
  gridCells = new Array(totalCells);
  for (let i = 0; i < totalCells; i++) gridCells[i] = [];

  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    const x0 = Math.max(0, Math.floor((c.minX - gridMin) / GRID_CELL));
    const x1 = Math.min(gridDim - 1, Math.floor((c.maxX - gridMin) / GRID_CELL));
    const z0 = Math.max(0, Math.floor((c.minZ - gridMin) / GRID_CELL));
    const z1 = Math.min(gridDim - 1, Math.floor((c.maxZ - gridMin) / GRID_CELL));
    for (let gz = z0; gz <= z1; gz++) {
      const row = gz * gridDim;
      for (let gx = x0; gx <= x1; gx++) {
        gridCells[row + gx].push(i);
      }
    }
  }
  visitedStamp = new Uint32Array(COLLIDERS.length);
  stampCounter = 1;
}

function nextStamp(): number {
  stampCounter++;
  if (stampCounter >= 0xfffffffe) {
    visitedStamp.fill(0);
    stampCounter = 1;
  }
  return stampCounter;
}

export function clearWorld(scene: THREE.Scene): void {
  if (worldGroup) {
    scene.remove(worldGroup);
    worldGroup.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    worldGroup = null;
  }
  while (groundMats.length) {
    groundMats.pop()?.dispose();
  }
  COLLIDERS.length = 0;
  staticGeos = [];
  minimapReady = false;
  disposeGrass();
}

export function buildWorld(scene: THREE.Scene, map: MapDef): void {
  clearWorld(scene);
  WORLD_SIZE = map.size;
  worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const S = WORLD_SIZE;
  const half = S / 2;

  // Unlit ground & distant skirt (2 clean planes)
  const gMat = new THREE.MeshBasicMaterial({ color: map.look.ground });
  groundMats.push(gMat);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), gMat);
  ground.rotation.x = -Math.PI / 2;
  worldGroup.add(ground);

  const sMat = new THREE.MeshBasicMaterial({ color: map.skirt });
  groundMats.push(sMat);
  const skirtSize = Math.max(840, S * 3.2);
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(skirtSize, skirtSize), sMat);
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.06;
  worldGroup.add(skirt);

  // Perimeter walls
  const wh = map.wallH || 9;
  block(0, 0, -half, S, wh, 2, map.look.wall);
  block(0, 0, half, S, wh, 2, map.look.wall);
  block(-half, 0, 0, 2, wh, S, map.look.wall);
  block(half, 0, 0, 2, wh, S, map.look.wall);

  map.build(half);

  // Merge all static arena geometry into a single draw call
  if (staticGeos.length > 0) {
    const merged = mergeGeometries(staticGeos, false);
    for (let i = 0; i < staticGeos.length; i++) staticGeos[i].dispose();
    staticGeos = [];
    const arenaMesh = new THREE.Mesh(merged, UNLIT_VERTEX_MAT);
    worldGroup.add(arenaMesh);
  }

  buildSpatialGrid();
  bakeMinimapLayout();
  initGrass(scene, S, COLLIDERS, map.id);

  // Solid unlit background + linear fog for crisp depth separation
  scene.background = new THREE.Color(map.look.sky);
  scene.fog = new THREE.Fog(map.look.fog, map.look.fogNear, map.look.fogFar);
}

/* ------------------------------------------------------------
   ZERO-GC SPATIAL COLLISION & RAYCAST QUERIES
   ------------------------------------------------------------ */
export function boxesOverlapXZ(c: Collider, x: number, z: number, r: number): boolean {
  return x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ;
}

export function overlaps3D(c: Collider, x: number, y: number, z: number, r: number, h: number): boolean {
  if (
    x + r <= c.minX ||
    x - r >= c.maxX ||
    z + r <= c.minZ ||
    z - r >= c.maxZ ||
    y + h <= c.minY + 0.03 ||
    y >= c.maxY - 0.03
  ) {
    return false;
  }
  if (c.isCyl) {
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const cr = (c.maxX - c.minX) * 0.5;
    const dx = x - cx;
    const dz = z - cz;
    const sumR = cr + r;
    return dx * dx + dz * dz < sumR * sumR;
  }
  return true;
}

export function groundHeightAt(
  x: number,
  z: number,
  feetY: number,
  radius: number,
  prevFeetY = feetY
): number {
  const r = radius * 0.985;
  const x0 = Math.max(0, Math.floor((x - r - gridMin) / GRID_CELL));
  const x1 = Math.min(gridDim - 1, Math.floor((x + r - gridMin) / GRID_CELL));
  const z0 = Math.max(0, Math.floor((z - r - gridMin) / GRID_CELL));
  const z1 = Math.min(gridDim - 1, Math.floor((z + r - gridMin) / GRID_CELL));
  const stamp = nextStamp();
  const maxStepY = Math.max(feetY + CFG.stepHeight + 0.02, prevFeetY + 0.05);
  let g = 0;

  for (let gz = z0; gz <= z1; gz++) {
    const row = gz * gridDim;
    for (let gx = x0; gx <= x1; gx++) {
      const list = gridCells[row + gx];
      for (let k = 0; k < list.length; k++) {
        const idx = list[k];
        if (visitedStamp[idx] === stamp) continue;
        visitedStamp[idx] = stamp;
        const c = COLLIDERS[idx];
        if (c.maxY <= g || c.maxY > maxStepY) continue;
        if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
          if (c.isCyl) {
            const cx = (c.minX + c.maxX) * 0.5;
            const cz = (c.minZ + c.maxZ) * 0.5;
            const cr = (c.maxX - c.minX) * 0.5;
            const dx = x - cx;
            const dz = z - cz;
            const sumR = cr + r;
            if (dx * dx + dz * dz >= sumR * sumR) continue;
          }
          g = c.maxY;
        }
      }
    }
  }
  return g;
}

export function queryCollidersInBounds(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  cb: (c: Collider) => boolean | void
): void {
  const x0 = Math.max(0, Math.floor((minX - gridMin) / GRID_CELL));
  const x1 = Math.min(gridDim - 1, Math.floor((maxX - gridMin) / GRID_CELL));
  const z0 = Math.max(0, Math.floor((minZ - gridMin) / GRID_CELL));
  const z1 = Math.min(gridDim - 1, Math.floor((maxZ - gridMin) / GRID_CELL));
  const stamp = nextStamp();

  for (let gz = z0; gz <= z1; gz++) {
    const row = gz * gridDim;
    for (let gx = x0; gx <= x1; gx++) {
      const list = gridCells[row + gx];
      for (let k = 0; k < list.length; k++) {
        const idx = list[k];
        if (visitedStamp[idx] === stamp) continue;
        visitedStamp[idx] = stamp;
        if (cb(COLLIDERS[idx]) === true) return;
      }
    }
  }
}

export function hasColliderOverlap(x: number, y: number, z: number, radius: number, height: number): boolean {
  let hit = false;
  queryCollidersInBounds(x - radius, x + radius, z - radius, z + radius, (c) => {
    if (overlaps3D(c, x, y, z, radius, height)) {
      hit = true;
      return true;
    }
  });
  return hit;
}

export function hasHeadroomAt(
  x: number,
  y: number,
  z: number,
  radius: number,
  standHeight: number,
  crouchClearY = 1.02
): boolean {
  const checkH = standHeight - crouchClearY;
  if (checkH <= 0.05) return true;
  return !hasColliderOverlap(x, y + crouchClearY, z, radius * 0.96, checkH);
}

export function depenetrateEntityXZ(pos: THREE.Vector3, radius: number, height: number): boolean {
  let moved = false;
  const eps = 0.002;
  for (let pass = 0; pass < 2; pass++) {
    let passMoved = false;
    queryCollidersInBounds(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius, (c) => {
      if (pos.y + height <= c.minY + 0.05 || pos.y >= c.maxY - 0.05) return;
      if (pos.x + radius <= c.minX || pos.x - radius >= c.maxX || pos.z + radius <= c.minZ || pos.z - radius >= c.maxZ) {
        return;
      }
      if (c.isCyl) {
        const cx = (c.minX + c.maxX) * 0.5;
        const cz = (c.minZ + c.maxZ) * 0.5;
        const cr = (c.maxX - c.minX) * 0.5;
        const dx = pos.x - cx;
        const dz = pos.z - cz;
        const distSq = dx * dx + dz * dz;
        const sumR = cr + radius;
        if (distSq >= sumR * sumR) return;
        const dist = Math.sqrt(distSq);
        if (dist > 1e-6) {
          const out = sumR - dist + eps;
          pos.x += (dx / dist) * out;
          pos.z += (dz / dist) * out;
        } else {
          pos.x = cx + sumR + eps;
        }
        moved = true;
        passMoved = true;
        return;
      }

      const pushLeft = pos.x + radius - c.minX;
      const pushRight = c.maxX - (pos.x - radius);
      const pushFront = pos.z + radius - c.minZ;
      const pushBack = c.maxZ - (pos.z - radius);
      const minPush = Math.min(pushLeft, pushRight, pushFront, pushBack);
      if (minPush <= 0) return;

      if (minPush === pushLeft) pos.x -= pushLeft + eps;
      else if (minPush === pushRight) pos.x += pushRight + eps;
      else if (minPush === pushFront) pos.z -= pushFront + eps;
      else pos.z += pushBack + eps;
      moved = true;
      passMoved = true;
    });
    if (!passMoved) break;
  }
  return moved;
}

export interface ClimbLedgeResult {
  valid: boolean;
  isVault: boolean;
  ledgeY: number;
  peakY: number;
  landX: number;
  landY: number;
  landZ: number;
  needCrouch: boolean;
}

const CLIMB_CAND_Y = new Float64Array(8);

export function findClimbLedge(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  radius: number,
  out: ClimbLedgeResult
): boolean {
  out.valid = false;
  const dirLen = Math.hypot(dirX, dirZ);
  if (dirLen < 1e-4) return false;
  const nx = dirX / dirLen;
  const nz = dirZ / dirLen;

  const minClimbY = y + CFG.stepHeight + 0.02;
  const maxClimbY = y + 2.35;
  const p1 = radius + 0.36;
  const p2 = radius + 0.64;
  const p1x = x + nx * p1;
  const p1z = z + nz * p1;
  const p2x = x + nx * p2;
  const p2z = z + nz * p2;
  const probeR = radius * 0.65;

  let candCount = 0;
  const minX = Math.min(x, p1x, p2x) - radius;
  const maxX = Math.max(x, p1x, p2x) + radius;
  const minZ = Math.min(z, p1z, p2z) - radius;
  const maxZ = Math.max(z, p1z, p2z) + radius;

  queryCollidersInBounds(minX, maxX, minZ, maxZ, (c) => {
    if (c.maxY <= minClimbY || c.maxY > maxClimbY || c.minY > y + 2.15) return;
    if (c.maxX - c.minX < 0.22 && c.maxZ - c.minZ < 0.22) return;
    const hit1 = overlaps3D(c, p1x, y + 0.3, p1z, probeR, Math.max(0.5, c.maxY - y - 0.3));
    const hit2 = !hit1 && overlaps3D(c, p2x, y + 0.3, p2z, probeR, Math.max(0.5, c.maxY - y - 0.3));
    if (!hit1 && !hit2) return;
    for (let i = 0; i < candCount; i++) {
      if (Math.abs(CLIMB_CAND_Y[i] - c.maxY) < 0.04) return;
    }
    if (candCount < CLIMB_CAND_Y.length) {
      CLIMB_CAND_Y[candCount++] = c.maxY;
    }
  });

  if (candCount === 0) return false;

  // Sort highest reachable ledge first
  for (let i = 0; i < candCount - 1; i++) {
    for (let j = i + 1; j < candCount; j++) {
      if (CLIMB_CAND_Y[j] > CLIMB_CAND_Y[i]) {
        const tmp = CLIMB_CAND_Y[i];
        CLIMB_CAND_Y[i] = CLIMB_CAND_Y[j];
        CLIMB_CAND_Y[j] = tmp;
      }
    }
  }

  const half = WORLD_SIZE / 2 - radius - 0.15;

  for (let i = 0; i < candCount; i++) {
    const ledgeY = CLIMB_CAND_Y[i];
    // Ensure vertical room directly above starting position before heaving up
    if (hasColliderOverlap(x, y + 1.05, z, radius * 0.82, Math.max(0.65, ledgeY - y + 0.15))) {
      continue;
    }

    // 1. Climb cleanly onto standable ledge / crate / container / roof top
    for (let li = 0; li < 2; li++) {
      const landDist = li === 0 ? radius + 0.58 : radius + 0.88;
      const landX = Math.max(-half, Math.min(half, x + nx * landDist));
      const landZ = Math.max(-half, Math.min(half, z + nz * landDist));
      const floorY = groundHeightAt(landX, landZ, ledgeY + 0.15, radius * 0.9, ledgeY + 0.15);
      if (Math.abs(floorY - ledgeY) <= 0.18 && !hasColliderOverlap(landX, floorY, landZ, radius * 0.92, 1.75)) {
        out.valid = true;
        out.isVault = false;
        out.ledgeY = ledgeY;
        out.peakY = floorY;
        out.landX = landX;
        out.landY = floorY;
        out.landZ = landZ;
        out.needCrouch = false;
        return true;
      }
    }

    // 2. Window / thin-wall vault: clear crouched space over sill onto lower floor behind obstacle
    const sillX = Math.max(-half, Math.min(half, x + nx * (radius + 0.46)));
    const sillZ = Math.max(-half, Math.min(half, z + nz * (radius + 0.46)));
    if (!hasColliderOverlap(sillX, ledgeY, sillZ, radius * 0.82, 1.08)) {
      for (let vi = 0; vi < 2; vi++) {
        const vaultDist = vi === 0 ? radius + 0.96 : radius + 1.28;
        const vLandX = Math.max(-half, Math.min(half, x + nx * vaultDist));
        const vLandZ = Math.max(-half, Math.min(half, z + nz * vaultDist));
        const vFloorY = groundHeightAt(vLandX, vLandZ, ledgeY + 0.1, radius * 0.9, ledgeY + 0.1);
        if (vFloorY < ledgeY - 0.2 && ledgeY - vFloorY <= 2.8) {
          const standClear = !hasColliderOverlap(vLandX, vFloorY, vLandZ, radius * 0.92, 1.75);
          const crouchClear = standClear || !hasColliderOverlap(vLandX, vFloorY, vLandZ, radius * 0.92, 1.1);
          if (crouchClear) {
            out.valid = true;
            out.isVault = true;
            out.ledgeY = ledgeY;
            out.peakY = ledgeY + 0.06;
            out.landX = vLandX;
            out.landY = vFloorY;
            out.landZ = vLandZ;
            out.needCrouch = !standClear;
            return true;
          }
        }
      }
    }

    // 3. Fallback: covered crouch shelf / low-ceiling alcove climb
    for (let li = 0; li < 2; li++) {
      const landDist = li === 0 ? radius + 0.58 : radius + 0.88;
      const landX = Math.max(-half, Math.min(half, x + nx * landDist));
      const landZ = Math.max(-half, Math.min(half, z + nz * landDist));
      const floorY = groundHeightAt(landX, landZ, ledgeY + 0.15, radius * 0.9, ledgeY + 0.15);
      if (Math.abs(floorY - ledgeY) <= 0.18 && !hasColliderOverlap(landX, floorY, landZ, radius * 0.92, 1.1)) {
        out.valid = true;
        out.isVault = false;
        out.ledgeY = ledgeY;
        out.peakY = floorY;
        out.landX = landX;
        out.landY = floorY;
        out.landZ = landZ;
        out.needCrouch = true;
        return true;
      }
    }
  }

  return false;
}

export interface WorldRayResult {
  hit: boolean;
  dist: number;
  normal: number;
}

const WORLD_RAY_OUT: WorldRayResult = { hit: false, dist: 0, normal: 0 };
const RAY_HIT_OUT = { hit: false, dist: 0, normal: 0 };

function testRayCollider(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  invX: number,
  invY: number,
  invZ: number,
  c: Collider,
  best: number
): typeof RAY_HIT_OUT {
  if (c.isCyl) {
    let ty1 = (c.minY - oy) * invY;
    let ty2 = (c.maxY - oy) * invY;
    let signY = -1;
    if (ty1 > ty2) {
      const tmp = ty1;
      ty1 = ty2;
      ty2 = tmp;
      signY = 1;
    }
    if (ty2 < 0 || ty1 >= best) {
      RAY_HIT_OUT.hit = false;
      return RAY_HIT_OUT;
    }
    const cx = (c.minX + c.maxX) * 0.5;
    const cz = (c.minZ + c.maxZ) * 0.5;
    const r = (c.maxX - c.minX) * 0.5;
    const rx = ox - cx;
    const rz = oz - cz;
    const a = dx * dx + dz * dz;
    if (a < 1e-10) {
      if (rx * rx + rz * rz <= r * r && ty1 >= 0 && ty1 < best) {
        RAY_HIT_OUT.hit = true;
        RAY_HIT_OUT.dist = ty1;
        RAY_HIT_OUT.normal = signY;
        return RAY_HIT_OUT;
      }
      RAY_HIT_OUT.hit = false;
      return RAY_HIT_OUT;
    }
    const b = 2 * (rx * dx + rz * dz);
    const cc = rx * rx + rz * rz - r * r;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) {
      RAY_HIT_OUT.hit = false;
      return RAY_HIT_OUT;
    }
    const sq = Math.sqrt(disc);
    const tc1 = (-b - sq) / (2 * a);
    const tc2 = (-b + sq) / (2 * a);
    const tEnter = tc1 > ty1 ? tc1 : ty1;
    const tExit = tc2 < ty2 ? tc2 : ty2;
    if (tEnter > tExit || tEnter < 0 || tEnter >= best) {
      RAY_HIT_OUT.hit = false;
      return RAY_HIT_OUT;
    }
    RAY_HIT_OUT.hit = true;
    RAY_HIT_OUT.dist = tEnter;
    RAY_HIT_OUT.normal = ty1 > tc1 ? signY : 1;
    return RAY_HIT_OUT;
  }

  let t1 = (c.minX - ox) * invX;
  let t2 = (c.maxX - ox) * invX;
  let signX = -1;
  if (t1 > t2) {
    const tmp = t1;
    t1 = t2;
    t2 = tmp;
    signX = 1;
  }
  let tmin = t1;
  let tmax = Math.min(best, t2);
  let nM: number = signX;
  if (tmin > tmax) {
    RAY_HIT_OUT.hit = false;
    return RAY_HIT_OUT;
  }

  let ty1 = (c.minY - oy) * invY;
  let ty2 = (c.maxY - oy) * invY;
  let signY = -1;
  if (ty1 > ty2) {
    const tmp = ty1;
    ty1 = ty2;
    ty2 = tmp;
    signY = 1;
  }
  if (ty1 > tmin) {
    tmin = ty1;
    nM = signY;
  }
  if (ty2 < tmax) tmax = ty2;
  if (tmin > tmax) {
    RAY_HIT_OUT.hit = false;
    return RAY_HIT_OUT;
  }

  let tz1 = (c.minZ - oz) * invZ;
  let tz2 = (c.maxZ - oz) * invZ;
  let signZ = -1;
  if (tz1 > tz2) {
    const tmp = tz1;
    tz1 = tz2;
    tz2 = tmp;
    signZ = 1;
  }
  if (tz1 > tmin) {
    tmin = tz1;
    nM = signZ;
  }
  if (tz2 < tmax) tmax = tz2;
  if (tmin > tmax || tmin < 0 || tmin >= best) {
    RAY_HIT_OUT.hit = false;
    return RAY_HIT_OUT;
  }
  RAY_HIT_OUT.hit = true;
  RAY_HIT_OUT.dist = tmin;
  RAY_HIT_OUT.normal = nM;
  return RAY_HIT_OUT;
}

/**
 * Closest hit of ray against world AABBs via 2D spatial-grid DDA (zero allocations).
 * Reuses a shared result object — read immediately before the next traceWorld call.
 */
export function traceWorld(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): WorldRayResult {
  const ox = origin.x;
  const oy = origin.y;
  const oz = origin.z;
  const dx = dir.x;
  const dy = dir.y;
  const dz = dir.z;

  const invX = Math.abs(dx) < 1e-8 ? (dx >= 0 ? 1e8 : -1e8) : 1 / dx;
  const invY = Math.abs(dy) < 1e-8 ? (dy >= 0 ? 1e8 : -1e8) : 1 / dy;
  const invZ = Math.abs(dz) < 1e-8 ? (dz >= 0 ? 1e8 : -1e8) : 1 / dz;

  let best = maxDist;
  let bestN = 0;
  let hit = false;

  if (COLLIDERS.length === 0) {
    WORLD_RAY_OUT.hit = false;
    WORLD_RAY_OUT.dist = maxDist;
    WORLD_RAY_OUT.normal = 0;
    return WORLD_RAY_OUT;
  }

  // Fallback for origins outside the grid bounds
  if (ox < gridMin || ox >= gridMax || oz < gridMin || oz >= gridMax) {
    for (let i = 0; i < COLLIDERS.length; i++) {
      const r = testRayCollider(ox, oy, oz, dx, dy, dz, invX, invY, invZ, COLLIDERS[i], best);
      if (r.hit) {
        best = r.dist;
        bestN = r.normal;
        hit = true;
      }
    }
    WORLD_RAY_OUT.hit = hit;
    WORLD_RAY_OUT.dist = best;
    WORLD_RAY_OUT.normal = bestN;
    return WORLD_RAY_OUT;
  }

  let gx = Math.floor((ox - gridMin) / GRID_CELL);
  let gz = Math.floor((oz - gridMin) / GRID_CELL);
  const stepX = dx > 1e-8 ? 1 : dx < -1e-8 ? -1 : 0;
  const stepZ = dz > 1e-8 ? 1 : dz < -1e-8 ? -1 : 0;

  const tDeltaX = stepX !== 0 ? Math.abs(GRID_CELL / dx) : 1e9;
  const tDeltaZ = stepZ !== 0 ? Math.abs(GRID_CELL / dz) : 1e9;

  let tMaxX =
    stepX > 0
      ? (gridMin + (gx + 1) * GRID_CELL - ox) / dx
      : stepX < 0
      ? (gridMin + gx * GRID_CELL - ox) / dx
      : 1e9;
  let tMaxZ =
    stepZ > 0
      ? (gridMin + (gz + 1) * GRID_CELL - oz) / dz
      : stepZ < 0
      ? (gridMin + gz * GRID_CELL - oz) / dz
      : 1e9;

  const stamp = nextStamp();
  let curT = 0;

  while (gx >= 0 && gx < gridDim && gz >= 0 && gz < gridDim && curT <= best) {
    const list = gridCells[gz * gridDim + gx];
    for (let i = 0; i < list.length; i++) {
      const idx = list[i];
      if (visitedStamp[idx] === stamp) continue;
      visitedStamp[idx] = stamp;
      const r = testRayCollider(ox, oy, oz, dx, dy, dz, invX, invY, invZ, COLLIDERS[idx], best);
      if (r.hit) {
        best = r.dist;
        bestN = r.normal;
        hit = true;
      }
    }

    if (tMaxX < tMaxZ) {
      curT = tMaxX;
      tMaxX += tDeltaX;
      gx += stepX;
    } else {
      curT = tMaxZ;
      tMaxZ += tDeltaZ;
      gz += stepZ;
    }
  }

  WORLD_RAY_OUT.hit = hit;
  WORLD_RAY_OUT.dist = best;
  WORLD_RAY_OUT.normal = bestN;
  return WORLD_RAY_OUT;
}

export function hasLOS(from: THREE.Vector3, to: THREE.Vector3): boolean {
  const dir = SCRATCH.v0.subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.01) return true;
  dir.multiplyScalar(1 / dist);
  const r = traceWorld(from, dir, dist - 0.2);
  return !r.hit;
}
