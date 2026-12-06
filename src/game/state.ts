import type * as THREE from 'three';
import type { MapDef } from './maps';
import type { WeaponDef } from './weapons';

export interface ModeDef {
  id: string;
  name: string;
  ffa: boolean;
  scoreLimit: number;
  time: number;
  survival: boolean;
  gungame?: boolean;
  br?: boolean;
  bots: number;
  desc: string;
}

export interface DiffDef {
  id: string;
  level: number;
  label: string;
  skill: number;
  skillMin: number;
  skillMax: number;
  dmg: number;
  react: number;
  turnSpeed: number;
  fovDot: number;
  aimTrack: number;
  inaccMul: number;
  fireCadenceMul: number;
  burstPauseMul: number;
  tacticalReact: number;
  hearBonus: number;
  desc: string;
}

export const DIFFICULTY: Record<string, DiffDef> = {
  recruit: {
    id: 'recruit',
    level: 1,
    label: 'ROOKIE',
    skill: 0.55,
    skillMin: 0.25,
    skillMax: 0.44,
    dmg: 0.55,
    react: 2.15,
    turnSpeed: 3.1,
    fovDot: 0.34,
    aimTrack: 0.55,
    inaccMul: 1.55,
    fireCadenceMul: 1.45,
    burstPauseMul: 1.75,
    tacticalReact: 0.2,
    hearBonus: 0,
    desc: 'Slow ~650ms reflex, narrow vision, sluggish turn, rarely slides or uses cover.',
  },
  regular: {
    id: 'regular',
    level: 2,
    label: 'REGULAR',
    skill: 0.85,
    skillMin: 0.48,
    skillMax: 0.68,
    dmg: 0.8,
    react: 1.15,
    turnSpeed: 5.2,
    fovDot: 0.16,
    aimTrack: 0.9,
    inaccMul: 1.08,
    fireCadenceMul: 1.15,
    burstPauseMul: 1.1,
    tacticalReact: 0.52,
    hearBonus: 4,
    desc: 'Balanced ~350ms reaction, steady bursts, occasional combat slides & cover.',
  },
  hardened: {
    id: 'hardened',
    level: 3,
    label: 'HARDENED',
    skill: 1.08,
    skillMin: 0.68,
    skillMax: 0.84,
    dmg: 1.0,
    react: 0.62,
    turnSpeed: 7.4,
    fovDot: 0.0,
    aimTrack: 1.25,
    inaccMul: 0.78,
    fireCadenceMul: 0.95,
    burstPauseMul: 0.75,
    tacticalReact: 0.85,
    hearBonus: 8,
    desc: 'Fast ~180ms reflex, quick threat turns, tight bursts, active sliding & cover.',
  },
  veteran: {
    id: 'veteran',
    level: 4,
    label: 'ELITE',
    skill: 1.26,
    skillMin: 0.84,
    skillMax: 0.97,
    dmg: 1.2,
    react: 0.3,
    turnSpeed: 10.5,
    fovDot: -0.18,
    aimTrack: 1.65,
    inaccMul: 0.56,
    fireCadenceMul: 0.82,
    burstPauseMul: 0.48,
    tacticalReact: 1.2,
    hearBonus: 12,
    desc: 'Snap ~85ms reflex, wide peripheral radar, rapid turn-on-hit, relentless slides.',
  },
};

export const MODES: Record<string, ModeDef> = {
  tdm: {
    id: 'tdm',
    name: 'TEAM DEATHMATCH',
    ffa: false,
    scoreLimit: 75,
    time: 480,
    survival: false,
    bots: 11,
    desc: 'You and 5 bots against 6. First team to 75 kills, or the lead when time runs out.',
  },
  dom: {
    id: 'dom',
    name: 'DOMINATION',
    ffa: false,
    scoreLimit: 200,
    time: 600,
    survival: false,
    bots: 11,
    desc: 'Hold flags A, B and C. Each flag you own pays points over time. First to 200.',
  },
  gungame: {
    id: 'gungame',
    name: 'GUN GAME',
    ffa: true,
    scoreLimit: 9999,
    time: 600,
    survival: false,
    gungame: true,
    bots: 7,
    desc: 'Every kill swaps you to the next weapon. First to finish the 10-gun ladder wins.',
  },
  ffa: {
    id: 'ffa',
    name: 'FREE-FOR-ALL',
    ffa: true,
    scoreLimit: 30,
    time: 420,
    survival: false,
    bots: 7,
    desc: '8 combatants, no teams. First to 30 kills wins.',
  },
  survival: {
    id: 'survival',
    name: 'SURVIVAL',
    ffa: true,
    scoreLimit: 9999,
    time: 9999,
    survival: true,
    bots: 8,
    desc: '9 enemies hunt you. You have 3 lives. How long can you last?',
  },
  br: {
    id: 'br',
    name: 'BATTLE ROYALE',
    ffa: true,
    scoreLimit: 1,
    time: 1200,
    survival: false,
    br: true,
    bots: 39,
    desc: 'Last standing wins on 8x-scale battlegrounds. Drop in, loot gear, and outlast the storm.',
  },
};

export interface KillfeedItem {
  killer: string;
  victim: string;
  head: boolean;
  weapon: string;
  t: number;
  killerTeam: number;
  victimTeam: number;
}

export interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  mesh: THREE.Mesh;
  type: 'frag';
  owner: CombatEntity;
  life: number;
}

export interface DomFlag {
  name: string;
  x: number;
  z: number;
  owner: number;
  capTeam: number;
  prog: number;
  cloth: THREE.Mesh;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
}

export interface WeaponSlot {
  def: WeaponDef;
  id: string;
  mag: number;
  reserve: number;
  reloading: boolean;
  reloadT: number;
  reloadMagOutPlayed?: boolean;
  reloadMagInPlayed?: boolean;
}

export interface CombatEntity {
  isPlayer?: boolean;
  isBot?: boolean;
  name: string;
  team: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  hp: number;
  alive: boolean;
  crouching: boolean;
  grounded: boolean;
  kills: number;
  deaths: number;
  level?: number;
  armor?: number;
  lastShotAt?: number;
  climbing?: boolean;
}

export interface BotCharacterAnimState {
  modelRoot: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction>;
  baseKey: string;
  upperKey: string;
  upperActive: boolean;
  shotFlashUntil: number;
  hitFlashUntil: number;
  hitHead: boolean;
  headBone: THREE.Object3D | null;
  neckBone: THREE.Object3D | null;
  clavL: THREE.Object3D | null;
  clavR: THREE.Object3D | null;
  rifleSocket: THREE.Group | null;
  firstPersonMasked: boolean;
}

export interface BotRig {
  upper: THREE.Group;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  rifle: THREE.Group;
  outlines: THREE.Mesh[];
  proceduralGroup?: THREE.Group;
  charAnim?: BotCharacterAnimState | null;
  isHostile?: boolean;
}

export interface BotEntity extends CombatEntity {
  isBot: true;
  id: number;
  skill: number;
  maxHp: number;
  mesh: THREE.Group;
  ring: THREE.Mesh;
  rig: BotRig;
  target: CombatEntity | null;
  lastSeen: THREE.Vector3 | null;
  lastSeenAt: number;
  path: THREE.Vector3[];
  pathIdx: number;
  pathGoal: THREE.Vector3 | null;
  repathAt: number;
  fireCd: number;
  burst: number;
  burstShots: number;
  burstPause: number;
  role: string;
  wdef: WeaponDef;
  mag: number;
  pref: number;
  flanker: boolean;
  flankSide: number;
  objBot: boolean;
  objGoal: THREE.Vector3 | null;
  objUntil: number;
  intelT: number;
  intelGoal: THREE.Vector3 | null;
  intelUntil: number;
  noiseGoal: THREE.Vector3 | null;
  noiseUntil: number;
  patrolPoint: THREE.Vector3 | null;
  patrolUntil: number;
  nades: number;
  nadeCd: number;
  hurtAt: number;
  coverPos: THREE.Vector3 | null;
  coverUntil: number;
  coverCd: number;
  heardT: number;
  reloading: boolean;
  reloadEnd: number;
  reloadDur: number;
  sprinting: boolean;
  sliding: boolean;
  slideTime: number;
  slideCd: number;
  slideDir: THREE.Vector3;
  climbing: boolean;
  climbTime: number;
  climbDur: number;
  climbIsVault: boolean;
  climbNeedCrouch: boolean;
  climbStart: THREE.Vector3;
  climbPeakY: number;
  climbEnd: THREE.Vector3;
  walkPhase: number;
  aimErr: THREE.Vector3;
  aimErrT: number;
  respawnAt: number;
  deathT: number;
  deathDir: number;
  strafeDir: number;
  strafeUntil: number;
  reactionEnd: number;
  lastPos: THREE.Vector3;
  stuckAnchor: THREE.Vector3;
  stuckCheckAt: number;
  stuckFailCount: number;
  stuck: number;
  swarmOffset: number;
  lastShotAt: number;
  lastAttacker: CombatEntity | null;
}

export interface HudBridge {
  onShowHitmarker: (head: boolean, kill: boolean) => void;
  onHurtFlash: () => void;
  onDamageDirection: (attackerPos: THREE.Vector3) => void;
  onCenterMessage: (text: string, sub: string, dur?: number) => void;
  onStreakMessage: (text: string) => void;
  onShowDeath: (killer: string, secs: number) => void;
  onHideDeath: () => void;
  onEndMatch: (playerWon: boolean, reason: string) => void;
  onPauseChanged: (paused: boolean) => void;
  onFeedChanged: () => void;
  onModeHudChanged: () => void;
}

export const noopBridge: HudBridge = {
  onShowHitmarker: () => {},
  onHurtFlash: () => {},
  onDamageDirection: () => {},
  onCenterMessage: () => {},
  onStreakMessage: () => {},
  onShowDeath: () => {},
  onHideDeath: () => {},
  onEndMatch: () => {},
  onPauseChanged: () => {},
  onFeedChanged: () => {},
  onModeHudChanged: () => {},
};

export interface GunshotNoise {
  x: number;
  z: number;
  t: number;
  r: number;
  shooter: CombatEntity | null;
}

export interface BrZoneState {
  active: boolean;
  phase: number;
  shrinking: boolean;
  timer: number;
  phaseDur: number;
  curX: number;
  curZ: number;
  curR: number;
  startX: number;
  startZ: number;
  startR: number;
  nextX: number;
  nextZ: number;
  nextR: number;
  dmg: number;
  totalCombatants: number;
  aliveCount: number;
}

export interface LootPromptState {
  kind: 'weapon' | 'attachment';
  title: string;
  sub: string;
  accent: string;
}

export interface GlobalMatchState {
  scene: THREE.Scene | null;
  camera: THREE.PerspectiveCamera | null;
  targets: CombatEntity[];
  bots: BotEntity[];
  player: CombatEntity | null;
  mode: ModeDef;
  map: MapDef | null;
  scores: [number, number];
  running: boolean;
  paused: boolean;
  matchTime: number;
  killfeed: KillfeedItem[];
  uavUntil: number;
  time: number;
  radarPing: CombatEntity[];
  intel: [ { pos: THREE.Vector3; t: number } | null, { pos: THREE.Vector3; t: number } | null ];
  noise: { pos: THREE.Vector3; t: number; r: number } | null;
  gunshots: GunshotNoise[];
  gunshotCursor: number;
  flags: DomFlag[];
  projectiles: Projectile[];
  zone: BrZoneState;
  lootPrompt: LootPromptState | null;
  diff: DiffDef;
  loadout: {
    mode: string;
    primary: string;
    secondary: string;
    patt: string[];
    map: string;
    diff: string;
  };
  hud: HudBridge;
}

function makeDefaultZone(): BrZoneState {
  return {
    active: false,
    phase: 1,
    shrinking: false,
    timer: 0,
    phaseDur: 32,
    curX: 0,
    curZ: 0,
    curR: 305,
    startX: 0,
    startZ: 0,
    startR: 305,
    nextX: 0,
    nextZ: 0,
    nextR: 195,
    dmg: 4,
    totalCombatants: 40,
    aliveCount: 40,
  };
}

function makeGunshotPool(): GunshotNoise[] {
  return [
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
    { x: 0, z: 0, t: -99, r: 0, shooter: null },
  ];
}

export const G: GlobalMatchState = {
  scene: null,
  camera: null,
  targets: [],
  bots: [],
  player: null,
  mode: MODES.tdm,
  map: null,
  scores: [0, 0],
  running: false,
  paused: false,
  matchTime: 480,
  killfeed: [],
  uavUntil: 0,
  time: 0,
  radarPing: [],
  intel: [null, null],
  noise: null,
  gunshots: makeGunshotPool(),
  gunshotCursor: 0,
  flags: [],
  projectiles: [],
  zone: makeDefaultZone(),
  lootPrompt: null,
  diff: DIFFICULTY.regular,
  loadout: { mode: 'tdm', primary: 'ar', secondary: 'pistol', patt: [], map: 'yard', diff: 'regular' },
  hud: noopBridge,
};

export function emitGunshotNoise(shooter: CombatEntity | null, x: number, z: number, radius: number): void {
  const slot = G.gunshots[G.gunshotCursor % G.gunshots.length];
  G.gunshotCursor = (G.gunshotCursor + 1) % G.gunshots.length;
  slot.x = x;
  slot.z = z;
  slot.t = G.time;
  slot.r = radius;
  slot.shooter = shooter;
}

export function resetGunshots(): void {
  G.gunshotCursor = 0;
  for (let i = 0; i < G.gunshots.length; i++) {
    const s = G.gunshots[i];
    s.t = -99;
    s.r = 0;
    s.shooter = null;
  }
}

export function isEnemy(a: CombatEntity | null, b: CombatEntity | null): boolean {
  if (!a || !b || a === b) return false;
  if (G.mode.ffa) return true;
  return a.team !== b.team;
}

export function addTeamScore(team: number, n: number): void {
  G.scores[team] = (G.scores[team] || 0) + n;
}

export function shareTeamIntel(team: number, pos: THREE.Vector3): void {
  if (G.mode.ffa || (team !== 0 && team !== 1)) return;
  const slot = G.intel[team];
  if (!slot) G.intel[team] = { pos: pos.clone(), t: G.time };
  else {
    slot.pos.copy(pos);
    slot.t = G.time;
  }
}
