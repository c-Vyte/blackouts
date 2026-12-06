import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Audio2, makeShadedBox, makeShadedCylinder, pick, rand, UNLIT_VERTEX_MAT, V3 } from './core';
import { NAV, navCellCenter, navIndex } from './entities';
import { G } from './state';
import { ATTACH, attachAllowed, MAX_ATTACH, WEAPONS } from './weapons';
import { groundHeightAt, WORLD_SIZE } from './world';

export type LootKind = 'weapon' | 'attachment' | 'ammo' | 'armor';

export interface LootSlot {
  id: number;
  active: boolean;
  isDrop: boolean;
  kind: LootKind;
  itemId: string; // weapon id or attachment id or 'ammo' / 'armor'
  atts: string[];
  mag: number;
  reserve: number;
  x: number;
  baseY: number;
  z: number;
  expiresAt: number;
  phase: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
}

const MAX_STATIC_LOOT = 240;
const MAX_DROP_LOOT = 48;
const TOTAL_LOOT = MAX_STATIC_LOOT + MAX_DROP_LOOT;

const WEAPON_TIER: Record<string, number> = {
  pistol: 1,
  tacpistol: 4,
  revolver: 2,
  shotgun: 2,
  pp2000: 3,
  smg: 3,
  honeybadger: 4,
  burst: 4,
  aug: 4,
  zastava: 4,
  ar: 4,
  sks: 4,
  lmg: 5,
  tabuk: 5,
  dmr: 5,
  sniper: 5,
  vks: 5,
};

const BR_WEAPON_POOL = [
  'ar',
  'ar',
  'aug',
  'aug',
  'zastava',
  'zastava',
  'smg',
  'smg',
  'pp2000',
  'pp2000',
  'honeybadger',
  'honeybadger',
  'tacpistol',
  'tacpistol',
  'burst',
  'burst',
  'sks',
  'sks',
  'shotgun',
  'shotgun',
  'lmg',
  'tabuk',
  'dmr',
  'sniper',
  'vks',
  'revolver',
];

const BR_ATT_POOL = ['suppressor', 'extmag', 'grip', 'optic'] as const;

let lootRoot: THREE.Group | null = null;
const lootSlots: LootSlot[] = [];
let dropCursor = 0;

const lootGeoCache: Record<string, THREE.BufferGeometry> = {};
let lootRingGeo: THREE.RingGeometry | null = null;

function mergeLootParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ni = parts.map((g) => {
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

function getLootGeometry(kind: LootKind, itemId: string): THREE.BufferGeometry {
  const key = `${kind}:${itemId}`;
  if (lootGeoCache[key]) return lootGeoCache[key];

  let geo: THREE.BufferGeometry;
  if (kind === 'ammo') {
    geo = mergeLootParts([
      makeShadedBox(0, 0, 0, 0.44, 0.24, 0.28, 0x2c4734),
      makeShadedBox(0, 0.04, 0, 0.46, 0.06, 0.1, 0xf2c94c),
      makeShadedBox(0, 0.13, 0, 0.22, 0.04, 0.16, 0x62f5a6),
    ]);
  } else if (kind === 'armor') {
    geo = mergeLootParts([
      makeShadedBox(0, 0, 0, 0.36, 0.42, 0.1, 0x266fb8),
      makeShadedBox(0, 0.05, 0, 0.26, 0.24, 0.12, 0x52c4ff),
      makeShadedBox(0, 0.18, 0, 0.18, 0.08, 0.12, 0xd8f0ff),
    ]);
  } else if (kind === 'attachment') {
    if (itemId === 'suppressor') {
      geo = mergeLootParts([
        makeShadedCylinder(0, 0, 0, 0.065, 0.065, 0.44, 8, 0x2d323a, Math.PI / 2),
        makeShadedCylinder(0, 0, -0.18, 0.075, 0.075, 0.08, 8, 0x9b7cff, Math.PI / 2),
      ]);
    } else if (itemId === 'extmag') {
      geo = mergeLootParts([
        makeShadedBox(0, 0, 0, 0.12, 0.34, 0.18, 0x3b424c),
        makeShadedBox(0, -0.14, 0.02, 0.14, 0.08, 0.21, 0xffd24a),
      ]);
    } else if (itemId === 'grip') {
      geo = mergeLootParts([
        makeShadedBox(0, 0.08, 0, 0.1, 0.07, 0.24, 0x3a4048),
        makeShadedBox(0, -0.06, 0, 0.09, 0.24, 0.1, 0x45c486),
      ]);
    } else {
      // optic
      geo = mergeLootParts([
        makeShadedBox(0, -0.04, 0, 0.16, 0.07, 0.22, 0x2e343d),
        makeShadedBox(0, 0.06, 0, 0.15, 0.14, 0.16, 0x4b5360),
        makeShadedBox(0, 0.06, 0, 0.11, 0.09, 0.18, 0x57e6ff),
      ]);
    }
  } else {
    // Weapon pickup silhouette scaled cleanly by class
    const dark = 0x282d34;
    const metal = 0x4c5460;
    const accent = WEAPON_TIER[itemId] >= 4 ? 0xf2c94c : 0x57c7ff;
    if (itemId === 'pistol' || itemId === 'revolver') {
      geo = mergeLootParts([
        makeShadedBox(0, 0.04, 0.02, 0.06, 0.08, 0.34, metal),
        makeShadedBox(0, -0.05, -0.09, 0.055, 0.14, 0.08, dark),
        makeShadedBox(0, 0.085, 0.04, 0.04, 0.025, 0.18, accent),
      ]);
    } else if (itemId === 'sniper' || itemId === 'vks' || itemId === 'dmr' || itemId === 'sks' || itemId === 'tabuk') {
      geo = mergeLootParts([
        makeShadedBox(0, 0, 0, 0.08, 0.1, 0.68, metal),
        makeShadedCylinder(0, 0.015, 0.56, 0.024, 0.024, 0.52, 6, dark, Math.PI / 2),
        makeShadedBox(0, -0.02, -0.44, 0.07, 0.12, 0.26, dark),
        makeShadedCylinder(0, 0.09, 0.04, 0.04, 0.04, 0.3, 6, dark, Math.PI / 2),
        makeShadedBox(0, -0.08, 0.06, 0.055, 0.12, 0.12, accent),
      ]);
    } else if (itemId === 'lmg') {
      geo = mergeLootParts([
        makeShadedBox(0, 0.01, 0, 0.12, 0.13, 0.66, metal),
        makeShadedCylinder(0, 0.02, 0.48, 0.03, 0.03, 0.36, 6, dark, Math.PI / 2),
        makeShadedBox(0, -0.1, 0.06, 0.18, 0.16, 0.18, 0x3b6b49),
        makeShadedBox(0, 0.08, 0.02, 0.06, 0.03, 0.24, accent),
      ]);
    } else if (itemId === 'shotgun') {
      geo = mergeLootParts([
        makeShadedBox(0, 0, -0.04, 0.08, 0.1, 0.58, 0x6f4a2b),
        makeShadedCylinder(0, 0.025, 0.38, 0.028, 0.028, 0.46, 6, metal, Math.PI / 2),
        makeShadedBox(0, -0.02, 0.28, 0.075, 0.06, 0.22, accent),
      ]);
    } else {
      // ar, aug, zastava, burst, smg, pp2000, honeybadger
      const compact = itemId === 'smg' || itemId === 'pp2000' || itemId === 'honeybadger' || itemId === 'tacpistol';
      const len = compact ? 0.46 : 0.62;
      geo = mergeLootParts([
        makeShadedBox(0, 0.01, 0, 0.08, 0.11, len, metal),
        makeShadedCylinder(0, 0.02, len * 0.5 + 0.12, 0.024, 0.024, 0.28, 6, dark, Math.PI / 2),
        makeShadedBox(0, -0.1, 0.04, 0.055, 0.18, 0.1, dark),
        makeShadedBox(0, 0.075, 0.02, 0.055, 0.03, 0.2, accent),
      ]);
    }
  }

  lootGeoCache[key] = geo;
  return geo;
}

function lootRingColor(kind: LootKind, itemId: string): number {
  if (kind === 'ammo') return 0x62f5a6;
  if (kind === 'armor') return 0x38b4ff;
  if (kind === 'attachment') return 0xffd24a;
  return (WEAPON_TIER[itemId] || 1) >= 4 ? 0xffd24a : 0x57d6ff;
}

function ensureLootPool(scene: THREE.Scene): void {
  if (lootRoot) {
    if (lootRoot.parent !== scene) scene.add(lootRoot);
    return;
  }
  lootRoot = new THREE.Group();
  scene.add(lootRoot);
  if (!lootRingGeo) lootRingGeo = new THREE.RingGeometry(0.42, 0.54, 14);

  const defaultGeo = getLootGeometry('ammo', 'ammo');
  for (let i = 0; i < TOTAL_LOOT; i++) {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(defaultGeo, UNLIT_VERTEX_MAT);
    mesh.position.y = 0.28;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x62f5a6,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(lootRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.045;

    group.add(mesh, ring);
    group.visible = false;
    lootRoot.add(group);
    lootSlots.push({
      id: i,
      active: false,
      isDrop: i >= MAX_STATIC_LOOT,
      kind: 'ammo',
      itemId: 'ammo',
      atts: [],
      mag: 0,
      reserve: 0,
      x: 0,
      baseY: 0,
      z: 0,
      expiresAt: Infinity,
      phase: i * 0.7,
      group,
      mesh,
      ring,
    });
  }
}

export function clearBrLoot(): void {
  dropCursor = 0;
  G.lootPrompt = null;
  for (let i = 0; i < lootSlots.length; i++) {
    const s = lootSlots[i];
    s.active = false;
    s.group.visible = false;
    s.atts = [];
  }
}

function configureLootSlot(
  s: LootSlot,
  kind: LootKind,
  itemId: string,
  x: number,
  y: number,
  z: number,
  opts?: { atts?: string[]; mag?: number; reserve?: number; expiresAt?: number }
): void {
  s.kind = kind;
  s.itemId = itemId;
  s.atts = opts?.atts ? opts.atts.slice() : [];
  if (kind === 'weapon') {
    const w = WEAPONS[itemId] || WEAPONS.ar;
    s.mag = opts?.mag ?? w.mag;
    s.reserve = opts?.reserve ?? Math.round(w.mag * 2);
  } else {
    s.mag = 0;
    s.reserve = 0;
  }
  s.x = x;
  s.baseY = y;
  s.z = z;
  s.expiresAt = opts?.expiresAt ?? Infinity;
  s.active = true;

  s.mesh.geometry = getLootGeometry(kind, itemId);
  s.mesh.rotation.set(kind === 'weapon' ? 0.18 : 0, s.phase, 0);
  (s.ring.material as THREE.MeshBasicMaterial).color.setHex(lootRingColor(kind, itemId));
  const scale = kind === 'weapon' ? 1.15 : 0.92;
  s.ring.scale.setScalar(scale);
  s.group.position.set(x, y, z);
  s.group.visible = true;
}

export function initBrLoot(scene: THREE.Scene): void {
  ensureLootPool(scene);
  clearBrLoot();
  if (!NAV.size) return;

  // Gather walkable main-region floor spots spaced cleanly across the map
  const half = WORLD_SIZE / 2 - 5;
  const chosen: THREE.Vector3[] = [];
  const spacing = WORLD_SIZE > 350 ? 15 : 9;
  const minSpacingSq = spacing * spacing;

  for (let attempt = 0; attempt < 3600 && chosen.length < MAX_STATIC_LOOT; attempt++) {
    const rx = rand(-half, half);
    const rz = rand(-half, half);
    const ni = navIndex(rx, rz);
    if (ni < 0 || NAV.blocked[ni] || (NAV.mainRegion.length && !NAV.mainRegion[ni])) continue;
    const c = navCellCenter(ni);
    let tooClose = false;
    for (let j = 0; j < chosen.length; j++) {
      const dx = chosen[j].x - c.x;
      const dz = chosen[j].z - c.z;
      if (dx * dx + dz * dz < minSpacingSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) chosen.push(c);
  }

  for (let i = 0; i < chosen.length; i++) {
    const p = chosen[i];
    const y = groundHeightAt(p.x, p.z, 2.2, 0.25);
    const s = lootSlots[i];
    const roll = i % 10;
    if (roll <= 4) {
      // Weapon spawn (~50%)
      const wid = pick(BR_WEAPON_POOL);
      const preAtts: string[] = [];
      if (Math.random() < 0.28) {
        const a = pick(BR_ATT_POOL);
        if (attachAllowed(wid, a)) preAtts.push(a);
      }
      configureLootSlot(s, 'weapon', wid, p.x, y, p.z, { atts: preAtts });
    } else if (roll <= 6) {
      // Attachment spawn (~20%)
      configureLootSlot(s, 'attachment', pick(BR_ATT_POOL), p.x, y, p.z);
    } else if (roll <= 8) {
      // Ammo spawn (~20%)
      configureLootSlot(s, 'ammo', 'ammo', p.x, y, p.z);
    } else {
      // Armor plate spawn (~10%)
      configureLootSlot(s, 'armor', 'armor', p.x, y, p.z);
    }
  }
}

export function spawnBrDeathLoot(
  x: number,
  y: number,
  z: number,
  weaponId: string,
  atts?: string[]
): void {
  if (!lootSlots.length) return;
  const gy = groundHeightAt(x, z, y + 0.6, 0.25);

  const allocDrop = () => {
    const idx = MAX_STATIC_LOOT + (dropCursor++ % MAX_DROP_LOOT);
    return lootSlots[idx];
  };

  // Dropped weapon
  const wSlot = allocDrop();
  const wd = WEAPONS[weaponId] || WEAPONS.ar;
  configureLootSlot(wSlot, 'weapon', wd.id, x - 0.55, gy, z, {
    atts: atts || [],
    mag: wd.mag,
    reserve: wd.mag * 2,
    expiresAt: G.time + 90,
  });

  // Dropped ammo box
  const aSlot = allocDrop();
  configureLootSlot(aSlot, 'ammo', 'ammo', x + 0.55, gy, z + 0.25, {
    expiresAt: G.time + 75,
  });

  // Chance for bonus attachment or armor plate drop
  if (Math.random() < 0.55) {
    const bonusSlot = allocDrop();
    if (Math.random() < 0.55) {
      configureLootSlot(bonusSlot, 'armor', 'armor', x, gy, z - 0.55, { expiresAt: G.time + 75 });
    } else {
      configureLootSlot(bonusSlot, 'attachment', pick(BR_ATT_POOL), x, gy, z - 0.55, { expiresAt: G.time + 75 });
    }
  }
}

function findBestInteractSlot(pos: THREE.Vector3): LootSlot | null {
  let best: LootSlot | null = null;
  let bestD2 = 2.65 * 2.65;
  for (let i = 0; i < lootSlots.length; i++) {
    const s = lootSlots[i];
    if (!s.active || (s.kind !== 'weapon' && s.kind !== 'attachment')) continue;
    if (Math.abs(pos.y - s.baseY) > 2.2) continue;
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = s;
    }
  }
  return best;
}

export function tryInteractBrLoot(
  pos: THREE.Vector3,
  onEquipWeapon: (
    weaponId: string,
    atts: string[],
    mag: number,
    reserve: number
  ) => { swapped: boolean; oldId?: string; oldAtts?: string[]; oldMag?: number; oldReserve?: number },
  onEquipAttachment: (attId: string) => boolean
): boolean {
  const s = findBestInteractSlot(pos);
  if (!s) return false;

  if (s.kind === 'weapon') {
    const res = onEquipWeapon(s.itemId, s.atts, s.mag, s.reserve);
    if (res.swapped && res.oldId) {
      // Leave player's swapped-out gun cleanly on the ground at this spot
      configureLootSlot(s, 'weapon', res.oldId, s.x, s.baseY, s.z, {
        atts: res.oldAtts || [],
        mag: res.oldMag,
        reserve: res.oldReserve,
        expiresAt: s.expiresAt,
      });
    } else {
      s.active = false;
      s.group.visible = false;
    }
    Audio2.swap();
    return true;
  }

  if (s.kind === 'attachment') {
    if (onEquipAttachment(s.itemId)) {
      s.active = false;
      s.group.visible = false;
      Audio2.pickup();
      return true;
    }
    G.hud.onCenterMessage('CANNOT ATTACH', `${ATTACH[s.itemId]?.name || s.itemId} incompatible or slots full`, 1.0);
    return false;
  }

  return false;
}

export function findBotWeaponUpgrade(
  pos: THREE.Vector3,
  curWeaponId: string
): { slot: LootSlot; weaponId: string } | null {
  const curTier = WEAPON_TIER[curWeaponId] || 1;
  let best: LootSlot | null = null;
  let bestTier = curTier;
  for (let i = 0; i < lootSlots.length; i++) {
    const s = lootSlots[i];
    if (!s.active || s.kind !== 'weapon') continue;
    const tier = WEAPON_TIER[s.itemId] || 1;
    if (tier <= bestTier) continue;
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    if (dx * dx + dz * dz < 16 * 16) {
      bestTier = tier;
      best = s;
    }
  }
  return best ? { slot: best, weaponId: best.itemId } : null;
}

export function botCollectLoot(s: LootSlot, oldWeaponId: string): string {
  const newId = s.itemId;
  configureLootSlot(s, 'weapon', oldWeaponId, s.x, s.baseY, s.z, { expiresAt: s.expiresAt });
  return newId;
}

export function updateBrLoot(
  dt: number,
  playerPos: THREE.Vector3,
  playerAlive: boolean,
  onCollectAmmo: (ratio: number, minMags: number) => number,
  onCollectArmor: (amount: number, heal: number) => number,
  activeWeaponId?: string,
  activeAtts?: string[]
): void {
  const cullDistSq = 78 * 78;
  for (let i = 0; i < lootSlots.length; i++) {
    const s = lootSlots[i];
    if (!s.active) continue;
    if (G.time >= s.expiresAt) {
      s.active = false;
      s.group.visible = false;
      continue;
    }

    const dx = playerPos.x - s.x;
    const dz = playerPos.z - s.z;
    const d2 = dx * dx + dz * dz;
    const visible = d2 < cullDistSq;
    s.group.visible = visible;
    if (visible) {
      s.phase += dt * 2.1;
      s.mesh.rotation.y += dt * 1.6;
      s.mesh.position.y = 0.28 + Math.sin(s.phase) * 0.05;
    }

    if (!playerAlive || d2 > 1.85 * 1.85 || Math.abs(playerPos.y - s.baseY) > 1.8) continue;

    if (s.kind === 'ammo') {
      const gained = onCollectAmmo(0.6, 2);
      if (gained > 0) {
        s.active = false;
        s.group.visible = false;
      }
    } else if (s.kind === 'armor') {
      const gained = onCollectArmor(50, 15);
      if (gained > 0) {
        s.active = false;
        s.group.visible = false;
      }
    }
  }

  // Update ground loot prompt for Weapons & Attachments
  if (!playerAlive) {
    G.lootPrompt = null;
    return;
  }
  const near = findBestInteractSlot(playerPos);
  if (!near) {
    G.lootPrompt = null;
    return;
  }

  if (near.kind === 'weapon') {
    const w = WEAPONS[near.itemId] || WEAPONS.ar;
    const modTxt = near.atts.length
      ? ' · ' + near.atts.map((a) => ATTACH[a]?.name || a).join(', ')
      : '';
    G.lootPrompt = {
      kind: 'weapon',
      title: `${w.name}`,
      sub: `${w.cls}${modTxt}`,
      accent: (WEAPON_TIER[w.id] || 1) >= 4 ? '#ffd24a' : '#57d6ff',
    };
  } else if (near.kind === 'attachment') {
    const a = ATTACH[near.itemId];
    const wid = activeWeaponId || 'ar';
    const curAtts = activeAtts || [];
    const can = attachAllowed(wid, near.itemId) && !curAtts.includes(near.itemId) && curAtts.length < MAX_ATTACH;
    G.lootPrompt = {
      kind: 'attachment',
      title: a ? a.name : near.itemId,
      sub: can ? a?.desc || 'Weapon attachment' : `${a?.desc || ''} (Checks both weapons)`,
      accent: '#ffd24a',
    };
  }
}

export function getLootSlotsReadonly(): readonly LootSlot[] {
  return lootSlots;
}
