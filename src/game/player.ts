import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  type CharacterMotionInput,
  createCharacterVisual,
  disposeCharacterVisual,
  getWorldWeaponGeo,
  isCharacterLibraryReady,
  resetCharacterAnim,
  triggerCharacterHitAnim,
  triggerCharacterShotAnim,
  driveCharacterAnim,
} from './characterLibrary';
import { Audio2, CFG, clamp, lerp, makeShadedBox, rand, SCRATCH, SETTINGS, TEAM, UNLIT_VERTEX_MAT, V3 } from './core';
import {
  createAxeViewModel,
  disposeAxeViewModel,
  isAxeAssetReady,
  triggerGunshipStrike,
} from './customAssets';
import { damageEntity, moveEntity, pickSpawnPoint, traceShot } from './entities';
import { INPUT, PAD, vibrateGamepad } from './input';
import { tryInteractBrLoot } from './loot';
import {
  addTeamScore,
  type BotCharacterAnimState,
  type CombatEntity,
  emitGunshotNoise,
  G,
  isEnemy,
  shareTeamIntel,
  type WeaponSlot,
} from './state';
import { ATTACH, attachAllowed, buildDef, buildGun, FX, MAX_ATTACH, weaponHasMuzzleBurst } from './weapons';
import { type ClimbLedgeResult, depenetrateEntityXZ, findClimbLedge, hasHeadroomAt, hasLOS, traceWorld } from './world';

export interface PlayerState extends CombatEntity {
  isPlayer: true;
  pitch: number;
  slots: WeaponSlot[];
  slotIdx: number;
  fireCd: number;
  ads: number;
  adsTarget: number;
  reloading: boolean;
  reloadT: number;
  reloadDur: number;
  bloom: number;
  recoilPitch: number;
  recoilYaw: number;
  gunKick: number;
  gunKickPitch: number;
  gunKickRoll: number;
  sprinting: boolean;
  sliding: boolean;
  slideTime: number;
  slideDuration: number;
  slideCooldown: number;
  slideDir: THREE.Vector3;
  lastDamageAt: number;
  lastShotAt: number;
  streak: number;
  bestStreak: number;
  headshots: number;
  shots: number;
  hits: number;
  damageDealt: number;
  grenades: number;
  nadeCd: number;
  meleeCd: number;
  meleeT: number;
  meleeDur: number;
  respawnAt: number;
  spawnProtect: number;
  deploying: boolean;
  deploySpeed: number;
  killerName: string;
  scope: number;
  burstLeft: number;
  gun: THREE.Group | null;
  axeViewModel: THREE.Group | null;
  camera: THREE.PerspectiveCamera | null;
  lastStepAt: number;
  lastAttacker: CombatEntity | null;
  lastReloadPct: number;
  bobPhase: number;
  sprintPose: number;
  climbing: boolean;
  climbTime: number;
  climbDur: number;
  climbCooldown: number;
  climbIsVault: boolean;
  climbNeedCrouch: boolean;
  climbStart: THREE.Vector3;
  climbPeakY: number;
  climbEnd: THREE.Vector3;
  climbPitchOff: number;
  climbRollOff: number;
  climbFovOff: number;
  climbPose: number;
  climbArms: THREE.Group | null;
  climbArmL: THREE.Group | null;
  climbArmR: THREE.Group | null;
  armor: number;
  lookVelX: number;
  lookVelY: number;
  lookSwayX: number;
  lookSwayY: number;
  lookRoll: number;
  strafeRoll: number;
  lookWhip: number;
  breathePhase: number;
  inspecting: boolean;
  inspectT: number;
  inspectDur: number;
  inspectBlend: number;
  thirdPerson: boolean;
  bodyMesh: THREE.Group | null;
  charAnim: BotCharacterAnimState | null;
  bodyWeaponMesh: THREE.Mesh | null;
  bodyAxeMesh: THREE.Group | null;
  deathT: number;
}

export const player: PlayerState = {
  isPlayer: true,
  name: 'YOU',
  team: TEAM.BLUE,
  pos: new V3(0, 0, 20),
  vel: new V3(),
  yaw: Math.PI,
  pitch: 0,
  hp: CFG.hpMax,
  armor: 0,
  alive: true,
  crouching: false,
  grounded: false,
  slots: [],
  slotIdx: 0,
  fireCd: 0,
  ads: 0,
  adsTarget: 0,
  reloading: false,
  reloadT: 0,
  reloadDur: 0,
  bloom: 0,
  recoilPitch: 0,
  recoilYaw: 0,
  gunKick: 0,
  gunKickPitch: 0,
  gunKickRoll: 0,
  sprinting: false,
  sliding: false,
  slideTime: 0,
  slideDuration: CFG.slideDuration,
  slideCooldown: 0,
  slideDir: new V3(),
  lastDamageAt: -99,
  lastShotAt: -99,
  streak: 0,
  bestStreak: 0,
  kills: 0,
  deaths: 0,
  headshots: 0,
  shots: 0,
  hits: 0,
  damageDealt: 0,
  grenades: 2,
  nadeCd: 0,
  meleeCd: 0,
  meleeT: 0,
  meleeDur: 0.42,
  respawnAt: 0,
  spawnProtect: 0,
  deploying: false,
  deploySpeed: CFG.deploySpeed,
  killerName: '',
  scope: 0,
  burstLeft: 0,
  gun: null,
  axeViewModel: null,
  camera: null,
  lastStepAt: 0,
  lastAttacker: null,
  lastReloadPct: 0,
  bobPhase: 0,
  sprintPose: 0,
  climbing: false,
  climbTime: 0,
  climbDur: 0.48,
  climbCooldown: 0,
  climbIsVault: false,
  climbNeedCrouch: false,
  climbStart: new V3(),
  climbPeakY: 0,
  climbEnd: new V3(),
  climbPitchOff: 0,
  climbRollOff: 0,
  climbFovOff: 0,
  climbPose: 0,
  climbArms: null,
  climbArmL: null,
  climbArmR: null,
  level: 0,
  lookVelX: 0,
  lookVelY: 0,
  lookSwayX: 0,
  lookSwayY: 0,
  lookRoll: 0,
  strafeRoll: 0,
  lookWhip: 0,
  breathePhase: 0,
  inspecting: false,
  inspectT: 0,
  inspectDur: 3.4,
  inspectBlend: 0,
  thirdPerson: false,
  bodyMesh: null,
  charAnim: null,
  bodyWeaponMesh: null,
  bodyAxeMesh: null,
  deathT: 0,
};

let onRegisterKillCallback: (attacker: CombatEntity, victim: CombatEntity, weaponName: string) => void = () => {};

export function setPlayerKillHook(fn: (attacker: CombatEntity, victim: CombatEntity, weaponName: string) => void): void {
  onRegisterKillCallback = fn;
}

export function makeSlot(id: string, atts?: string[]): WeaponSlot {
  const def = buildDef(id, atts);
  return { def, id, mag: def.mag, reserve: def.reserve, reloading: false, reloadT: 0 };
}

export function curSlot(): WeaponSlot {
  return player.slots[player.slotIdx];
}

export function setupLoadout(primary: string, secondary: string, patt?: string[]): void {
  player.slots = [makeSlot(primary, patt), makeSlot(secondary)];
  player.burstLeft = 0;
  player.slotIdx = 0;
  attachViewModel();
}

let climbArmGeoL: THREE.BufferGeometry | null = null;
let climbArmGeoR: THREE.BufferGeometry | null = null;

function buildClimbArmGeo(side: -1 | 1): THREE.BufferGeometry {
  const parts = [
    // Tactical cobalt-steel sleeve forearm (matches UAL1_Standard blue armor)
    makeShadedBox(0, 0, -0.18, 0.088, 0.082, 0.36, 0x2e7fe0),
    // Wrist strap / dark tactical cuff (matches UAL1_Standard joints)
    makeShadedBox(0, 0.004, -0.35, 0.094, 0.088, 0.045, 0x1b2027),
    // Gloved palm
    makeShadedBox(0, -0.005, -0.43, 0.088, 0.056, 0.115, 0x252b34),
    // Curled gripping fingers over ledge
    makeShadedBox(0, -0.026, -0.5, 0.082, 0.046, 0.062, 0x1a1e25),
    // Thumb tuck
    makeShadedBox(side * -0.045, -0.01, -0.44, 0.028, 0.036, 0.068, 0x2c333d),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return merged;
}

function ensureClimbArms(): void {
  if (!player.camera) return;
  if (!player.climbArms) {
    if (!climbArmGeoL) climbArmGeoL = buildClimbArmGeo(-1);
    if (!climbArmGeoR) climbArmGeoR = buildClimbArmGeo(1);
    const root = new THREE.Group();
    const armL = new THREE.Group();
    const armR = new THREE.Group();
    armL.add(new THREE.Mesh(climbArmGeoL, UNLIT_VERTEX_MAT));
    armR.add(new THREE.Mesh(climbArmGeoR, UNLIT_VERTEX_MAT));
    armL.position.set(-0.24, -0.32, -0.18);
    armR.position.set(0.24, -0.32, -0.18);
    root.add(armL, armR);
    root.visible = false;
    player.climbArms = root;
    player.climbArmL = armL;
    player.climbArmR = armR;
  }
  if (player.climbArms.parent !== player.camera) {
    player.camera.add(player.climbArms);
  }
}

const PLAYER_ANIM_INPUT: CharacterMotionInput = {
  alive: true,
  velX: 0,
  velZ: 0,
  grounded: true,
  climbing: false,
  sprinting: false,
  crouching: false,
  sliding: false,
  reloading: false,
  reloadDur: 1.4,
  aiming: false,
  visible: true,
  hideUpperForFirstPerson: true,
};

function ensureAxeModels(): void {
  const realReady = isAxeAssetReady();

  if (player.camera) {
    if (player.axeViewModel && !player.axeViewModel.userData.isRealAxe && realReady) {
      disposeAxeViewModel(player.axeViewModel);
      player.axeViewModel = null;
    }
    if (!player.axeViewModel) {
      player.axeViewModel = createAxeViewModel(true);
      player.axeViewModel.visible = false;
    }
    if (player.axeViewModel.parent !== player.camera) {
      player.camera.add(player.axeViewModel);
    }
  }

  const socket = player.charAnim?.rifleSocket;
  if (socket) {
    if (player.bodyAxeMesh && !player.bodyAxeMesh.userData.isRealAxe && realReady) {
      disposeAxeViewModel(player.bodyAxeMesh);
      player.bodyAxeMesh = null;
    }
    if (!player.bodyAxeMesh) {
      const bodyAxe = createAxeViewModel(false);
      bodyAxe.position.set(0, -0.02, 0.04);
      bodyAxe.rotation.set(0.28, Math.PI, 0);
      bodyAxe.visible = false;
      socket.add(bodyAxe);
      player.bodyAxeMesh = bodyAxe;
    }
  }
}

function ensurePlayerBody(): void {
  if (!G.scene) return;
  if (!player.bodyMesh) {
    player.bodyMesh = new THREE.Group();
  }
  if (player.bodyMesh.parent !== G.scene) {
    G.scene.add(player.bodyMesh);
  }
  if (!player.charAnim && isCharacterLibraryReady()) {
    const slot = curSlot();
    const wepId = slot ? slot.id : 'ar';
    const rifleGroup = new THREE.Group();
    const wepMesh = new THREE.Mesh(getWorldWeaponGeo(wepId), UNLIT_VERTEX_MAT);
    rifleGroup.add(wepMesh);
    const charAnim = createCharacterVisual(false, rifleGroup, !player.thirdPerson && player.alive);
    if (charAnim) {
      player.bodyMesh.add(charAnim.modelRoot);
      player.charAnim = charAnim;
      player.bodyWeaponMesh = wepMesh;
    }
  }
  ensureAxeModels();
}

export function cleanupPlayerBody(): void {
  if (player.bodyAxeMesh) {
    disposeAxeViewModel(player.bodyAxeMesh);
    player.bodyAxeMesh = null;
  }
  if (player.axeViewModel) {
    disposeAxeViewModel(player.axeViewModel);
    player.axeViewModel = null;
  }
  if (player.charAnim) {
    disposeCharacterVisual(player.charAnim);
    player.charAnim = null;
  }
  player.bodyWeaponMesh = null;
  if (player.bodyMesh && player.bodyMesh.parent) {
    player.bodyMesh.parent.remove(player.bodyMesh);
  }
}

export function toggleThirdPerson(): void {
  if (!G.running || !player.alive) return;
  player.thirdPerson = !player.thirdPerson;
  G.hud.onCenterMessage(player.thirdPerson ? 'THIRD PERSON' : 'FIRST PERSON', 'Press V to switch view', 0.9);
}

export function attachViewModel(): void {
  if (!player.camera) return;
  if (player.gun) {
    player.camera.remove(player.gun);
    const geo = player.gun.userData.mergedGeo as THREE.BufferGeometry | undefined;
    if (geo && !player.gun.userData.isCachedGeo) geo.dispose();
  }
  const slot = curSlot();
  const gun = buildGun(slot.id, slot.def.atts);
  gun.position.set(0.26, -0.24, -0.44);
  gun.scale.setScalar(0.95);
  gun.rotation.set(0, -0.04, 0);
  gun.visible = !player.deploying && !player.thirdPerson && player.meleeT <= 0;
  player.camera.add(gun);
  player.gun = gun;
  player.scope = 0;
  ensureClimbArms();
  ensurePlayerBody();
  ensureAxeModels();
  if (player.bodyWeaponMesh) {
    player.bodyWeaponMesh.geometry = getWorldWeaponGeo(slot.id);
  }
}

function playerMuzzleWorld(out: THREE.Vector3): THREE.Vector3 {
  if (player.thirdPerson) {
    const fwdX = -Math.sin(player.yaw);
    const fwdZ = -Math.cos(player.yaw);
    const rightX = Math.cos(player.yaw);
    const rightZ = -Math.sin(player.yaw);
    const h = player.crouching ? 0.98 : 1.36;
    return out.set(
      player.pos.x + fwdX * 0.56 + rightX * 0.14,
      player.pos.y + h,
      player.pos.z + fwdZ * 0.56 + rightZ * 0.14
    );
  }
  if (!player.gun || !player.camera) {
    return out.copy(player.camera ? player.camera.position : player.pos);
  }
  player.camera.updateMatrixWorld(true);
  out.set(0, 0, (player.gun.userData.muzzleZ as number) || -0.9);
  return player.gun.localToWorld(out);
}

export function cancelInspect(): void {
  player.inspecting = false;
}

export function startInspect(): void {
  if (!player.alive || player.deploying || player.climbing || player.sliding || player.reloading || !player.slots.length) {
    return;
  }
  const s = curSlot();
  if (!s || s.reloading) return;
  if (player.slotIdx !== 0 && player.slots[0]) {
    switchWeapon(0);
  }
  player.adsTarget = 0;
  player.ads = 0;
  player.scope = 0;
  player.inspecting = true;
  player.inspectT = 0;
  player.inspectDur = 3.4;
  Audio2.reloadStart();
}

export function startReload(): void {
  const s = curSlot();
  if (!s || player.deploying || player.climbing || s.reloading || s.mag === s.def.mag || s.reserve <= 0 || !player.alive) return;
  player.inspecting = false;
  s.reloading = true;
  s.reloadT = 0;
  s.reloadMagOutPlayed = false;
  s.reloadMagInPlayed = false;
  player.burstLeft = 0;
  player.reloading = true;
  player.reloadDur = s.def.reload;
  player.lastReloadPct = 0;
  Audio2.reloadStart();
}

export function finishReload(): void {
  const s = curSlot();
  if (!s) return;
  const need = s.def.mag - s.mag;
  const take = Math.min(need, s.reserve);
  s.mag += take;
  s.reserve -= take;
  s.reloading = false;
  player.reloading = false;
  player.lastReloadPct = 0;
  Audio2.reloadEnd();
}

export function collectAmmoPickup(amountRatio: number, minMags: number): number {
  if (!player.alive || !player.slots.length) return 0;
  let added = 0;
  for (let i = 0; i < player.slots.length; i++) {
    const s = player.slots[i];
    const maxRes = Math.max(s.def.reserve, s.def.mag * 6);
    const need = maxRes - s.reserve;
    if (need <= 0) continue;
    const grant = Math.min(need, Math.max(s.def.mag * minMags, Math.round(maxRes * amountRatio)));
    if (grant > 0) {
      s.reserve += grant;
      added += grant;
    }
  }
  if (added > 0) {
    Audio2.pickup();
    G.hud.onCenterMessage('+AMMO', `+${added} ROUNDS`, 0.85);
  }
  return added;
}

export function collectArmorPickup(amount: number, heal: number): number {
  if (!player.alive) return 0;
  const armorRoom = Math.max(0, CFG.armorMax - player.armor);
  const hpRoom = Math.max(0, CFG.hpMax - player.hp);
  const gainArmor = Math.min(armorRoom, amount);
  const gainHp = Math.min(hpRoom, heal);
  if (gainArmor <= 0 && gainHp <= 0) return 0;
  player.armor += gainArmor;
  player.hp += gainHp;
  Audio2.pickup();
  const parts: string[] = [];
  if (gainArmor > 0) parts.push(`+${Math.round(gainArmor)} ARMOR`);
  if (gainHp > 0) parts.push(`+${Math.round(gainHp)} HP`);
  G.hud.onCenterMessage('ARMOR PLATE', parts.join(' · '), 0.9);
  return gainArmor + gainHp;
}

export function equipBrWeaponPickup(
  weaponId: string,
  atts: string[],
  mag: number,
  reserve: number
): { swapped: boolean; oldId?: string; oldAtts?: string[]; oldMag?: number; oldReserve?: number } {
  const nextSlot = makeSlot(weaponId, atts);
  nextSlot.mag = clamp(mag, 0, nextSlot.def.mag);
  nextSlot.reserve = Math.max(0, reserve);

  if (player.slots.length < 2) {
    player.slots.push(nextSlot);
    switchWeapon(player.slots.length - 1);
    G.hud.onCenterMessage(nextSlot.def.name, 'Equipped to slot 2', 1.05);
    return { swapped: false };
  }

  const old = player.slots[player.slotIdx];
  const oldInfo = {
    swapped: true,
    oldId: old.id,
    oldAtts: (old.def.atts || []).slice(),
    oldMag: old.mag,
    oldReserve: old.reserve,
  };

  player.slots[player.slotIdx] = nextSlot;
  player.burstLeft = 0;
  player.reloading = false;
  player.lastReloadPct = 0;
  player.adsTarget = 0;
  player.ads = 0;
  player.scope = 0;
  player.inspecting = false;
  player.inspectT = 0;
  player.inspectBlend = 0;
  player.fireCd = 0.04;
  player.bloom = 0;
  attachViewModel();
  G.hud.onCenterMessage(nextSlot.def.name, 'Swapped weapon', 1.0);
  return oldInfo;
}

export function equipBrAttachmentPickup(attId: string): boolean {
  if (!player.slots.length) return false;
  const order = player.slots.length > 1 ? [player.slotIdx, player.slotIdx === 0 ? 1 : 0] : [0];
  for (const idx of order) {
    const s = player.slots[idx];
    const curAtts = s.def.atts || [];
    if (!attachAllowed(s.id, attId) || curAtts.includes(attId) || curAtts.length >= MAX_ATTACH) continue;
    const oldMag = s.def.mag;
    const oldRes = s.def.reserve;
    const nextAtts = [...curAtts, attId];
    s.def = buildDef(s.id, nextAtts);
    if (s.def.mag > oldMag) {
      s.mag = Math.min(s.def.mag, Math.max(s.mag, Math.round((s.mag / Math.max(1, oldMag)) * s.def.mag)));
      s.reserve += Math.max(0, s.def.reserve - oldRes);
    }
    if (idx === player.slotIdx) attachViewModel();
    G.hud.onCenterMessage('+ATTACHED', `${ATTACH[attId]?.name || attId} → ${s.def.name}`, 1.1);
    return true;
  }
  return false;
}

export function switchWeapon(idx: number): void {
  if (idx === player.slotIdx || idx < 0 || idx >= player.slots.length) return;
  if (!player.alive) return;
  player.slotIdx = idx;
  player.burstLeft = 0;
  curSlot().reloading = false;
  player.reloading = false;
  player.lastReloadPct = 0;
  player.adsTarget = 0;
  player.ads = 0; // instant swap clarity
  player.inspecting = false;
  player.inspectT = 0;
  player.inspectBlend = 0;
  player.fireCd = Math.min(player.fireCd, 0.04); // near-instant weapon ready after swap
  player.bloom = 0;
  player.gunKick = 0;
  player.gunKickPitch = 0;
  player.gunKickRoll = 0;
  Audio2.swap();
  attachViewModel();
}

export function currentSpread(): number {
  const s = curSlot();
  if (!s) return 0.015;
  const d = s.def;
  const base = lerp(d.hipSpread, d.adsSpread, player.ads);
  const movePenalty = Math.hypot(player.vel.x, player.vel.z) * (1.2 - player.ads) * 0.0045;
  const airPenalty = player.grounded ? 0 : 0.02;
  const crouchBonus = player.crouching ? 0.75 : 1;
  return base * crouchBonus + player.bloom + movePenalty + airPenalty;
}

export function shoot(burstFollow?: boolean): void {
  const s = curSlot();
  if (!s || !player.camera) return;
  const d = s.def;
  if (!player.alive || player.deploying || player.climbing || player.reloading || player.fireCd > 0) return;
  if (s.mag <= 0) {
    Audio2.empty();
    player.fireCd = 0.16;
    startReload();
    return;
  }
  s.mag--;
  player.shots++;
  player.fireCd = 60 / d.rpm;
  player.lastShotAt = G.time;
  triggerCharacterShotAnim(player.charAnim, player.reloading, G.time);

  if (d.burst) {
    player.burstLeft = burstFollow ? player.burstLeft - 1 : d.burst - 1;
    if (player.burstLeft <= 0) {
      player.burstLeft = 0;
      player.fireCd = 60 / d.rpm + 0.15;
    }
  }

  emitGunshotNoise(player, player.pos.x, player.pos.z, d.suppressed ? 9 : 26);

  Audio2.shoot(d.suppressed ? 'supp' : d.sfx);
  vibrateGamepad(80, 0.5, 0.4);

  const muzzle = playerMuzzleWorld(SCRATCH.v5);

  const adsFactor = lerp(1, 0.62, player.ads);
  const crouchMul = player.crouching ? 0.82 : 1;
  const rv = d.recoilV * 1.55 * adsFactor * crouchMul;
  player.recoilPitch = Math.min(0.36, player.recoilPitch + rv);
  player.recoilYaw += rand(-1, 1) * d.recoilH * 1.45 * adsFactor * crouchMul;

  const vmScale = lerp(1.0, 0.68, player.ads) * crouchMul;
  const kickPower = clamp(d.recoilV * 2.8, 0.032, 0.145);
  player.gunKick = Math.min(0.115, player.gunKick + kickPower * 0.58 * vmScale);
  player.gunKickPitch = Math.min(0.28, player.gunKickPitch + kickPower * 1.4 * vmScale);
  player.gunKickRoll = clamp(player.gunKickRoll + rand(-1, 1) * kickPower * 0.45 * vmScale, -0.09, 0.09);

  const pellets = d.pellets || 1;
  const spread = currentSpread();
  const camDir = SCRATCH.v6;
  player.camera.getWorldDirection(camDir);
  const inThirdPersonCam = player.thirdPerson && !(d.scope && player.scope > 0.05);
  const camAdvance = inThirdPersonCam
    ? Math.max(0.2, Math.hypot(player.camera.position.x - player.pos.x, player.camera.position.z - player.pos.z) - 0.15)
    : 0;
  const origin = SCRATCH.v7.copy(player.camera.position).addScaledVector(camDir, camAdvance);
  const right = SCRATCH.v8.crossVectors(camDir, SCRATCH.v9.set(0, 1, 0)).normalize();
  const up = SCRATCH.v9.crossVectors(right, camDir).normalize();
  const dir = SCRATCH.v4;

  if (weaponHasMuzzleBurst(d.id) && (player.gun?.visible || player.thirdPerson)) {
    const burstScale =
      (d.pellets
        ? 1.3
        : d.id === 'lmg' || d.id === 'dmr' || d.id === 'sks' || d.id === 'tabuk'
          ? 1.15
          : d.id === 'smg' || d.id === 'pp2000' || d.id === 'honeybadger' || d.id === 'tacpistol'
            ? 0.85
            : 1.0) * (d.suppressed ? 0.55 : 1.0);
    FX.muzzleBurst(muzzle, camDir, burstScale);
  }

  for (let p = 0; p < pellets; p++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    dir
      .copy(camDir)
      .addScaledVector(right, Math.cos(a) * r)
      .addScaledVector(up, Math.sin(a) * r)
      .normalize();

    const hit = traceShot(origin, dir, d.range, player);
    const tracerStart = hit.dist < 1.35 ? SCRATCH.v3.copy(origin).lerp(muzzle, Math.max(0.15, hit.dist / 1.35)) : muzzle;
    FX.tracer(tracerStart, hit.point, d.tracer);

    if (hit.type === 'entity' && hit.entity) {
      const dist = hit.dist;
      let dmg = d.dmg;
      if (dist > d.falloff[0]) {
        const t = clamp((dist - d.falloff[0]) / (d.falloff[1] - d.falloff[0]), 0, 1);
        dmg *= lerp(1, 0.55, t);
      }
      if (hit.head) dmg *= d.headMul;
      damageEntity(hit.entity, dmg, hit.head, player, d.name);
      if (hit.entity.alive) shareTeamIntel(player.team, hit.entity.pos);
      player.hits++;
      player.damageDealt += dmg;
    } else if (hit.type === 'world') {
      if (Math.random() < 0.45) Audio2.impact();
    }
  }

  player.bloom = Math.min(d.maxBloom, player.bloom + d.bloom);
}

const fragGeo = new THREE.SphereGeometry(0.11, 6, 5);
const fragMat = new THREE.MeshBasicMaterial({ color: 0x455240 });

export function spawnProjectile(pos: THREE.Vector3, vel: THREE.Vector3, type: 'frag', owner: CombatEntity): void {
  if (!FX.group) return;
  const mesh = new THREE.Mesh(fragGeo, fragMat);
  mesh.position.copy(pos);
  FX.group.add(mesh);
  G.projectiles.push({ pos: pos.clone(), vel: vel.clone(), mesh, type, owner, life: 0 });
}

export function throwGrenade(): void {
  if (!player.camera || player.deploying || player.climbing || player.grenades <= 0 || player.nadeCd > G.time || !player.alive) return;
  player.inspecting = false;
  player.grenades--;
  player.nadeCd = G.time + 0.8;
  const dir = SCRATCH.v6;
  player.camera.getWorldDirection(dir);
  const p = new V3().copy(player.camera.position).addScaledVector(dir, 0.5);
  const vel = new V3().copy(dir).multiplyScalar(19).add(SCRATCH.v7.set(0, 3.2, 0));
  spawnProjectile(p, vel, 'frag', player);
  Audio2.swap();
}

export function melee(): void {
  if (!player.camera || player.deploying || player.climbing || player.meleeCd > G.time || !player.alive) return;
  player.inspecting = false;
  player.inspectT = 0;
  player.inspectBlend = 0;
  player.adsTarget = 0;
  player.ads = 0;
  player.scope = 0;
  player.burstLeft = 0;
  player.meleeCd = G.time + 0.58;
  player.meleeDur = 0.42;
  player.meleeT = 0.001;
  ensureAxeModels();
  triggerCharacterShotAnim(player.charAnim, false, G.time);
  Audio2.swap();

  const dir = SCRATCH.v6;
  player.camera.getWorldDirection(dir);
  const origin = SCRATCH.v7.copy(player.camera.position);
  const hit = traceShot(origin, dir, 2.8, player);
  let hitEntity: CombatEntity | null = null;
  let landed = false;
  if (hit.type === 'entity' && hit.entity) {
    hitEntity = hit.entity;
    damageEntity(hit.entity, 150, true, player, 'TACTICAL AXE');
    G.hud.onShowHitmarker(true, true);
    landed = true;
  }
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  for (let i = 0; i < G.targets.length; i++) {
    const e = G.targets[i];
    if (e === player || e === hitEntity || !e.alive || !isEnemy(player, e)) continue;
    const tx = e.pos.x - player.pos.x;
    const tz = e.pos.z - player.pos.z;
    const len = Math.hypot(tx, tz);
    if (len < 2.4 && len > 1e-4 && (tx / len) * fwdX + (tz / len) * fwdZ > 0.6) {
      if (Math.abs(e.pos.y - player.pos.y) < 1.4) {
        damageEntity(e, 150, true, player, 'TACTICAL AXE');
        if (!landed) {
          G.hud.onShowHitmarker(true, true);
          landed = true;
        }
      }
    }
  }
  if (!landed) {
    Audio2.impact();
  }
}

export function updateProjectiles(dt: number): void {
  const next = SCRATCH.v6;
  const dir = SCRATCH.v7;
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const pr = G.projectiles[i];
    pr.life += dt;
    pr.vel.y += CFG.gravity * 0.9 * dt;
    next.copy(pr.pos).addScaledVector(pr.vel, dt);
    dir.copy(next).sub(pr.pos);
    const dist = dir.length();
    let bounced = false;
    if (dist > 1e-5) {
      dir.multiplyScalar(1 / dist);
      const w = traceWorld(pr.pos, dir, dist + 0.12);
      if (w.hit) {
        pr.pos.addScaledVector(dir, Math.max(0, w.dist - 0.12));
        const vx = Math.abs(pr.vel.x);
        const vy = Math.abs(pr.vel.y);
        const vz = Math.abs(pr.vel.z);
        if (vy >= vx && vy >= vz) pr.vel.y *= -0.35;
        else if (vx >= vz) pr.vel.x *= -0.35;
        else pr.vel.z *= -0.35;
        pr.vel.multiplyScalar(0.6);
        bounced = true;
        if (pr.vel.length() < 1.2) pr.vel.set(0, 0, 0);
      } else {
        pr.pos.copy(next);
      }
    }
    pr.mesh.position.copy(pr.pos);
    if (pr.life > 2.2 || (bounced && pr.vel.lengthSq() < 0.05)) {
      explode(pr.pos, 6.5, 105, pr.owner);
      if (FX.group) FX.group.remove(pr.mesh);
      G.projectiles.splice(i, 1);
    }
  }
}

export function explode(pos: THREE.Vector3, radius: number, damage: number, owner: CombatEntity): void {
  FX.explosion(pos, radius);
  Audio2.explosion();
  const targets = G.targets.slice();
  const c = SCRATCH.v8;
  for (let i = 0; i < targets.length; i++) {
    const e = targets[i];
    if (!e.alive || e === owner || !isEnemy(owner, e)) continue;
    c.set(e.pos.x, e.pos.y + 1.1, e.pos.z);
    const d = c.distanceTo(pos);
    if (d > radius) continue;
    if (!hasLOS(pos, c)) continue;
    const dmg = damage * (1 - d / radius) * (d < 2 ? 1.25 : 1);
    damageEntity(e, dmg, false, owner, 'FRAG');
  }
  if (owner === player) {
    const d = c.set(player.pos.x, player.pos.y + 1.1, player.pos.z).distanceTo(pos);
    if (d < radius * 0.7) damagePlayer(damage * (1 - d / (radius * 0.7)) * 0.5, null, 'FRAG');
  }
}

export function damagePlayerDirectStorm(amount: number): void {
  if (!player.alive) return;
  player.hp -= amount;
  player.lastDamageAt = G.time;
  Audio2.hurt();
  G.hud.onHurtFlash();
  if (player.hp <= 0) {
    player.hp = 0;
    player.alive = false;
    player.deathT = 0;
    player.deaths++;
    player.streak = 0;
    player.respawnAt = G.time + CFG.respawnTime;
    player.killerName = 'THE STORM';
    player.adsTarget = 0;
    player.ads = 0;
    player.scope = 0;
    player.inspecting = false;
    player.inspectT = 0;
    player.inspectBlend = 0;
    player.meleeT = 0;
    player.climbing = false;
    player.climbPose = 0;
    player.climbPitchOff = 0;
    player.climbRollOff = 0;
    player.climbFovOff = 0;
    if (player.climbArms) player.climbArms.visible = false;
    if (player.axeViewModel) player.axeViewModel.visible = false;
    if (player.bodyAxeMesh) player.bodyAxeMesh.visible = false;
    G.killfeed.push({
      killer: 'THE STORM',
      victim: player.name,
      head: false,
      weapon: 'ZONE',
      t: 6,
      killerTeam: 1,
      victimTeam: player.team,
    });
    if (G.killfeed.length > 6) G.killfeed.shift();
    G.hud.onFeedChanged();
    Audio2.lose();
    if (player.gun) player.gun.visible = false;
  }
}

export function damagePlayer(
  amount: number,
  attacker: CombatEntity | null,
  weaponName: string,
  isHead?: boolean
): void {
  if (!player.alive || player.spawnProtect > G.time) return;
  if (player.armor > 0) {
    const absorbed = Math.min(player.armor, amount * 0.65);
    player.armor = Math.max(0, player.armor - absorbed);
    amount -= absorbed;
  }
  player.hp -= amount;
  player.lastDamageAt = G.time;
  Audio2.hurt();
  vibrateGamepad(180, 0.8, 0.7);
  G.hud.onHurtFlash();
  if (attacker && attacker.pos) {
    G.hud.onDamageDirection(attacker.pos);
    player.lastAttacker = attacker;
    if (attacker.alive) shareTeamIntel(player.team, attacker.pos);
  }
  if (player.hp > 0) {
    triggerCharacterHitAnim(player.charAnim, !!isHead, G.time);
  }
  if (player.hp <= 0) {
    player.hp = 0;
    player.alive = false;
    player.deathT = 0;
    player.deaths++;
    player.streak = 0;
    player.respawnAt = G.time + CFG.respawnTime;
    player.killerName = attacker ? attacker.name : 'UNKNOWN';
    player.adsTarget = 0;
    player.ads = 0;
    player.scope = 0;
    player.inspecting = false;
    player.inspectT = 0;
    player.inspectBlend = 0;
    player.meleeT = 0;
    player.climbing = false;
    player.climbPose = 0;
    player.climbPitchOff = 0;
    player.climbRollOff = 0;
    player.climbFovOff = 0;
    if (player.climbArms) player.climbArms.visible = false;
    if (player.axeViewModel) player.axeViewModel.visible = false;
    if (player.bodyAxeMesh) player.bodyAxeMesh.visible = false;
    G.killfeed.push({
      killer: player.killerName,
      victim: player.name,
      head: !!isHead,
      weapon: weaponName || 'VK-4',
      t: 6,
      killerTeam: attacker ? attacker.team : 1,
      victimTeam: player.team,
    });
    if (G.killfeed.length > 6) G.killfeed.shift();
    G.hud.onFeedChanged();

    if (attacker && !attacker.isPlayer) {
      attacker.kills = (attacker.kills || 0) + 1;
      addTeamScore(attacker.team, 1);
    }
    if (attacker) onRegisterKillCallback(attacker, player, weaponName);
    if (!G.mode.br) G.hud.onShowDeath(player.killerName, CFG.respawnTime);
    Audio2.lose();
    if (player.gun) player.gun.visible = false;
  }
}

export function onPlayerKill(victim: CombatEntity, head: boolean): void {
  addTeamScore(player.team, 1);
  player.kills++;
  if (head) player.headshots++;
  player.streak++;
  if (player.streak > player.bestStreak) player.bestStreak = player.streak;
  Audio2.kill();
  G.hud.onCenterMessage(head ? 'HEADSHOT' : 'ELIMINATED', victim.name + ' down', 1.1);

  if (!G.mode.gungame) {
    if (player.streak === 3) {
      G.uavUntil = G.time + 14;
      Audio2.uav();
      G.hud.onStreakMessage('UAV ONLINE — ENEMIES MARKED ON RADAR');
    } else if (player.streak === 5) {
      predatorStrike();
      G.hud.onStreakMessage('PREDATOR MISSILE AWAY');
    } else if (player.streak === 7) {
      nuke();
      G.hud.onStreakMessage('TACTICAL NUKE INBOUND');
    } else if (player.streak > 0 && player.streak % 3 === 0) {
      G.uavUntil = G.time + 14;
      G.hud.onStreakMessage('UAV RE-DEPLOYED');
    }
  }
}

function predatorStrike(): void {
  const enemies = G.targets.filter((e) => e.isBot && e.alive && isEnemy(player, e));
  if (!enemies.length) return;
  const t = enemies[Math.floor(Math.random() * enemies.length)];
  triggerGunshipStrike(t.pos);
  explode(SCRATCH.v9.set(t.pos.x, t.pos.y + 1, t.pos.z), 9, 160, player);
}

function nuke(): void {
  const enemies = G.targets.filter((e) => e.isBot && e.alive && isEnemy(player, e));
  for (const e of enemies) {
    explode(SCRATCH.v9.set(e.pos.x, e.pos.y + 1, e.pos.z), 14, 220, player);
  }
  G.hud.onCenterMessage('TACTICAL NUKE', 'Enemy team neutralized', 2.4);
}

export function respawnPlayer(insertion = false): void {
  const sp = pickSpawnPoint(player.team);
  player.pos.copy(sp);
  player.deploying = !!insertion;
  player.deploySpeed = G.mode.br ? CFG.brDeploySpeed : CFG.deploySpeed;
  player.pos.y = insertion ? (G.mode.br ? CFG.brDeployAltitude : CFG.deployAltitude) : 0;
  player.vel.set(0, 0, 0);
  player.hp = CFG.hpMax;
  player.armor = 0;
  player.alive = true;
  player.grounded = !insertion;
  player.sliding = false;
  player.slideTime = 0;
  player.crouching = false;
  player.spawnProtect = G.time + (insertion ? CFG.deployProtect : CFG.respawnProtect);
  player.bloom = 0;
  player.recoilPitch = 0;
  player.recoilYaw = 0;
  player.gunKick = 0;
  player.gunKickPitch = 0;
  player.gunKickRoll = 0;
  player.burstLeft = 0;
  player.yaw = Math.atan2(sp.x, sp.z);
  player.pitch = insertion ? -0.14 : 0;
  player.grenades = G.mode.br ? 1 : 2;
  if (G.mode.br && insertion) {
    const starter = makeSlot('pistol');
    starter.mag = 15;
    starter.reserve = 30;
    player.slots = [starter];
    player.slotIdx = 0;
    attachViewModel();
  } else {
    for (const s of player.slots) {
      s.mag = s.def.mag;
      s.reserve = s.def.reserve;
      s.reloading = false;
    }
  }
  player.reloading = false;
  player.lastReloadPct = 0;
  player.bobPhase = 0;
  player.sprintPose = 0;
  player.climbing = false;
  player.climbTime = 0;
  player.climbCooldown = 0;
  player.climbPose = 0;
  player.climbPitchOff = 0;
  player.climbRollOff = 0;
  player.climbFovOff = 0;
  player.lookVelX = 0;
  player.lookVelY = 0;
  player.lookSwayX = 0;
  player.lookSwayY = 0;
  player.lookRoll = 0;
  player.strafeRoll = 0;
  player.lookWhip = 0;
  player.breathePhase = 0;
  player.inspecting = false;
  player.inspectT = 0;
  player.inspectBlend = 0;
  player.meleeT = 0;
  player.deathT = 0;
  ensurePlayerBody();
  if (player.charAnim) {
    resetCharacterAnim(player.charAnim, !player.thirdPerson);
  }
  if (player.bodyMesh) {
    player.bodyMesh.visible = true;
  }
  if (player.climbArms) player.climbArms.visible = false;
  if (player.axeViewModel) player.axeViewModel.visible = false;
  if (player.bodyAxeMesh) player.bodyAxeMesh.visible = false;
  if (player.gun) player.gun.visible = !player.deploying && !player.thirdPerson;
  G.hud.onHideDeath();
  Audio2.spawn();
}

/* ------------------------------------------------------------
   GAMEPAD AIM ASSIST (Zero GC)
   ------------------------------------------------------------ */
const AIM_ASSIST_RANGE = 90;
const AIM_ASSIST_FRICTION_HIP = 0.52;
const AIM_ASSIST_FRICTION_ADS = 0.68;
const AIM_ASSIST_MAGNET_IDLE = 2.0;
const AIM_ASSIST_MAGNET_ACTIVE = 4.6;
const AIM_ASSIST_MAGNET_ADS = 8.5;

const ASSIST_DIR = new V3();

function aimAssistCone(): number {
  const fov = player.camera ? player.camera.fov : SETTINGS.fov;
  const fovScale = clamp(Math.sqrt(fov / 90), 0.35, 1.15);
  return lerp(0.24, 0.32, Math.max(player.ads, INPUT.aim ? 0.85 : 0)) * fovScale;
}

function findAimAssistTarget(cone: number): { dir: THREE.Vector3; dot: number } | null {
  const eyeY = player.pos.y + (player.crouching ? CFG.crouchEye : CFG.eyeHeight);
  const eye = SCRATCH.v1.set(player.pos.x, eyeY, player.pos.z);
  const cosP = Math.cos(player.pitch);
  const look = SCRATCH.v2.set(-Math.sin(player.yaw) * cosP, Math.sin(player.pitch), -Math.cos(player.yaw) * cosP);
  const minDot = Math.cos(cone);
  const tp = SCRATCH.v3;
  const to = SCRATCH.v4;
  let found = false;
  let bestDot = minDot;

  for (let i = 0; i < G.targets.length; i++) {
    const e = G.targets[i];
    if (e === player || !e.alive || !isEnemy(player, e)) continue;
    tp.set(e.pos.x, e.pos.y + (e.crouching ? 1.06 : 1.36), e.pos.z);
    to.subVectors(tp, eye);
    const dist = to.length();
    if (dist < 0.6 || dist > AIM_ASSIST_RANGE) continue;
    to.multiplyScalar(1 / dist);
    const dot = to.dot(look);
    if (dot <= bestDot) continue;
    if (!hasLOS(eye, tp)) continue;
    bestDot = dot;
    ASSIST_DIR.copy(to);
    found = true;
  }
  return found ? { dir: ASSIST_DIR, dot: bestDot } : null;
}

export function applyAimAssist(dt: number): void {
  const cone = aimAssistCone();
  const target = findAimAssistTarget(cone);
  if (!target) return;
  const angle = Math.acos(clamp(target.dot, -1, 1));
  const k = clamp(1 - angle / cone, 0, 1);
  if (k <= 0) return;

  const adsActive = INPUT.aim || player.ads > 0.25;
  const friction = adsActive ? AIM_ASSIST_FRICTION_ADS : AIM_ASSIST_FRICTION_HIP;
  INPUT.lookX *= 1 - k * friction;
  INPUT.lookY *= 1 - k * friction;

  const hasAction =
    INPUT.lookX !== 0 ||
    INPUT.lookY !== 0 ||
    INPUT.forward ||
    INPUT.back ||
    INPUT.left ||
    INPUT.right ||
    INPUT.fire;
  const magnet = adsActive ? AIM_ASSIST_MAGNET_ADS : hasAction ? AIM_ASSIST_MAGNET_ACTIVE : AIM_ASSIST_MAGNET_IDLE;
  const pull = clamp(k * magnet * dt, 0, 0.45);

  const wantYaw = Math.atan2(-target.dir.x, -target.dir.z);
  const wantPitch = Math.asin(clamp(target.dir.y, -1, 1));
  let dYaw = (wantYaw - player.yaw) % (Math.PI * 2);
  if (dYaw > Math.PI) dYaw -= Math.PI * 2;
  if (dYaw < -Math.PI) dYaw += Math.PI * 2;
  const dPitch = wantPitch - player.pitch;
  player.yaw += dYaw * pull;
  player.pitch = clamp(player.pitch + dPitch * pull, -1.45, 1.45);
}

const PLAYER_CLIMB_OUT: ClimbLedgeResult = {
  valid: false,
  isVault: false,
  ledgeY: 0,
  peakY: 0,
  landX: 0,
  landY: 0,
  landZ: 0,
  needCrouch: false,
};

function startPlayerClimb(c: ClimbLedgeResult): void {
  player.climbing = true;
  player.sliding = false;
  player.sprinting = false;
  player.burstLeft = 0;
  player.climbTime = 0;
  const dh = Math.max(0.4, c.peakY - player.pos.y);
  player.climbDur = c.isVault ? clamp(0.42 + dh * 0.1, 0.44, 0.56) : clamp(0.38 + dh * 0.14, 0.42, 0.66);
  player.climbIsVault = c.isVault;
  player.climbNeedCrouch = c.needCrouch;
  player.climbStart.copy(player.pos);
  player.climbPeakY = c.peakY;
  player.climbEnd.set(c.landX, c.landY, c.landZ);
  player.climbPose = 1;
  player.vel.set(0, 0, 0);
  player.grounded = false;
  player.crouching = c.isVault;
  player.adsTarget = 0;
  player.scope = 0;
  player.inspecting = false;
  player.inspectT = 0;
  player.inspectBlend = 0;
  Audio2.climbGrab();
}

export function updatePlayer(dt: number): void {
  const now = G.time;
  ensurePlayerBody();

  if (!player.alive) {
    player.deathT += dt;
    updatePlayerBody(dt);
    if (!G.mode.br && now >= player.respawnAt && G.running) respawnPlayer(false);
    updateCamera();
    return;
  }

  // Gamepad aim assist runs every frame while using a controller (ADS snap, rotational tracking, and friction)
  const usingPad = INPUT.lookSource === 'pad' || (PAD.connected && INPUT.lookSource !== 'mouse');
  if (SETTINGS.aimAssist && !player.deploying && !player.climbing && usingPad) {
    applyAimAssist(dt);
  }

  // Look + kinetic drag velocity tracking
  let rawDyaw = 0;
  let rawDpitch = 0;
  if (INPUT.lookX || INPUT.lookY) {
    const camFov = player.camera ? player.camera.fov : SETTINGS.fov;
    const slot = curSlot();
    const adsScale =
      lerp(1, slot ? slot.def.adsSens : 1, player.ads) * lerp(1, camFov / SETTINGS.fov, player.ads);
    const lookMul = player.climbing ? 0.55 : 1;
    const s = SETTINGS.sens * 0.0022 * adsScale * lookMul;
    rawDyaw = -INPUT.lookX * s;
    rawDpitch = -INPUT.lookY * s * (SETTINGS.invert ? -1 : 1);
    player.yaw += rawDyaw;
    player.pitch += rawDpitch;
    player.pitch = clamp(player.pitch, -1.45, 1.45);
    INPUT.lookX = 0;
    INPUT.lookY = 0;
  }

  // Smoothly damp look velocity, weapon drag-lag sway, turn banking, and whip intensity
  const safeDt = Math.max(0.001, dt);
  const instVelX = clamp(rawDyaw / safeDt, -16, 16);
  const instVelY = clamp(rawDpitch / safeDt, -12, 12);
  const velBlend = 1 - Math.exp(-18 * dt);
  player.lookVelX = lerp(player.lookVelX, instVelX, velBlend);
  player.lookVelY = lerp(player.lookVelY, instVelY, velBlend);

  const swayTargetX = clamp(player.lookVelX * 0.014, -0.055, 0.055);
  const swayTargetY = clamp(player.lookVelY * 0.012, -0.045, 0.045);
  const swayBlend = 1 - Math.exp(-12 * dt);
  player.lookSwayX = lerp(player.lookSwayX, swayTargetX, swayBlend);
  player.lookSwayY = lerp(player.lookSwayY, swayTargetY, swayBlend);

  const rollBlend = 1 - Math.exp(-10 * dt);
  const targetLookRoll = clamp(-player.lookVelX * 0.0042, -0.032, 0.032) * (1 - player.ads * 0.65);
  player.lookRoll = lerp(player.lookRoll, targetLookRoll, rollBlend);

  const whipRaw = clamp((Math.hypot(player.lookVelX, player.lookVelY) - 1.6) / 10, 0, 1);
  player.lookWhip = lerp(player.lookWhip, whipRaw, 1 - Math.exp(-14 * dt));
  player.breathePhase += dt * (player.sprinting ? 3.2 : 1.75);

  const slot = curSlot();
  const def = slot.def;

  // Active First-Person Climb / Mantle / Window Vault Animation
  if (player.climbing) {
    player.climbTime += dt;
    const p = clamp(player.climbTime / Math.max(0.25, player.climbDur), 0, 1);

    // Phase 1 (0..0.30): reach up and heave vertically; Phase 2 (0.30..1): pull forward onto ledge
    const hxProg = p < 0.3 ? (p / 0.3) * 0.14 : 0.14 + ((p - 0.3) / 0.7) * 0.86;
    const smoothHx = hxProg * hxProg * (3 - 2 * hxProg);
    player.pos.x = lerp(player.climbStart.x, player.climbEnd.x, smoothHx);
    player.pos.z = lerp(player.climbStart.z, player.climbEnd.z, smoothHx);

    if (player.climbIsVault) {
      if (p < 0.48) {
        const u = p / 0.48;
        const su = u * (2 - u);
        player.pos.y = lerp(player.climbStart.y, player.climbPeakY, su);
      } else {
        const d = (p - 0.48) / 0.52;
        const sd = d * d;
        player.pos.y = lerp(player.climbPeakY, player.climbEnd.y, sd);
      }
    } else {
      const upP = clamp(p / 0.72, 0, 1);
      const su = 1 - (1 - upP) * (1 - upP);
      player.pos.y = lerp(player.climbStart.y, player.climbEnd.y, su);
    }

    player.crouching = player.climbIsVault ? p < 0.86 : player.climbNeedCrouch && p > 0.6;
    player.sprinting = false;
    player.sliding = false;
    player.vel.set(0, 0, 0);
    player.adsTarget = 0;
    player.ads = lerp(player.ads, 0, clamp(dt * 18, 0, 1));
    player.scope = 0;
    player.climbPose = p < 0.85 ? 1 : lerp(1, 0.55, (p - 0.85) / 0.15);

    // Kinetic camera heave: glance up to grab, dip into pull, staggered shoulder roll, subtle exertion FOV
    const reachCurve = Math.sin(clamp(p / 0.36, 0, 1) * Math.PI);
    const pullCurve = Math.sin(clamp((p - 0.28) / 0.62, 0, 1) * Math.PI);
    player.climbPitchOff = reachCurve * 0.085 - pullCurve * 0.13;
    player.climbRollOff = Math.sin(p * Math.PI * 2.0) * 0.048 * Math.sin(p * Math.PI);
    player.climbFovOff = Math.sin(p * Math.PI) * 3.2;

    if (slot.reloading) {
      slot.reloadT += dt;
      player.lastReloadPct = Math.min(100, (slot.reloadT / slot.def.reload) * 100);
      if (slot.reloadT >= slot.def.reload) finishReload();
    }

    INPUT.jump = false;
    INPUT.firePressed = false;
    INPUT.reload = false;
    INPUT.interact = false;

    if (p >= 1) {
      player.climbing = false;
      player.climbCooldown = now + 0.25;
      player.pos.copy(player.climbEnd);
      player.vel.set(0, 0, 0);
      player.grounded = true;
      player.climbPitchOff = 0;
      player.climbRollOff = 0;
      player.climbFovOff = 0;
      depenetrateEntityXZ(player.pos, CFG.playerRadius, player.climbNeedCrouch ? 1.1 : 1.75);
      if (player.crouching && !player.climbNeedCrouch && !hasHeadroomAt(player.pos.x, player.pos.y, player.pos.z, CFG.playerRadius, 1.75)) {
        player.crouching = true;
      } else {
        player.crouching = player.climbNeedCrouch;
      }
      Audio2.climbUp();
    }

    player.recoilPitch = lerp(player.recoilPitch, 0, clamp(dt * 11, 0, 1));
    player.recoilYaw = lerp(player.recoilYaw, 0, clamp(dt * 9.5, 0, 1));
    if (now - player.lastDamageAt > CFG.regenDelay && player.hp < CFG.hpMax) {
      player.hp = Math.min(CFG.hpMax, player.hp + CFG.regenRate * dt);
    }

    updateCamera();
    updateViewModel();
    updatePlayerBody(dt);
    return;
  }

  // Smooth post-climb kinetic recovery
  player.climbPose = lerp(player.climbPose, 0, clamp(dt * 12, 0, 1));
  player.climbPitchOff = lerp(player.climbPitchOff, 0, clamp(dt * 14, 0, 1));
  player.climbRollOff = lerp(player.climbRollOff, 0, clamp(dt * 14, 0, 1));
  player.climbFovOff = lerp(player.climbFovOff, 0, clamp(dt * 14, 0, 1));

  // Movement (zero-GC)
  const fwd = SCRATCH.v1.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = SCRATCH.v2.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  const wish = SCRATCH.v3.set(0, 0, 0);
  if (INPUT.forward) wish.add(fwd);
  if (INPUT.back) wish.sub(fwd);
  if (INPUT.right) wish.add(right);
  if (INPUT.left) wish.sub(right);
  const moving = wish.lengthSq() > 0.01;
  if (moving) wish.normalize();

  if (player.sliding) {
    player.slideTime -= dt;
    if (player.slideTime <= 0 || !player.grounded) player.sliding = false;
  }
  const currentSpeed = Math.hypot(player.vel.x, player.vel.z);
  const slidePressed =
    INPUT.crouch &&
    INPUT.sprint &&
    INPUT.forward &&
    !player.deploying &&
    player.grounded &&
    currentSpeed > 4.2 &&
    now >= player.slideCooldown;
  if (slidePressed && !player.sliding) {
    player.sliding = true;
    player.slideTime = player.slideDuration;
    player.slideCooldown = now + 0.95;
    player.slideDir.set(player.vel.x, 0, player.vel.z);
    if (player.slideDir.lengthSq() < 0.01) player.slideDir.copy(wish);
    player.slideDir.normalize();
    Audio2.footstep(true);
  }

  const wasCrouching = player.crouching;
  player.crouching = !player.deploying && (player.sliding || (INPUT.crouch && player.grounded));
  if (wasCrouching && !player.crouching && !hasHeadroomAt(player.pos.x, player.pos.y, player.pos.z, CFG.playerRadius, 1.75)) {
    player.crouching = true;
  }

  const wantSprint =
    !player.deploying &&
    !player.sliding &&
    !player.crouching &&
    INPUT.sprint &&
    INPUT.forward &&
    !INPUT.back &&
    !INPUT.crouch &&
    player.grounded;
  player.sprinting = wantSprint && moving;

  const deploySteer = G.mode.br ? CFG.brDeploySteerSpeed : CFG.deploySteerSpeed;
  let speed = player.deploying ? deploySteer : wantSprint ? CFG.sprintSpeed : CFG.walkSpeed;
  if (player.sliding) {
    const progress = 1 - clamp(player.slideTime / player.slideDuration, 0, 1);
    speed = lerp(CFG.slideStartSpeed, CFG.slideEndSpeed, progress);
  } else if (player.crouching) {
    speed = CFG.crouchSpeed;
  }
  speed *= def.speed;
  speed *= lerp(1, wantSprint ? 0.8 : CFG.adsSpeedFactor, player.ads * (player.crouching ? 1.25 : 1));

  let moveWish = wish;
  if (player.sliding) {
    moveWish = SCRATCH.v4.copy(player.slideDir).lerp(wish, moving ? 0.12 : 0).normalize();
  }
  const accel = player.grounded ? 48 : 11;
  player.vel.x = lerp(player.vel.x, moveWish.x * speed, clamp(accel * dt, 0, 1));
  player.vel.z = lerp(player.vel.z, moveWish.z * speed, clamp(accel * dt, 0, 1));

  const climbDir = moving && !INPUT.back ? wish : fwd;
  if (!player.deploying && INPUT.jump && player.grounded) {
    if (
      now >= player.climbCooldown &&
      !INPUT.back &&
      findClimbLedge(player.pos.x, player.pos.y, player.pos.z, climbDir.x, climbDir.z, CFG.playerRadius, PLAYER_CLIMB_OUT)
    ) {
      startPlayerClimb(PLAYER_CLIMB_OUT);
      INPUT.jump = false;
      updateCamera();
      updateViewModel();
      updatePlayerBody(dt);
      return;
    }
    player.vel.y = CFG.jumpVel;
    player.grounded = false;
    Audio2.footstep(true);
  } else if (
    !player.deploying &&
    !player.grounded &&
    now >= player.climbCooldown &&
    player.vel.y > -7.5 &&
    (INPUT.forward || (moving && !INPUT.back)) &&
    findClimbLedge(player.pos.x, player.pos.y, player.pos.z, climbDir.x, climbDir.z, CFG.playerRadius, PLAYER_CLIMB_OUT)
  ) {
    startPlayerClimb(PLAYER_CLIMB_OUT);
    INPUT.jump = false;
    updateCamera();
    updateViewModel();
    updatePlayerBody(dt);
    return;
  }
  INPUT.jump = false;

  const prevY = player.pos.y;
  if (player.deploying) {
    player.vel.y = -player.deploySpeed - CFG.gravity * dt;
    moveEntity(player, dt, CFG.playerRadius, 1.75);
    if (player.grounded) {
      player.deploying = false;
      player.vel.y = 0;
      player.pitch = 0;
      if (player.gun) player.gun.visible = true;
      G.hud.onCenterMessage('TOUCHDOWN', 'Weapons live', 1.1);
      Audio2.footstep(true);
    }
  } else {
    moveEntity(player, dt, CFG.playerRadius, player.crouching ? 1.1 : 1.75);
  }
  if (!player.deploying && !player.grounded && prevY - player.pos.y > 0.5) Audio2.footstep(true);

  // Footsteps & running gun bob phase (zero-GC)
  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.grounded && horizSpeed > 1.5) {
    player.bobPhase += dt * horizSpeed * 1.9;
    const stepGap = wantSprint ? 0.27 : 0.42;
    if (now - player.lastStepAt > stepGap) {
      player.lastStepAt = now;
      Audio2.footstep(wantSprint);
    }
  }
  const slotNow = curSlot();
  const wantSprintPose = player.sprinting && !(slotNow && slotNow.reloading) && !player.sliding && !INPUT.aim ? 1 : 0;
  player.sprintPose = lerp(player.sprintPose, wantSprintPose, clamp(dt * 14, 0, 1));

  // Weapon inspect trigger & combat-first interrupts
  if (INPUT.inspect) {
    INPUT.inspect = false;
    if (player.inspecting) {
      cancelInspect();
    } else if (!INPUT.fire && !INPUT.aim) {
      startInspect();
    }
  }
  if (player.inspecting) {
    if (
      INPUT.fire ||
      INPUT.firePressed ||
      INPUT.aim ||
      INPUT.reload ||
      player.sprinting ||
      player.sliding ||
      player.climbing ||
      player.deploying
    ) {
      player.inspecting = false;
    } else {
      player.inspectT += dt;
      if (player.inspectT >= player.inspectDur) {
        player.inspecting = false;
      }
    }
  }
  const inspectBlendRate = player.inspecting ? 11 : 16;
  player.inspectBlend = lerp(player.inspectBlend, player.inspecting ? 1 : 0, clamp(dt * inspectBlendRate, 0, 1));
  if (!player.inspecting && player.inspectBlend < 0.01) {
    player.inspectBlend = 0;
    player.inspectT = 0;
  }

  // Advance active axe melee swing
  if (player.meleeT > 0) {
    player.meleeT += dt;
    if (player.meleeT >= player.meleeDur) {
      player.meleeT = 0;
    }
  }

  // Fast ADS snap (works while sprinting too, zooming to equipped weapon's adsFov)
  const prevAim = player.adsTarget;
  player.adsTarget = INPUT.aim && !player.reloading && player.meleeT <= 0 ? 1 : 0;
  if (player.adsTarget && !prevAim) {
    Audio2.reloadStart();
  }
  const adsSpeed = 1 / Math.max(0.022, def.adsTime * 0.7);
  player.ads = clamp(player.ads + (player.adsTarget ? adsSpeed : -adsSpeed * 1.8) * dt, 0, 1);
  player.scope = def.scope ? clamp((player.ads - 0.45) / 0.55, 0, 1) : 0;

  // Sync camera & weapon pose before firing so raycast and muzzle origin match current frame
  updateCamera();
  updateViewModel();

  // Fire
  player.fireCd -= dt;
  player.bloom = Math.max(0, player.bloom - dt * 0.032);
  const wantFire = def.auto ? INPUT.fire : INPUT.firePressed;
  if (player.meleeT <= 0) {
    if (player.burstLeft > 0) {
      if (player.fireCd <= 0) shoot(true);
    } else if (wantFire) {
      shoot(false);
    }
  }
  INPUT.firePressed = false;

  // Battle Royale Ground Loot Interact [E] / Controller D-pad Down or X
  if (INPUT.interact) {
    if (G.mode.br && !player.deploying) {
      tryInteractBrLoot(player.pos, equipBrWeaponPickup, equipBrAttachmentPickup);
    }
    INPUT.interact = false;
  }

  // Reload
  if (INPUT.reload) {
    startReload();
    INPUT.reload = false;
  }
  if (slot.reloading) {
    slot.reloadT += dt;
    player.lastReloadPct = Math.min(100, (slot.reloadT / slot.def.reload) * 100);
    const p = slot.reloadT / slot.def.reload;
    if (p >= 0.22 && !slot.reloadMagOutPlayed) {
      slot.reloadMagOutPlayed = true;
      Audio2.reloadMagOut();
    }
    if (p >= 0.66 && !slot.reloadMagInPlayed) {
      slot.reloadMagInPlayed = true;
      Audio2.reloadMagIn();
    }
    if (slot.reloadT >= slot.def.reload) finishReload();
  }

  // Snappy recoil & gun kickback recovery
  player.recoilPitch = lerp(player.recoilPitch, 0, clamp(dt * 11, 0, 1));
  player.recoilYaw = lerp(player.recoilYaw, 0, clamp(dt * 9.5, 0, 1));
  player.gunKick = lerp(player.gunKick, 0, clamp(dt * 18, 0, 1));
  player.gunKickPitch = lerp(player.gunKickPitch, 0, clamp(dt * 16, 0, 1));
  player.gunKickRoll = lerp(player.gunKickRoll, 0, clamp(dt * 15, 0, 1));

  // Health regen
  if (now - player.lastDamageAt > CFG.regenDelay && player.hp < CFG.hpMax) {
    player.hp = Math.min(CFG.hpMax, player.hp + CFG.regenRate * dt);
  }

  const rightX = Math.cos(player.yaw);
  const rightZ = -Math.sin(player.yaw);
  const strafeSpeed = player.vel.x * rightX + player.vel.z * rightZ;
  const targetStrafeRoll = clamp(-strafeSpeed * 0.0026, -0.02, 0.02) * (1 - player.ads * 0.6);
  player.strafeRoll = lerp(player.strafeRoll, targetStrafeRoll, 0.16);

  updateCamera();
  updateViewModel();
  updatePlayerBody(dt);
}

function updatePlayerBody(dt: number): void {
  if (!player.charAnim && isCharacterLibraryReady()) {
    ensurePlayerBody();
  }

  const body = player.bodyMesh;
  if (!body) return;

  const slot = curSlot();
  const def = slot ? slot.def : null;
  const scopedIn = Boolean(def && def.scope && player.scope > 0.05);

  if (!player.alive) {
    body.visible = player.deathT < 2.25;
    body.position.set(player.pos.x, player.pos.y, player.pos.z);
    body.rotation.set(0, player.yaw + Math.PI, 0);
  } else if (player.thirdPerson) {
    body.visible = true;
    body.position.set(player.pos.x, player.pos.y, player.pos.z);
    body.rotation.set(0, player.yaw + Math.PI, 0);
  } else if (scopedIn) {
    body.visible = false;
  } else {
    // True first-person lower body & chest offset cleanly behind camera eye so looking down never clips
    body.visible = true;
    const fwdX = -Math.sin(player.yaw);
    const fwdZ = -Math.cos(player.yaw);
    const backOff = player.sprinting ? 0.22 : 0.18;
    body.position.set(player.pos.x - fwdX * backOff, player.pos.y, player.pos.z - fwdZ * backOff);
    body.rotation.set(0, player.yaw + Math.PI, 0);
  }

  const swingingAxe = player.alive && player.meleeT > 0;
  if (player.bodyWeaponMesh) player.bodyWeaponMesh.visible = !swingingAxe;
  if (player.bodyAxeMesh) player.bodyAxeMesh.visible = swingingAxe;

  if (player.charAnim) {
    PLAYER_ANIM_INPUT.alive = player.alive;
    PLAYER_ANIM_INPUT.velX = player.vel.x;
    PLAYER_ANIM_INPUT.velZ = player.vel.z;
    PLAYER_ANIM_INPUT.grounded = player.grounded;
    PLAYER_ANIM_INPUT.climbing = player.climbing;
    PLAYER_ANIM_INPUT.sprinting = player.sprinting;
    PLAYER_ANIM_INPUT.crouching = player.crouching;
    PLAYER_ANIM_INPUT.sliding = player.sliding;
    PLAYER_ANIM_INPUT.reloading = player.reloading;
    PLAYER_ANIM_INPUT.reloadDur = player.reloadDur || 1.4;
    PLAYER_ANIM_INPUT.aiming = player.ads > 0.1 || INPUT.fire || swingingAxe;
    PLAYER_ANIM_INPUT.melee = swingingAxe;
    PLAYER_ANIM_INPUT.throwing = player.nadeCd > G.time;
    PLAYER_ANIM_INPUT.visible = body.visible;
    PLAYER_ANIM_INPUT.hideUpperForFirstPerson = player.alive && !player.thirdPerson;

    driveCharacterAnim(player.charAnim, PLAYER_ANIM_INPUT, dt, G.time);
  }
}

function updateCamera(): void {
  const cam = player.camera;
  if (!cam) return;

  const def = player.slots.length ? curSlot().def : null;
  const scopedIn = Boolean(def && def.scope && player.scope > 0.05);

  // Direct FOV snap proportional to ADS progress + subtle climb exertion & rapid mouse-drag FOV widening
  const baseFov = def ? lerp(SETTINGS.fov, def.adsFov, player.ads) : SETTINGS.fov;
  const dragFovOff = player.lookWhip * (1 - player.ads * 0.85) * 3.2;
  const targetFov = baseFov + player.climbFovOff + dragFovOff;
  if (Math.abs(cam.fov - targetFov) > 0.05) {
    cam.fov = targetFov;
    cam.updateProjectionMatrix();
  }

  if (!player.alive) {
    const dp = clamp(player.deathT / 0.85, 0, 1);
    const ease = 1 - (1 - dp) * (1 - dp);
    const fwdX = -Math.sin(player.yaw);
    const fwdZ = -Math.cos(player.yaw);
    const pivot = SCRATCH.v1.set(player.pos.x, player.pos.y + 1.0, player.pos.z);
    const desired = SCRATCH.v2.set(
      player.pos.x - fwdX * lerp(0.45, 2.75, ease),
      player.pos.y + lerp(1.35, 2.15, ease),
      player.pos.z - fwdZ * lerp(0.45, 2.75, ease)
    );
    const dir = SCRATCH.v3.subVectors(desired, pivot);
    const dist = dir.length();
    if (dist > 0.05) {
      dir.multiplyScalar(1 / dist);
      const w = traceWorld(pivot, dir, dist);
      if (w.hit) {
        desired.copy(pivot).addScaledVector(dir, Math.max(0.25, w.dist - 0.16));
      }
    }
    cam.position.copy(desired);
    cam.lookAt(player.pos.x, player.pos.y + 0.55, player.pos.z);
    return;
  }

  const aliveWeight = !player.climbing ? 1 - player.ads * 0.72 : 0;
  const breathePitch = Math.sin(player.breathePhase) * 0.0022 * aliveWeight;
  const breatheYaw = Math.cos(player.breathePhase * 0.5) * 0.0014 * aliveWeight;
  const stepBobY =
    player.grounded && !player.climbing
      ? Math.sin(player.bobPhase * 2) * clamp(Math.hypot(player.vel.x, player.vel.z) / CFG.sprintSpeed, 0, 1) * 0.018 * (1 - player.ads * 0.78)
      : 0;

  const eyeBase = player.crouching ? CFG.crouchEye : CFG.eyeHeight;

  if (player.thirdPerson && !scopedIn) {
    const yaw = player.yaw + player.recoilYaw + breatheYaw;
    const pitch = clamp(player.pitch + player.recoilPitch + player.climbPitchOff + breathePitch, -1.38, 1.35);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const lookX = -Math.sin(yaw) * cosP;
    const lookZ = -Math.cos(yaw) * cosP;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    const backDist = lerp(2.2, 1.75, player.ads);
    const rightOff = lerp(0.44, 0.48, player.ads);
    const pivotY = player.pos.y + (player.crouching ? 1.1 : 1.45) + stepBobY;
    const pivot = SCRATCH.v1.set(player.pos.x, pivotY, player.pos.z);
    const desired = SCRATCH.v2.set(
      pivot.x + rightX * rightOff - lookX * backDist,
      pivot.y + 0.08 - sinP * 0.42,
      pivot.z + rightZ * rightOff - lookZ * backDist
    );
    const dir = SCRATCH.v3.subVectors(desired, pivot);
    const dist = dir.length();
    if (dist > 0.05) {
      dir.multiplyScalar(1 / dist);
      const w = traceWorld(pivot, dir, dist);
      if (w.hit) {
        desired.copy(pivot).addScaledVector(dir, Math.max(0.4, w.dist - 0.16));
      }
    }
    cam.position.copy(desired);
    cam.rotation.set(pitch, yaw, player.climbRollOff + player.lookRoll + player.strafeRoll, 'YXZ');
    return;
  }

  cam.position.set(player.pos.x, player.pos.y + eyeBase + stepBobY, player.pos.z);
  cam.rotation.set(
    clamp(player.pitch + player.recoilPitch + player.climbPitchOff + breathePitch, -1.48, 1.48),
    player.yaw + player.recoilYaw + breatheYaw,
    player.climbRollOff + player.lookRoll + player.strafeRoll,
    'YXZ'
  );
}

function updateViewModel(): void {
  const gun = player.gun;
  if (!gun) return;
  const def = curSlot().def;
  const ads = player.ads;
  const sightY = (gun.userData.sightY as number) || 0.1;

  // Base hip <-> ADS alignment (CoD style close framing & center alignment adjusted by SETTINGS.weaponDistance)
  const distMul = SETTINGS.weaponDistance ?? 0.82;
  const isScopedOrOptic = def.scope || def.atts?.includes('optic') || def.id === 'tacpistol';
  const targetSightY = isScopedOrOptic ? -sightY : -sightY - 0.004;
  let px = lerp(0.14 * distMul, 0, ads);
  let py = lerp(-0.18 * distMul, targetSightY, ads);
  const targetPz = def.scope ? -0.14 * distMul : -0.24 * distMul;
  let pz = lerp(-0.32 * distMul, targetPz, ads);

  // Sprint tactical cant & slide tilt
  const sprintK = player.sprintPose * (1 - ads);
  px += sprintK * 0.08;
  py += sprintK * -0.09;
  pz += sprintK * 0.03;
  let rotX = sprintK * -0.22;
  let rotZ = sprintK * -0.45;

  if (player.sliding) {
    const slideK = 1 - ads;
    py -= 0.065 * slideK;
    rotX += 0.16 * slideK;
    rotZ += Math.sin(player.bobPhase) * 0.06 * slideK;
  }

  // Dip & tuck weapon out of view cleanly during mantle, then raise smoothly afterward
  if (player.climbPose > 0.005) {
    const ck = player.climbPose;
    px -= 0.12 * ck;
    py -= 0.36 * ck;
    pz += 0.16 * ck;
    rotX -= 0.85 * ck;
    rotZ -= 0.35 * ck;
  }

  // Lightweight running / walking weapon bob (gun only, camera stays crisp)
  if (player.grounded && !player.deploying && !player.climbing) {
    const hsp = Math.hypot(player.vel.x, player.vel.z);
    if (hsp > 0.4) {
      const speedRatio = clamp(hsp / CFG.sprintSpeed, 0, 1);
      const bobAmp = speedRatio * (1 - ads * 0.85);
      px += Math.cos(player.bobPhase) * (0.018 + sprintK * 0.012) * bobAmp;
      py += Math.sin(player.bobPhase * 2) * (0.015 + sprintK * 0.01) * bobAmp;
      rotZ += Math.cos(player.bobPhase) * 0.04 * sprintK * bobAmp;
    }
  }

  // Apply crisp viewmodel recoil kickback and muzzle rise
  py += player.gunKickPitch * 0.055;
  pz += player.gunKick;
  rotX += player.gunKickPitch;
  rotZ += player.gunKickRoll;

  // Idle organic breathing sway so character never feels frozen
  const idleMul = 1 - ads * 0.78;
  px += Math.cos(player.breathePhase * 0.5) * 0.0028 * idleMul;
  py += Math.sin(player.breathePhase) * 0.0032 * idleMul;

  // Mouse/camera drag sway & inertia: weapon lags naturally behind turn and banks with wrist flex
  const lookMul = lerp(1, 0.24, ads);
  px += player.lookSwayX * 0.85 * lookMul;
  py -= player.lookSwayY * 0.75 * lookMul;
  pz += Math.abs(player.lookSwayX) * 0.16 * lookMul;
  rotX += player.lookSwayY * 1.45 * lookMul;
  let rotY = -0.04 * (1 - ads) - player.lookSwayX * 1.65 * lookMul;
  rotZ += player.lookSwayX * 2.1 * lookMul + player.strafeRoll * 1.35 * lookMul;

  // CoD style snappy ADS zoom transition punch & inertia
  const adsDiff = player.adsTarget - player.ads;
  rotX += adsDiff * 0.08;
  rotZ += adsDiff * 0.04;
  pz += Math.sin(player.ads * Math.PI) * 0.035;

  const slot = curSlot();
  const reloading = slot.reloading;
  const rp = reloading ? clamp(slot.reloadT / Math.max(0.25, slot.def.reload), 0, 1) : 0;
  if (reloading) {
    const rk = Math.sin(rp * Math.PI);
    px += 0.07 * rk;
    py -= 0.11 * rk;
    rotX -= 0.46 * rk + (rp > 0.68 ? Math.sin((rp - 0.68) / 0.32 * Math.PI) * 0.15 : 0);
    rotZ -= 0.42 * rk;
  }

  // Primary Weapon Inspection Animation (3.4s multi-angle showcase, smoothly blended)
  const ib = player.inspectBlend * (1 - ads);
  const ip = clamp(player.inspectT / Math.max(0.5, player.inspectDur), 0, 1);
  if (ib > 0.004 && !reloading) {
    const smoothstep = (x: number) => {
      const c = clamp(x, 0, 1);
      return c * c * (3 - 2 * c);
    };
    const raise = smoothstep(ip / 0.16);
    const returnEnv = 1 - smoothstep((ip - 0.84) / 0.16);
    const env = raise * returnEnv;
    const flipPhase = smoothstep((ip - 0.42) / 0.22);
    const floatY = Math.sin(ip * Math.PI * 2.5) * 0.008;

    const inspPx = lerp(-0.11, -0.05, flipPhase);
    const inspPy = 0.05 + floatY;
    const inspPz = -0.025 + Math.sin(ip * Math.PI) * 0.02;
    const inspRotX = lerp(0.18, -0.08, flipPhase) + Math.sin(ip * Math.PI * 2) * 0.06;
    const inspRotY = lerp(0.66, -0.58, flipPhase) + Math.sin(ip * Math.PI) * 0.1;
    const inspRotZ = lerp(-0.46, 0.48, flipPhase) - Math.sin(clamp((ip - 0.16) / 0.26, 0, 1) * Math.PI) * 0.22;

    px += inspPx * env * ib;
    py += inspPy * env * ib;
    pz += inspPz * env * ib;
    rotX += inspRotX * env * ib;
    rotY += inspRotY * env * ib;
    rotZ += inspRotZ * env * ib;
  }

  const magGroup = gun.userData.magGroup as THREE.Group | undefined;
  const rest = gun.userData.magRestPos as { x: number; y: number; z: number } | undefined;
  const leftArm = gun.userData.leftArmGroup as THREE.Group | undefined;
  const lrest = gun.userData.leftArmRestPos as { x: number; y: number; z: number } | undefined;

  if (magGroup && rest) {
    if (reloading) {
      magGroup.visible = true;
      if (rp < 0.28) {
        const k = clamp(rp / 0.28, 0, 1);
        magGroup.position.set(rest.x, rest.y - 0.42 * k, rest.z - 0.08 * k);
        magGroup.rotation.set(-0.35 * k, 0, 0.12 * k);
      } else if (rp < 0.52) {
        magGroup.visible = false;
      } else if (rp < 0.82) {
        const k = clamp((rp - 0.52) / 0.3, 0, 1);
        const easeK = k * k * (3 - 2 * k);
        magGroup.position.set(rest.x, lerp(-0.55, rest.y, easeK), rest.z - 0.08 * (1 - easeK));
        magGroup.rotation.set(lerp(-0.15, 0, easeK), 0, 0);
        magGroup.visible = true;
      } else {
        const k = clamp((rp - 0.82) / 0.18, 0, 1);
        const bump = Math.sin(k * Math.PI) * 0.02;
        magGroup.position.set(rest.x, rest.y + bump, rest.z);
        magGroup.rotation.set(0, 0, 0);
        magGroup.visible = true;
      }
    } else {
      magGroup.position.set(rest.x, rest.y, rest.z);
      magGroup.rotation.set(0, 0, 0);
      magGroup.visible = true;
    }
  }

  if (leftArm && lrest) {
    if (reloading) {
      leftArm.visible = true;
      if (rp < 0.18) {
        const k = clamp(rp / 0.18, 0, 1);
        leftArm.position.set(lrest.x, lrest.y - 0.12 * k, lrest.z + 0.1 * k);
        leftArm.rotation.set(-0.4 * k, 0.2 * k, 0.1 * k);
      } else if (rp < 0.44) {
        const k = clamp((rp - 0.18) / 0.26, 0, 1);
        leftArm.position.set(lrest.x - 0.04 * k, lrest.y - 0.22 - 0.12 * k, lrest.z + 0.05);
        leftArm.rotation.set(-0.55, 0.25, 0.18);
      } else if (rp < 0.62) {
        const k = clamp((rp - 0.44) / 0.18, 0, 1);
        leftArm.position.set(lerp(lrest.x - 0.04, lrest.x - 0.08, k), lerp(-0.34, -0.42, k), lerp(0.05, 0.12, k));
        leftArm.rotation.set(-0.7, 0.3, 0.22);
      } else if (rp < 0.86) {
        const k = clamp((rp - 0.62) / 0.24, 0, 1);
        const easeK = k * k;
        leftArm.position.set(lerp(lrest.x - 0.08, lrest.x, easeK), lerp(-0.42, lrest.y - 0.02, easeK), lerp(0.12, lrest.z, easeK));
        leftArm.rotation.set(lerp(-0.7, -0.1, easeK), 0, 0);
      } else {
        leftArm.position.set(lrest.x, lrest.y, lrest.z);
        leftArm.rotation.set(0, 0, 0);
      }
    } else if (ib > 0.004) {
      const env = Math.sin(clamp(ip, 0, 1) * Math.PI) * ib;
      leftArm.visible = true;
      leftArm.position.set(lrest.x - 0.03 * env, lrest.y - 0.08 * env, lrest.z + 0.04 * env);
      leftArm.rotation.set(-0.22 * env, 0.12 * env, 0.1 * env);
    } else {
      leftArm.position.set(lrest.x, lrest.y, lrest.z);
      leftArm.rotation.set(0, 0, 0);
      leftArm.visible = true;
    }
  }

  ensureAxeModels();
  const meleeActive = player.meleeT > 0 && !player.deploying && !player.climbing && player.alive;

  gun.position.set(px, py, pz);
  gun.rotation.set(rotX, rotY, rotZ);
  gun.visible =
    !meleeActive &&
    !player.deploying &&
    !player.climbing &&
    !player.thirdPerson &&
    !(def.scope && player.scope > 0.05);

  const axe = player.axeViewModel;
  if (axe) {
    axe.visible = meleeActive && !player.thirdPerson;
    if (axe.visible) {
      const mp = clamp(player.meleeT / Math.max(0.15, player.meleeDur), 0, 1);
      let ax = 0;
      let ay = 0;
      let az = 0;
      let arx = 0;
      let ary = 0;
      let arz = 0;

      if (mp < 0.22) {
        const u = mp / 0.22;
        const e = 1 - (1 - u) * (1 - u);
        ax = lerp(0.24, 0.34, e);
        ay = lerp(-0.34, 0.04, e);
        az = lerp(-0.38, -0.28, e);
        arx = lerp(0.32, 0.48, e);
        ary = lerp(0.18, 0.42, e);
        arz = lerp(-0.22, -0.78, e);
      } else if (mp < 0.56) {
        const u = (mp - 0.22) / 0.34;
        const e = u * u * (3 - 2 * u);
        ax = lerp(0.34, -0.24, e);
        ay = lerp(0.04, -0.17, e);
        az = lerp(-0.28, -0.56, e);
        arx = lerp(0.48, -1.16, e);
        ary = lerp(0.42, -0.56, e);
        arz = lerp(-0.78, 0.94, e);
      } else {
        const u = (mp - 0.56) / 0.44;
        const e = u * u;
        ax = lerp(-0.24, -0.34, e);
        ay = lerp(-0.17, -0.46, e);
        az = lerp(-0.56, -0.32, e);
        arx = lerp(-1.16, -1.42, e);
        ary = lerp(-0.56, -0.25, e);
        arz = lerp(0.94, 1.12, e);
      }

      axe.position.set(ax + player.lookSwayX * 0.6, ay - player.lookSwayY * 0.5, az);
      axe.rotation.set(arx + player.lookSwayY * 0.8, ary - player.lookSwayX, arz, 'YXZ');
    }
  }

  // First-person tactical climb arms reaching up, gripping ledge staggered, pulling down past chest
  const arms = player.climbArms;
  const armL = player.climbArmL;
  const armR = player.climbArmR;
  if (arms && armL && armR) {
    arms.visible = !player.deploying && !player.thirdPerson && player.climbing && player.alive;
    if (arms.visible) {
      const p = clamp(player.climbTime / Math.max(0.25, player.climbDur), 0, 1);
      // Staggered reach-up -> plant & pull down -> release
      const waveL = Math.sin(clamp(p / 0.88, 0, 1) * Math.PI);
      const waveR = Math.sin(clamp((p - 0.1) / 0.88, 0, 1) * Math.PI);
      const pullL = smoothClimbPull(p, 0);
      const pullR = smoothClimbPull(p, 0.11);

      armL.position.set(
        -0.23 - 0.03 * (1 - waveL),
        lerp(-0.34, 0.08, waveL) - pullL * 0.24,
        lerp(-0.14, -0.24, waveL) + pullL * 0.08
      );
      armL.rotation.set(
        lerp(-0.4, 0.42, waveL) - pullL * 0.72,
        -0.18 + waveL * 0.12,
        0.16 - pullL * 0.1
      );

      armR.position.set(
        0.23 + 0.03 * (1 - waveR),
        lerp(-0.34, 0.08, waveR) - pullR * 0.24,
        lerp(-0.14, -0.24, waveR) + pullR * 0.08
      );
      armR.rotation.set(
        lerp(-0.4, 0.42, waveR) - pullR * 0.72,
        0.18 - waveR * 0.12,
        -0.16 + pullR * 0.1
      );
    }
  }
}

function smoothClimbPull(p: number, delay: number): number {
  const t = clamp((p - 0.28 - delay) / 0.54, 0, 1);
  return t * t * (3 - 2 * t);
}
