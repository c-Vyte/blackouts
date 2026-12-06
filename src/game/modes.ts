import * as THREE from 'three';
import { Audio2, clamp, lerp, rand, SCRATCH, TEAM, TEAM_COLOR, V3 } from './core';
import { damageBot, NAV, navCellCenter, navIndex } from './entities';
import { attachViewModel, damagePlayerDirectStorm, makeSlot, player } from './player';
import { addTeamScore, type CombatEntity, type DomFlag, G } from './state';
import { WEAPONS } from './weapons';

const DOM_RADIUS = 6.5;
const DOM_COLORS = { none: 0xb8bfc4, 0: TEAM_COLOR[0], 1: TEAM_COLOR[1] };
let domRoot: THREE.Group | null = null;
let domTick = 0;

/* ============ BATTLE ROYALE ZONE ============ */
const BR_PHASES = [
  { hold: 32, shrink: 28, ratio: 0.64, dmg: 4 },
  { hold: 24, shrink: 22, ratio: 0.38, dmg: 7 },
  { hold: 18, shrink: 18, ratio: 0.2, dmg: 12 },
  { hold: 14, shrink: 15, ratio: 0.09, dmg: 18 },
  { hold: 10, shrink: 14, ratio: 0.0, dmg: 26 },
];

let stormRoot: THREE.Group | null = null;
let stormWallMesh: THREE.Mesh | null = null;
let stormFloorMesh: THREE.Mesh | null = null;
let stormTickAcc = 0;
let brFinalX = 0;
let brFinalZ = 0;

export function disposeBrZone(): void {
  if (stormRoot) {
    if (stormRoot.parent) stormRoot.parent.remove(stormRoot);
    stormRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
    stormRoot = null;
    stormWallMesh = null;
    stormFloorMesh = null;
  }
  G.zone.active = false;
  stormTickAcc = 0;
}

function setNextZoneTarget(phaseIdx: number, baseHalf: number): void {
  const ph = BR_PHASES[Math.min(phaseIdx, BR_PHASES.length - 1)];
  const z = G.zone;
  z.phase = phaseIdx + 1;
  z.shrinking = false;
  z.phaseDur = ph.hold;
  z.timer = ph.hold;
  z.dmg = ph.dmg;
  z.startX = z.curX;
  z.startZ = z.curZ;
  z.startR = z.curR;
  z.nextR = baseHalf * ph.ratio;
  const t = phaseIdx === 0 ? 0.35 : phaseIdx === 1 ? 0.55 : phaseIdx === 2 ? 0.8 : 1.0;
  z.nextX = lerp(z.curX, brFinalX, t);
  z.nextZ = lerp(z.curZ, brFinalZ, t);
}

function initBrZone(): void {
  disposeBrZone();
  if (!G.scene || !G.map) return;

  const half = G.map.size / 2;
  const spot = findFreeSpot(rand(-half * 0.32, half * 0.32), rand(-half * 0.32, half * 0.32));
  brFinalX = spot.x;
  brFinalZ = spot.z;

  const z = G.zone;
  z.active = true;
  z.curX = 0;
  z.curZ = 0;
  z.curR = half * 0.98;
  z.totalCombatants = 1 + G.bots.length;
  z.aliveCount = z.totalCombatants;
  setNextZoneTarget(0, half);

  stormRoot = new THREE.Group();
  stormWallMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 180, 64, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x2cbdff,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stormWallMesh.position.y = 90;

  stormFloorMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.988, 1.004, 64),
    new THREE.MeshBasicMaterial({
      color: 0x72dcff,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  stormFloorMesh.rotation.x = -Math.PI / 2;
  stormFloorMesh.position.y = 0.08;

  stormRoot.add(stormWallMesh, stormFloorMesh);
  stormRoot.position.set(z.curX, 0, z.curZ);
  stormWallMesh.scale.set(z.curR, 1, z.curR);
  stormFloorMesh.scale.set(z.curR, z.curR, 1);
  G.scene.add(stormRoot);
}

function updateBrZone(dt: number): void {
  const z = G.zone;
  if (!z.active || !G.map) return;
  const half = G.map.size / 2;

  // Count alive combatants & check win/loss immediately
  let aliveBots = 0;
  for (let i = 0; i < G.bots.length; i++) {
    if (G.bots[i].alive) aliveBots++;
  }
  z.aliveCount = (player.alive ? 1 : 0) + aliveBots;

  if (!player.alive) {
    const place = Math.max(2, aliveBots + 1);
    G.hud.onEndMatch(false, `Placed #${place} of ${z.totalCombatants} · Eliminated by ${player.killerName || 'ENEMY'}`);
    return;
  }
  if (aliveBots === 0) {
    G.hud.onEndMatch(true, `VICTORY ROYALE — #1 of ${z.totalCombatants} (${player.kills} eliminations)`);
    return;
  }

  // Advance zone hold / shrink cycle
  const ph = BR_PHASES[Math.min(z.phase - 1, BR_PHASES.length - 1)];
  z.timer -= dt;
  if (!z.shrinking) {
    if (z.timer <= 0) {
      z.shrinking = true;
      z.startX = z.curX;
      z.startZ = z.curZ;
      z.startR = z.curR;
      z.phaseDur = ph.shrink;
      z.timer = ph.shrink;
      G.hud.onCenterMessage(`ZONE ${z.phase} CLOSING`, 'Move inside the safe circle', 2.0);
      Audio2.uav();
    }
  } else {
    const prog = clamp(1 - z.timer / Math.max(0.1, z.phaseDur), 0, 1);
    z.curX = lerp(z.startX, z.nextX, prog);
    z.curZ = lerp(z.startZ, z.nextZ, prog);
    z.curR = lerp(z.startR, z.nextR, prog);
    if (z.timer <= 0) {
      z.curX = z.nextX;
      z.curZ = z.nextZ;
      z.curR = z.nextR;
      if (z.phase < BR_PHASES.length) {
        setNextZoneTarget(z.phase, half);
      } else {
        z.shrinking = false;
        z.timer = 999;
      }
    }
  }

  if (stormRoot && stormWallMesh && stormFloorMesh) {
    const r = Math.max(0.5, z.curR);
    stormRoot.position.set(z.curX, 0, z.curZ);
    stormWallMesh.scale.set(r, 1, r);
    stormFloorMesh.scale.set(r, r, 1);
  }

  // Storm damage tick (every 0.75s so hits feel punchy without audio/flash spam)
  stormTickAcc += dt;
  if (stormTickAcc >= 0.75) {
    const tickDmg = z.dmg * stormTickAcc;
    stormTickAcc = 0;
    if (player.alive && !player.deploying) {
      const dp = Math.hypot(player.pos.x - z.curX, player.pos.z - z.curZ);
      if (dp > z.curR) {
        damagePlayerDirectStorm(tickDmg);
      }
    }
    for (let i = 0; i < G.bots.length; i++) {
      const b = G.bots[i];
      if (!b.alive) continue;
      const db = Math.hypot(b.pos.x - z.curX, b.pos.z - z.curZ);
      if (db > z.curR) {
        damageBot(b, tickDmg, false, null, 'THE STORM');
      }
    }
  }
}

export function findFreeSpot(x: number, z: number): THREE.Vector3 {
  for (let r = 0; r < 14; r++) {
    for (let a = 0; a < (r === 0 ? 1 : 12); a++) {
      const px = x + Math.cos((a / 12) * 6.283) * r * 2;
      const pz = z + Math.sin((a / 12) * 6.283) * r * 2;
      const i = navIndex(px, pz);
      if (i >= 0 && !NAV_BLOCKED(i)) {
        let ok = true;
        for (const [ox, oz] of [
          [2, 0],
          [-2, 0],
          [0, 2],
          [0, -2],
        ]) {
          const j = navIndex(px + ox, pz + oz);
          if (j < 0 || NAV_BLOCKED(j)) {
            ok = false;
            break;
          }
        }
        if (ok) return navCellCenter(i);
      }
    }
  }
  return new V3(x, 0, z);
}

function NAV_BLOCKED(i: number): boolean {
  return !!NAV.blocked[i];
}

export function disposeDomination(): void {
  if (domRoot) {
    if (domRoot.parent) domRoot.parent.remove(domRoot);
    domRoot.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
    domRoot = null;
  }
  G.flags = [];
}

function initDomination(): void {
  disposeDomination();
  if (!G.scene || !G.map) return;
  domRoot = new THREE.Group();
  G.scene.add(domRoot);
  domTick = 0;

  const pts = G.map.flags;
  const flags: DomFlag[] = [];
  for (let i = 0; i < pts.length; i++) {
    const c = findFreeSpot(pts[i][0], pts[i][1]);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 5.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xcfd4d8 })
    );
    pole.position.set(c.x, 2.6, c.z);

    const cloth = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.9, 0.05),
      new THREE.MeshBasicMaterial({ color: DOM_COLORS.none, side: THREE.DoubleSide })
    );
    cloth.position.set(c.x + 0.85, 4.6, c.z);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(DOM_RADIUS - 0.3, DOM_RADIUS, 28),
      new THREE.MeshBasicMaterial({
        color: DOM_COLORS.none,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(c.x, 0.06, c.z);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 32, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: DOM_COLORS.none,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    beam.position.set(c.x, 16, c.z);

    domRoot.add(pole, cloth, ring, beam);
    flags.push({
      name: 'ABC'[i],
      x: c.x,
      z: c.z,
      owner: -1,
      capTeam: -1,
      prog: 0,
      cloth,
      ring,
      beam,
    });
  }
  G.flags = flags;
  G.hud.onModeHudChanged();
}

function domPresence(f: DomFlag): [number, number] {
  let blue = 0;
  let red = 0;
  for (let i = 0; i < G.targets.length; i++) {
    const e = G.targets[i];
    if (!e.alive) continue;
    if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) > DOM_RADIUS || Math.abs(e.pos.y) > 3.5) continue;
    if (e.team === TEAM.BLUE) blue++;
    else red++;
  }
  return [blue, red];
}

function updateDomination(dt: number): void {
  const flags = G.flags;
  if (!flags.length) return;

  for (let i = 0; i < flags.length; i++) {
    const f = flags[i];
    const pr = domPresence(f);
    const present = pr[0] > 0 && pr[1] > 0 ? -1 : pr[0] > 0 ? 0 : pr[1] > 0 ? 1 : -1;
    const n = present === 0 ? pr[0] : present === 1 ? pr[1] : 0;

    if (present >= 0) {
      if (f.owner === present && f.capTeam < 0) {
        f.prog = 1;
      } else if (f.capTeam !== present) {
        f.prog -= 0.35 * dt;
        if (f.prog <= 0) {
          f.prog = 0;
          f.capTeam = present;
        }
      } else {
        f.prog += 0.2 * dt * (1 + 0.4 * (Math.min(n, 4) - 1));
        if (f.prog >= 1) {
          f.prog = 1;
          const prev = f.owner;
          f.owner = present;
          f.capTeam = -1;
          if (present === player.team) G.hud.onCenterMessage('FLAG ' + f.name + ' CAPTURED', 'Your team holds it', 1.5);
          else if (prev === player.team) G.hud.onCenterMessage('FLAG ' + f.name + ' LOST', 'Take it back', 1.5);
          Audio2.uav();
        }
      }
    } else if (f.capTeam >= 0 && f.owner >= 0 && f.capTeam !== f.owner) {
      f.prog = Math.max(0, f.prog - 0.1 * dt);
      if (f.prog <= 0) f.capTeam = -1;
    }

    const showTeam = f.capTeam >= 0 ? f.capTeam : f.owner;
    const col = showTeam >= 0 ? TEAM_COLOR[showTeam] : DOM_COLORS.none;
    (f.cloth.material as THREE.MeshBasicMaterial).color.setHex(col);
    (f.ring.material as THREE.MeshBasicMaterial).color.setHex(col);
    (f.beam.material as THREE.MeshBasicMaterial).color.setHex(col);
    f.cloth.position.y = 4.6 - (f.owner >= 0 && f.capTeam < 0 ? 0 : (1 - f.prog) * 1.2);
  }

  domTick += dt;
  if (domTick >= 2.5) {
    domTick = 0;
    for (let i = 0; i < flags.length; i++) {
      if (flags[i].owner >= 0) addTeamScore(flags[i].owner, 1);
    }
  }
}

/* ============ GUN GAME ============ */
export const GUN_LADDER = [
  'pistol',
  'tacpistol',
  'revolver',
  'shotgun',
  'pp2000',
  'smg',
  'honeybadger',
  'burst',
  'aug',
  'zastava',
  'ar',
  'lmg',
  'sks',
  'dmr',
  'tabuk',
  'sniper',
  'vks',
] as const;

function gunGameEquip(e: CombatEntity): void {
  const id = GUN_LADDER[Math.min(e.level || 0, GUN_LADDER.length - 1)];
  if (e.isPlayer) {
    player.slots = [makeSlot(id)];
    player.slotIdx = 0;
    player.burstLeft = 0;
    player.reloading = false;
    attachViewModel();
  } else {
    const bot = e as CombatEntity & { wdef: (typeof WEAPONS)[string]; mag: number; reloading: boolean };
    bot.wdef = WEAPONS[id];
    bot.mag = bot.wdef.mag;
    bot.reloading = false;
  }
}

function gunGameInit(): void {
  player.level = 0;
  for (const b of G.bots) {
    b.level = 0;
    gunGameEquip(b);
  }
  gunGameEquip(player);
  G.hud.onModeHudChanged();
}

export function gunGameLeader() {
  let best = null;
  for (const b of G.bots) {
    if (!best || (b.level || 0) > (best.level || 0)) best = b;
  }
  return best;
}

export function registerKill(attacker: CombatEntity, victim: CombatEntity): void {
  if (!G.mode || !G.mode.gungame || !attacker || attacker === victim) return;
  attacker.level = (attacker.level || 0) + 1;
  if (attacker.level >= GUN_LADDER.length) {
    G.hud.onEndMatch(!!attacker.isPlayer, attacker.name + ' finished the weapon ladder');
    return;
  }
  gunGameEquip(attacker);
  if (attacker.isPlayer) {
    G.hud.onCenterMessage('LEVEL ' + (attacker.level + 1), WEAPONS[GUN_LADDER[attacker.level]].name, 1.2);
    Audio2.uav();
  }
  G.hud.onModeHudChanged();
}

export function modeStart(): void {
  disposeDomination();
  disposeBrZone();
  G.intel = [null, null];
  G.noise = null;
  if (G.mode.id === 'dom') initDomination();
  if (G.mode.br) initBrZone();
  if (G.mode.gungame) gunGameInit();
  else G.hud.onModeHudChanged();
}

export function modeUpdate(dt: number): void {
  if (G.mode.id === 'dom') updateDomination(dt);
  if (G.mode.br) updateBrZone(dt);
}

export function modeEnd(): void {
  disposeDomination();
  disposeBrZone();
  G.hud.onModeHudChanged();
}

export function projectFlagScreenPos(
  f: DomFlag,
  cam: THREE.PerspectiveCamera,
  w: number,
  h: number
): { visible: boolean; x: number; y: number } {
  const v = SCRATCH.v9.set(f.x, 6.2, f.z).project(cam);
  if (v.z < 1 && v.z > -1) {
    return {
      visible: true,
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
    };
  }
  return { visible: false, x: 0, y: 0 };
}
