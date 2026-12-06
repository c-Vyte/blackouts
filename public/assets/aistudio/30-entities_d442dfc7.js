
/* ------------------------------------------------------------
   NAVIGATION GRID + A*
   ------------------------------------------------------------ */
const NAV = { cell: 2, min: 0, size: 0, blocked: null };

function buildNav() {
  const half = WORLD_SIZE / 2;
  NAV.cell = 2;
  NAV.min = -half;
  NAV.size = Math.floor(WORLD_SIZE / NAV.cell);
  NAV.blocked = new Uint8Array(NAV.size * NAV.size);
  for (let gz = 0; gz < NAV.size; gz++) {
    for (let gx = 0; gx < NAV.size; gx++) {
      const x = NAV.min + (gx + 0.5) * NAV.cell;
      const z = NAV.min + (gz + 0.5) * NAV.cell;
      let blocked = false;
      for (let i = 0; i < COLLIDERS.length; i++) {
        const c = COLLIDERS[i];
        if (c.max.y < 0.75) continue;            // walkable over
        if (c.min.y > 1.9) continue;             // overhead
        if (x + 0.8 > c.min.x && x - 0.8 < c.max.x && z + 0.8 > c.min.z && z - 0.8 < c.max.z) { blocked = true; break; }
      }
      NAV.blocked[gz * NAV.size + gx] = blocked ? 1 : 0;
    }
  }
}

function navIndex(x, z) {
  const gx = Math.floor((x - NAV.min) / NAV.cell);
  const gz = Math.floor((z - NAV.min) / NAV.cell);
  if (gx < 0 || gz < 0 || gx >= NAV.size || gz >= NAV.size) return -1;
  return gz * NAV.size + gx;
}
function navCellCenter(i) {
  const gx = i % NAV.size, gz = Math.floor(i / NAV.size);
  return new V3(NAV.min + (gx + 0.5) * NAV.cell, 0, NAV.min + (gz + 0.5) * NAV.cell);
}

function findPath(from, to) {
  const start = navIndex(from.x, from.z);
  let goal = navIndex(to.x, to.z);
  if (start < 0) return [];
  if (goal < 0 || NAV.blocked[goal]) {
    // find nearest open cell around goal
    let best = -1, bd = 1e9;
    const g0 = navIndex(to.x, to.z);
    if (g0 < 0) return [];
    const gx0 = g0 % NAV.size, gz0 = Math.floor(g0 / NAV.size);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const gx = gx0 + dx, gz = gz0 + dz;
      if (gx < 0 || gz < 0 || gx >= NAV.size || gz >= NAV.size) continue;
      const i = gz * NAV.size + gx;
      if (NAV.blocked[i]) continue;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return [];
    goal = best;
  }
  if (start === goal) return [navCellCenter(goal)];

  const N = NAV.size * NAV.size;
  const gScore = new Float32Array(N).fill(Infinity);
  const fScore = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const open = [start];
  const inOpen = new Uint8Array(N);
  inOpen[start] = 1;
  gScore[start] = 0;
  const gxT = goal % NAV.size, gzT = Math.floor(goal / NAV.size);
  const h = i => {
    const dx = Math.abs(i % NAV.size - gxT), dz = Math.abs(Math.floor(i / NAV.size) - gzT);
    return (dx + dz) + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };
  fScore[start] = h(start);
  let iter = 0;
  while (open.length && iter++ < 6000) {
    // pick lowest f (linear; grid is small)
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (fScore[open[i]] < fScore[open[bi]]) bi = i;
    const cur = open.splice(bi, 1)[0];
    inOpen[cur] = 0;
    if (cur === goal) {
      const path = [];
      let c = cur;
      while (c !== -1) { path.push(navCellCenter(c)); c = came[c]; }
      path.reverse();
      return smoothPath(path);
    }
    const cx = cur % NAV.size, cz = Math.floor(cur / NAV.size);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const nx = cx + dx, nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= NAV.size || nz >= NAV.size) continue;
      const ni = nz * NAV.size + nx;
      if (NAV.blocked[ni]) continue;
      if (dx && dz && (NAV.blocked[cz * NAV.size + nx] || NAV.blocked[nz * NAV.size + cx])) continue;
      const step = (dx && dz) ? Math.SQRT2 : 1;
      const ng = gScore[cur] + step;
      if (ng < gScore[ni]) {
        came[ni] = cur;
        gScore[ni] = ng;
        fScore[ni] = ng + h(ni);
        if (!inOpen[ni]) { open.push(ni); inOpen[ni] = 1; }
      }
    }
  }
  return [];
}

function smoothPath(path) {
  if (path.length < 3) return path;
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let j = path.length - 1;
    for (; j > i + 1; j--) {
      if (hasLOS(new V3(path[i].x, 1.1, path[i].z), new V3(path[j].x, 1.1, path[j].z))) break;
    }
    out.push(path[j]);
    i = j;
  }
  return out;
}

/* ------------------------------------------------------------
   MOVEMENT / COLLISION
   ------------------------------------------------------------ */
function overlaps3D(c, x, y, z, r, h) {
  return (x + r > c.min.x && x - r < c.max.x &&
          z + r > c.min.z && z - r < c.max.z &&
          y + h > c.min.y + 0.03 && y < c.max.y - 0.03);
}

function moveEntity(ent, dt, radius, height) {
  const pos = ent.pos, vel = ent.vel;
  const half = WORLD_SIZE / 2 - radius - 0.1;

  // horizontal, axis separated (gives wall sliding)
  for (const axis of ['x', 'z']) {
    const delta = vel[axis] * dt;
    if (delta === 0) continue;
    const old = pos[axis];
    pos[axis] += delta;
    let stepped = false;
    for (let i = 0; i < COLLIDERS.length; i++) {
      const c = COLLIDERS[i];
      if (!overlaps3D(c, pos.x, pos.y, pos.z, radius, height)) continue;
      // step up small ledges when grounded
      const ledge = c.max.y - pos.y;
      if (ent.grounded && ledge > 0 && ledge <= CFG.stepHeight && pos.y + height > c.max.y + 0.05) {
        pos.y = c.max.y + 0.001;
        stepped = true;
        continue;
      }
      pos[axis] = old;
      vel[axis] = 0;
      break;
    }
    if (stepped) { /* keep moving */ }
  }

  // vertical
  vel.y += CFG.gravity * dt;
  pos.y += vel.y * dt;
  const ground = groundHeightAt(pos.x, pos.z, pos.y, radius);
  if (pos.y <= ground) {
    pos.y = ground;
    if (vel.y < 0) vel.y = 0;
    ent.grounded = true;
  } else {
    ent.grounded = false;
  }
  // ceiling
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (vel.y > 0 && overlaps3D(c, pos.x, pos.y, pos.z, radius, height)) {
      if (pos.y + height > c.min.y && pos.y < c.min.y) {
        pos.y = c.min.y - height - 0.01;
        vel.y = 0;
      }
    }
  }
  pos.x = clamp(pos.x, -half, half);
  pos.z = clamp(pos.z, -half, half);
  if (pos.y < -5) { pos.y = 0; vel.set(0, 0, 0); }
}

/* ------------------------------------------------------------
   RAY vs SPHERE
   ------------------------------------------------------------ */
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const ex = ox - cx, ey = oy - cy, ez = oz - cz;
  const b = 2 * (ex * dx + ey * dy + ez * dz);
  const c = ex * ex + ey * ey + ez * ez - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return Infinity;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) / 2, t2 = (-b + sq) / 2;
  if (t1 > 0.02) return t1;
  if (t2 > 0.02) return t2;
  return Infinity;
}

function entitySpheres(ent) {
  const scale = ent.crouching ? 0.78 : 1;
  return [
    { y: 1.63 * scale, r: 0.19, head: true },
    { y: 1.36 * scale, r: 0.33, head: false },
    { y: 1.02 * scale, r: 0.32, head: false },
    { y: 0.6 * scale, r: 0.29, head: false }
  ];
}

/* returns nearest hit among entities + world */
function traceShot(origin, dir, maxDist, shooter) {
  let best = { type: 'none', dist: maxDist, point: null };
  const w = traceWorld(origin, dir, maxDist);
  if (w.hit) best = { type: 'world', dist: w.dist, normal: w.normal, point: origin.clone().addScaledVector(dir, w.dist) };

  const targets = G.targets;
  for (let i = 0; i < targets.length; i++) {
    const e = targets[i];
    if (e === shooter || !e.alive) continue;
    if (!isEnemy(shooter, e)) continue;
    const sph = entitySpheres(e);
    for (let s = 0; s < sph.length; s++) {
      const t = raySphere(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z,
        e.pos.x, e.pos.y + sph[s].y, e.pos.z, sph[s].r);
      if (t < best.dist) {
        best = { type: 'entity', dist: t, entity: e, head: sph[s].head, point: origin.clone().addScaledVector(dir, t) };
      }
    }
  }
  if (best.type !== 'none' && !best.point) best.point = origin.clone().addScaledVector(dir, best.dist);
  return best;
}

/* ------------------------------------------------------------
   GLOBAL MATCH STATE (filled in by main)
   ------------------------------------------------------------ */
const G = {
  targets: [],        // player + bots
  bots: [],
  mode: { id: 'tdm', name: 'TEAM DEATHMATCH', ffa: false, scoreLimit: 75, time: 480, survival: false },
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
  flags: [],
  diff: { label: 'REGULAR', skill: 1, dmg: 1, react: 1 }
};

function isEnemy(a, b) {
  if (!a || !b) return false;
  if (a === b) return false;
  if (G.mode.ffa) return true;
  return a.team !== b.team;
}

/* ------------------------------------------------------------
   BOT
   ------------------------------------------------------------ */
const BOT_NAMES = ['VIPER', 'HAVOC', 'ROOK', 'SPECTER', 'TALON', 'JACKAL', 'REAPER', 'NOMAD', 'GHOST', 'SABER',
  'CINDER', 'ONYX', 'WRENCH', 'KESTREL', 'MAVERICK', 'SABLE', 'HUNTER', 'BOLT', 'DIESEL', 'ZERO'];

let botIdCounter = 1;

// bot archetypes: what they carry and how they like to fight
const BOT_ROLES = {
  rifleman: { weps: ['ar', 'burst'],    pref: [10, 18], flank: 0.15, nades: 1, weight: 4 },
  rusher:   { weps: ['smg', 'shotgun'], pref: [4, 9],   flank: 0.55, nades: 1, weight: 3 },
  marksman: { weps: ['dmr', 'sniper'],  pref: [26, 42], flank: 0.0,  nades: 0, weight: 1.6 },
  support:  { weps: ['lmg', 'ar'],      pref: [14, 24], flank: 0.1,  nades: 2, weight: 2 }
};
function pickBotRole() {
  const names = Object.keys(BOT_ROLES);
  let total = 0; for (const n of names) total += BOT_ROLES[n].weight;
  let r = Math.random() * total;
  for (const n of names) { r -= BOT_ROLES[n].weight; if (r <= 0) return n; }
  return 'rifleman';
}

function buildBotMesh(team) {
  const g = new THREE.Group();
  const col = TEAM_COLOR[team] || 0xff5a48;
  const dark = team === TEAM.BLUE ? 0x1d3a55 : 0x4a1d1b;
  const skin = new THREE.MeshStandardMaterial({ color: 0xb5825e, roughness: 0.85 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x2f333a, roughness: 0.9 });
  const vest = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.75, emissive: col, emissiveIntensity: 0.16 });
  const gear = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.1, roughness: 0.4 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.3), suit);
  torso.position.y = 1.25; g.add(torso);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.4, 0.34), vest);
  chest.position.set(0, 1.3, 0.01); g.add(chest);
  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.28), gear);
  shoulders.position.y = 1.52; g.add(shoulders);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), skin);
  head.position.y = 1.66; g.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10, 0, 6.28, 0, 1.5), gear);
  helmet.position.y = 1.68; g.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.03), glow);
  visor.position.set(0, 1.65, 0.17); g.add(visor);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), suit);
  armL.position.set(-0.32, 1.24, 0.02); armL.rotation.x = -0.45; g.add(armL);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.14), suit);
  armR.position.set(0.32, 1.24, 0.02); armR.rotation.x = -0.45; g.add(armR);

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.82, 0.18), gear);
  legL.position.set(-0.14, 0.43, 0); g.add(legL);
  const legR = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.82, 0.18), gear);
  legR.position.set(0.14, 0.43, 0); g.add(legR);

  // rifle in hands
  const rifle = new THREE.Group();
  const rb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.72), gear);
  rifle.add(rb);
  const rm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.1), gear);
  rm.position.set(0, -0.13, -0.1); rifle.add(rm);
  rifle.position.set(0.24, 1.28, 0.42);
  rifle.rotation.x = 0.05;
  g.add(rifle);

  // team ring on ground
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 18), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  g.userData.parts = { head, helmet, torso, chest, legL, legR, armL, armR, ring, rifle, visor };
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createBot(team, skill, roleName) {
  const mesh = buildBotMesh(team);
  roleName = roleName || pickBotRole();
  const role = BOT_ROLES[roleName];
  const wdef = WEAPONS[pick(role.weps)];
  const spawn = pickSpawnPoint(team);
  const bot = {
    id: botIdCounter++,
    isBot: true,
    name: BOT_NAMES[(botIdCounter * 3) % BOT_NAMES.length] + (botIdCounter > BOT_NAMES.length ? '_' + botIdCounter : ''),
    team,
    skill: skill === undefined ? rand(0.42, 0.86) : skill,
    pos: spawn.clone(),
    vel: new V3(),
    yaw: rand(0, 6.28),
    hp: CFG.botHp,
    maxHp: CFG.botHp,
    alive: true,
    mesh,
    grounded: false,
    crouching: false,
    target: null,
    lastSeen: null,
    lastSeenAt: 0,
    path: [],
    pathIdx: 0,
    repathAt: 0,
    fireCd: 0,
    burst: 0,
    burstPause: 0,
    role: roleName,
    wdef,
    mag: wdef.mag,
    pref: rand(role.pref[0], role.pref[1]),
    flanker: Math.random() < role.flank,
    flankSide: Math.random() < 0.5 ? -1 : 1,
    objBot: Math.random() < 0.7,
    nades: role.nades,
    nadeCd: G.time + rand(3, 9),
    hurtAt: -99,
    coverPos: null, coverUntil: 0, coverCd: 0,
    heardT: -1,
    reloading: false,
    reloadEnd: 0,
    aimErr: new V3(),
    aimErrT: 0,
    respawnAt: 0,
    strafeDir: Math.random() < 0.5 ? -1 : 1,
    strafeUntil: 0,
    reactionEnd: 0,
    deathT: 0,
    muzzleWorld: new V3(),
    kills: 0,
    deaths: 0,
    walkPhase: 0,
    lastPos: spawn.clone(),
    swarmOffset: rand(-3, 3)
  };
  // visual hint of the weapon class
  const rf = mesh.userData.parts.rifle;
  rf.scale.z = roleName === 'marksman' ? 1.4 : roleName === 'rusher' ? 0.7 : roleName === 'support' ? 1.15 : 1;
  bot.mesh.position.copy(bot.pos);
  return bot;
}

function pickSpawnPoint(team) {
  const half = WORLD_SIZE / 2 - 6;
  let best = null, bestScore = -1e9;
  for (let attempt = 0; attempt < 26; attempt++) {
    const x = rand(-half, half), z = rand(-half, half);
    const i = navIndex(x, z);
    if (i < 0 || NAV.blocked[i]) continue;
    let score = 0;
    for (const e of G.targets) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - x, e.pos.z - z);
      if (isEnemy({ team }, e)) score += Math.min(d, 45);
      else score += Math.min(d, 20) * 0.15;
    }
    if (G.mode && G.mode.id === 'dom') score += (team === TEAM.BLUE ? z : -z) * 0.7;
    if (score > bestScore) { bestScore = score; best = new V3(x, 0, z); }
  }
  return best || new V3(rand(-half, half), 0, rand(-half, half));
}

function respawnBot(bot) {
  const sp = pickSpawnPoint(bot.team);
  bot.pos.copy(sp);
  bot.pos.y = 0;
  bot.vel.set(0, 0, 0);
  bot.hp = CFG.botHp;
  bot.alive = true;
  bot.mag = bot.wdef.mag;
  bot.nades = BOT_ROLES[bot.role].nades;
  bot.nadeCd = G.time + rand(4, 10);
  bot.coverPos = null; bot.coverUntil = 0;
  bot.hurtAt = -99;
  bot.reloading = false;
  bot.path = [];
  bot.target = null;
  bot.lastSeen = null;
  bot.deathT = 0;
  bot.mesh.rotation.set(0, bot.yaw, 0);
  bot.mesh.position.copy(bot.pos);
  bot.mesh.visible = true;
  bot.mesh.traverse(o => { if (o.isMesh) o.material.opacity !== undefined && (o.material.transparent = false); });
  if (bot.mesh.userData.parts) {
    bot.mesh.userData.parts.ring.visible = true;
  }
}

function damageBot(bot, amount, isHead, attacker, weaponName) {
  if (!bot.alive) return;
  bot.hp -= amount;
  bot.hurtAt = G.time;
  FX.blood(new V3(bot.pos.x, bot.pos.y + (isHead ? 1.62 : 1.2), bot.pos.z), attacker && attacker.pos ? new V3(bot.pos.x - attacker.pos.x, 0, bot.pos.z - attacker.pos.z).normalize() : null);
  if (attacker && attacker.isPlayer) {
    showHitmarker(isHead, bot.hp <= 0);
    Audio2.hitmark();
  }
  // flinch
  bot.aimErrT = 0.35;
  if (bot.hp <= 0) {
    bot.alive = false;
    bot.deathT = 0;
    bot.deaths++;
    G.killfeed.push({
      killer: attacker ? attacker.name : 'WORLD',
      victim: bot.name,
      head: !!isHead,
      weapon: weaponName || 'VK-4',
      t: 6,
      killerTeam: attacker ? attacker.team : 0,
      victimTeam: bot.team
    });
    if (attacker) {
      attacker.kills = (attacker.kills || 0) + 1;
      if (attacker.isPlayer) {
        onPlayerKill(bot, isHead);
      } else {
        addTeamScore(attacker.team, 1);
        updateScoreboard();
      }
    }
    if (attacker) registerKill(attacker, bot, weaponName);
    bot.respawnAt = G.time + CFG.respawnTime;
    Audio2.kill();
    if (isHead && attacker && attacker.isPlayer) Audio2.headshot();
  }
}

// shared path follower: returns the direction toward the next waypoint (or null)
function botPathStep(bot, goal) {
  if (bot.repathAt < G.time || !bot.path.length || bot.pathGoal !== goal) {
    bot.path = findPath(bot.pos, goal);
    bot.pathIdx = 0;
    bot.pathGoal = goal;
    bot.repathAt = G.time + rand(0.5, 1.2);
  }
  const wp = bot.path[bot.pathIdx];
  if (!wp) return null;
  const dx = wp.x - bot.pos.x, dz = wp.z - bot.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 1.1) { bot.pathIdx++; return null; }
  return { x: dx / d, z: dz / d, dx, dz };
}

// find a nearby spot the threat can't see
function findCover(bot, threat) {
  const eye = new V3(threat.x, threat.y + 1.5, threat.z);
  let best = null, bestD = 1e9;
  for (let k = 0; k < 22; k++) {
    const a = Math.random() * 6.283, r = rand(3, 13);
    const x = bot.pos.x + Math.cos(a) * r, z = bot.pos.z + Math.sin(a) * r;
    const ni = navIndex(x, z);
    if (ni < 0 || NAV.blocked[ni]) continue;
    const c = navCellCenter(ni);
    if (hasLOS(eye, new V3(c.x, 1.0, c.z))) continue;
    const d = Math.hypot(c.x - bot.pos.x, c.z - bot.pos.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function freeNavPoint(x, z) {
  const ni = navIndex(x, z);
  if (ni >= 0 && !NAV.blocked[ni]) return new V3(x, 0, z);
  return null;
}

function botThrowNade(bot, target) {
  bot.nades--;
  bot.nadeCd = G.time + rand(10, 16);
  const from = new V3(bot.pos.x, bot.pos.y + 1.5, bot.pos.z);
  const to = new V3(target.pos.x + rand(-1.5, 1.5), target.pos.y, target.pos.z + rand(-1.5, 1.5));
  const dx = to.x - from.x, dz = to.z - from.z;
  const hd = Math.hypot(dx, dz) || 1;
  const T = 0.9 + hd / 34;
  const g = CFG.gravity * 0.9;
  const vy = (to.y - from.y - 0.5 * g * T * T) / T;
  const vel = new V3(dx / hd * (hd / T), vy, dz / hd * (hd / T));
  spawnProjectile(from, vel, 'frag', bot);
  Audio2.swap();
}

// pick where an idle bot should head next
function botIdleGoal(bot) {
  // 1) chase the last place an enemy was seen
  if (bot.lastSeen && G.time - bot.lastSeenAt < 7) return bot.lastSeen;

  // 2) objective play (Domination)
  if (G.mode.id === 'dom' && G.flags.length && bot.objBot) {
    if (!bot.objGoal || bot.objUntil < G.time) {
      let bestF = null, bestD = 1e9;
      for (const f of G.flags) {
        if (f.owner === bot.team && f.capTeam < 0) continue;
        const d = Math.hypot(f.x - bot.pos.x, f.z - bot.pos.z) + bot.swarmOffset * 3;
        if (d < bestD) { bestD = d; bestF = f; }
      }
      if (!bestF) bestF = pick(G.flags);
      bot.objGoal = new V3(bestF.x + rand(-3, 3), 0, bestF.z + rand(-3, 3));
      const ni = navIndex(bot.objGoal.x, bot.objGoal.z);
      if (ni < 0 || NAV.blocked[ni]) bot.objGoal.set(bestF.x, 0, bestF.z);
      bot.objUntil = G.time + rand(5, 9);
    }
    return bot.objGoal;
  }

  // 3) team callouts: head toward where a teammate spotted someone
  if (!G.mode.ffa) {
    const intel = G.intel[bot.team];
    if (intel && G.time - intel.t < 8 && Math.hypot(intel.pos.x - bot.pos.x, intel.pos.z - bot.pos.z) > 12 && (bot.intelT || -1) !== intel.t) {
      if (Math.random() < 0.02 + bot.skill * 0.03) {
        bot.intelT = intel.t;
        let gp = intel.pos.clone();
        if (bot.flanker) {
          // swing wide around the contact instead of walking straight in
          const vx = intel.pos.x - bot.pos.x, vz = intel.pos.z - bot.pos.z;
          const l = Math.hypot(vx, vz) || 1;
          const wide = freeNavPoint(intel.pos.x - vz / l * 15 * bot.flankSide, intel.pos.z + vx / l * 15 * bot.flankSide);
          if (wide) gp = wide;
        }
        bot.intelGoal = gp; bot.intelUntil = G.time + 7;
      }
    }
    if (bot.intelGoal && bot.intelUntil > G.time) return bot.intelGoal;
  }

  // 4) investigate gunfire from the player
  const n = G.noise;
  if (n && G.time - n.t < 5 && isEnemy(bot, G.player) && bot.heardT !== n.t) {
    if (Math.hypot(n.pos.x - bot.pos.x, n.pos.z - bot.pos.z) < n.r) {
      bot.heardT = n.t;
      bot.noiseGoal = freeNavPoint(n.pos.x + rand(-4, 4), n.pos.z + rand(-4, 4)) || n.pos.clone();
      bot.noiseUntil = G.time + 6;
    }
  }
  if (bot.noiseGoal && bot.noiseUntil > G.time) return bot.noiseGoal;

  // 5) wander
  if (!bot.patrolPoint || (bot.patrolUntil || 0) < G.time) {
    const half = WORLD_SIZE / 2 - 5;
    bot.patrolPoint = null;
    for (let i = 0; i < 20; i++) {
      const pt = new V3(rand(-half, half), 0, rand(-half, half));
      const ni = navIndex(pt.x, pt.z);
      if (ni >= 0 && !NAV.blocked[ni]) { bot.patrolPoint = pt; break; }
    }
    bot.patrolUntil = G.time + rand(6, 12);
  }
  return bot.patrolPoint;
}

function updateBot(bot, dt) {
  const parts = bot.mesh.userData.parts;
  const wd = bot.wdef;

  if (!bot.alive) {
    bot.deathT += dt;
    const k = Math.min(1, bot.deathT / 0.5);
    bot.mesh.rotation.x = -Math.PI / 2 * easeOut(k);
    bot.mesh.position.y = bot.pos.y - 0.1 * k;
    if (bot.deathT > 0.9) {
      bot.mesh.visible = false;
    }
    if (G.time >= bot.respawnAt) respawnBot(bot);
    return;
  }

  // slow health regen out of combat
  if (G.time - bot.hurtAt > 5 && bot.hp < bot.maxHp) bot.hp = Math.min(bot.maxHp, bot.hp + 14 * dt);

  // ------- perception -------
  const eye = new V3(bot.pos.x, bot.pos.y + 1.5, bot.pos.z);
  let target = null, targetDist = 1e9;
  for (const e of G.targets) {
    if (e === bot || !e.alive || !isEnemy(bot, e)) continue;
    const tx = e.pos.x, ty = e.pos.y + 1.2, tz = e.pos.z;
    const d = Math.hypot(tx - bot.pos.x, tz - bot.pos.z);
    if (d > 75) continue;
    const toT = new V3(tx - bot.pos.x, 0, tz - bot.pos.z).normalize();
    const fwd = new V3(Math.sin(bot.yaw), 0, Math.cos(bot.yaw));
    const dot = toT.dot(fwd);
    const recentlyHurt = (G.time - bot.hurtAt) < 1.5;
    if (dot < 0.15 && d > 8 && !recentlyHurt) continue;
    if (!hasLOS(eye, new V3(tx, ty, tz))) continue;
    if (d < targetDist) { targetDist = d; target = e; }
  }

  if (target) {
    bot.target = target;
    bot.lastSeen = target.pos.clone();
    bot.lastSeenAt = G.time;
    if (!G.mode.ffa) G.intel[bot.team] = { pos: target.pos.clone(), t: G.time };
    if (bot.reactionEnd < G.time - 0.01) bot.reactionEnd = G.time + (1.05 - bot.skill) * rand(0.18, 0.42) * G.diff.react;
  } else if (bot.target && bot.lastSeenAt < G.time - 0.5) {
    bot.target = null;
  }

  // ------- movement intent -------
  let desired = new V3();
  let speed = 4.3 + bot.skill * 1.5;

  if (bot.target && bot.target.alive) {
    const t = bot.target;
    const dx = t.pos.x - bot.pos.x, dz = t.pos.z - bot.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const nx = dx / d, nz = dz / d;
    const preferred = bot.pref + (1 - bot.skill) * 5;

    // fall back to cover when hurt, or when caught reloading up close
    const needCover = bot.hp < 45 || (bot.reloading && d < 24);
    let covering = bot.coverPos && G.time < bot.coverUntil;
    if (!covering && needCover && G.time > bot.coverCd) {
      bot.coverCd = G.time + 7;
      const c = findCover(bot, t.pos);
      if (c) { bot.coverPos = c; bot.coverUntil = G.time + rand(2.5, 4.5); bot.path = []; covering = true; }
    }

    if (covering) {
      const st = botPathStep(bot, bot.coverPos);
      if (st) desired.set(st.x, 0, st.z);
      speed *= 1.12;
    } else {
      let forward = 0;
      if (d > preferred + 3) forward = 1;
      else if (d < preferred - 4) forward = -0.85;
      if (bot.strafeUntil < G.time) {
        bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
        bot.strafeUntil = G.time + rand(0.6, 1.8);
      }
      let strafe = bot.strafeDir * 0.85;
      // flankers arc around the target instead of charging down the middle
      if (bot.flanker && d > preferred + 3) { strafe = bot.flankSide * 1.0; forward = 0.6; }
      desired.set(nx * forward - nz * strafe, 0, nz * forward + nx * strafe).normalize();
    }

    // aiming
    const aimY = t.pos.y + (t.crouching ? 1.0 : 1.35);
    const aimX = t.pos.x, aimZ = t.pos.z;
    const wantYaw = Math.atan2(aimX - bot.pos.x, aimZ - bot.pos.z);
    let dyaw = ((wantYaw - bot.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    bot.yaw += clamp(dyaw, -6 * dt, 6 * dt);

    const aimSpeed = 5 + bot.skill * 9;
    bot.aimErr.x = lerp(bot.aimErr.x, 0, dt * aimSpeed);
    bot.aimErr.y = lerp(bot.aimErr.y, 0, dt * aimSpeed);
    if (bot.aimErrT > 0) { bot.aimErrT -= dt; }
    else if (Math.random() < dt * 0.8) {
      bot.aimErr.set(rand(-1, 1) * (1 - bot.skill) * 0.09, rand(-1, 1) * (1 - bot.skill) * 0.07, 0);
    }

    const distFactor = clamp(d / 45, 0, 1);
    const inaccuracy = ((1 - bot.skill) * 0.055 + distFactor * 0.035) * (wd.id === 'sniper' || wd.id === 'dmr' ? 0.45 : 1);
    const aimDir = new V3(aimX - bot.pos.x, aimY - (bot.pos.y + 1.5), aimZ - bot.pos.z).normalize();
    aimDir.x += rand(-1, 1) * inaccuracy + bot.aimErr.x;
    aimDir.y += rand(-1, 1) * inaccuracy * 0.8 + bot.aimErr.y;
    aimDir.z += rand(-1, 1) * inaccuracy;
    aimDir.normalize();

    const canSee = hasLOS(eye, new V3(t.pos.x, t.pos.y + 1.2, t.pos.z));
    const facing = Math.abs(dyaw) < 0.22;

    bot.fireCd -= dt;
    if (bot.reloading) {
      if (G.time > bot.reloadEnd) { bot.reloading = false; bot.mag = wd.mag; }
    } else if (bot.mag <= 0) {
      bot.reloading = true; bot.reloadEnd = G.time + wd.reload * 0.9;
    } else if (canSee && facing && bot.reactionEnd < G.time && bot.burstPause < G.time && d < wd.range * 1.15) {
      const semi = !wd.auto && !wd.burst;
      if (bot.burst <= 0) { bot.burst = semi ? 1 : wd.burst ? 1 : randi(3, 6); }
      if (bot.fireCd <= 0) {
        botFire(bot, eye, aimDir, d);
        bot.mag--;
        bot.burst--;
        if (wd.burst) { // three-round bursts
          bot.burstShots = (bot.burstShots || 0) + 1;
          if (bot.burstShots >= wd.burst) { bot.burstShots = 0; bot.fireCd = 0.3 + (1 - bot.skill) * 0.25; }
          else bot.fireCd = 60 / wd.rpm;
        } else if (semi) {
          bot.fireCd = Math.max(60 / wd.rpm, 0.3) + (1 - bot.skill) * 0.4;
        } else {
          bot.fireCd = 60 / wd.rpm * (1 + (1 - bot.skill) * 0.4);
        }
        if (bot.burst <= 0) bot.burstPause = G.time + rand(0.25, 0.75) * (1.6 - bot.skill) * (semi ? 0.3 : 1);
      }
    }

    // lob a grenade at a distant enemy
    if (bot.nades > 0 && G.time > bot.nadeCd && d > 11 && d < 30 && canSee && Math.random() < dt * 0.6) {
      botThrowNade(bot, t);
    }
    bot.muzzleWorld.set(bot.pos.x, bot.pos.y + 1.3, bot.pos.z);
  } else {
    // idle: pick a goal and walk there
    const goal = botIdleGoal(bot);
    if (goal) {
      const st = botPathStep(bot, goal);
      if (st) {
        desired.set(st.x, 0, st.z);
        const wantYaw = Math.atan2(st.dx, st.dz);
        let dyaw = ((wantYaw - bot.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        bot.yaw += clamp(dyaw, -4 * dt, 4 * dt);
      }
    }
    // reload while moving
    if (bot.mag < wd.mag && !bot.reloading) { bot.reloading = true; bot.reloadEnd = G.time + wd.reload * 0.8; }
    if (bot.reloading && G.time > bot.reloadEnd) { bot.reloading = false; bot.mag = wd.mag; }
    bot.burst = 0;
  }

  // ------- run from live grenades -------
  for (const pr of G.projectiles) {
    if (pr.type !== 'frag') continue;
    const gx = bot.pos.x - pr.pos.x, gz = bot.pos.z - pr.pos.z;
    const gd = Math.hypot(gx, gz);
    if (gd < 6.5 && Math.abs(pr.pos.y - bot.pos.y) < 4) {
      desired.set(gx / (gd || 1), 0, gz / (gd || 1));
      speed = 6.6;
      bot.path = [];
      break;
    }
  }

  // ------- apply movement -------
  const accel = 22;
  bot.vel.x = lerp(bot.vel.x, desired.x * speed, clamp(accel * dt, 0, 1));
  bot.vel.z = lerp(bot.vel.z, desired.z * speed, clamp(accel * dt, 0, 1));
  moveEntity(bot, dt, 0.42, 1.7);

  // stuck detection -> repath
  const moved = Math.hypot(bot.pos.x - bot.lastPos.x, bot.pos.z - bot.lastPos.z);
  if (desired.lengthSq() > 0.1 && moved < 0.02) {
    bot.stuck = (bot.stuck || 0) + dt;
    if (bot.stuck > 0.5) {
      bot.stuck = 0;
      bot.path = [];
      bot.repathAt = 0;
      bot.strafeDir *= -1;
      bot.vel.y = 4.5;   // hop over small obstacles
      if (Math.random() < 0.4) { bot.patrolPoint = null; bot.objGoal = null; }
    }
  } else bot.stuck = 0;
  bot.lastPos.copy(bot.pos);

  // ------- animate mesh -------
  bot.mesh.position.copy(bot.pos);
  bot.mesh.rotation.y = bot.yaw;
  bot.mesh.rotation.x = 0;
  const spd = Math.hypot(bot.vel.x, bot.vel.z);
  bot.walkPhase += dt * spd * 2.4;
  const swing = Math.sin(bot.walkPhase) * Math.min(spd / 6, 1) * 0.55;
  parts.legL.rotation.x = swing;
  parts.legR.rotation.x = -swing;
  parts.armL.rotation.x = -0.45 - swing * 0.5;
  parts.armR.rotation.x = -0.45 + swing * 0.3;
  parts.head.rotation.x = 0;
  if (G.uavUntil > G.time && isEnemy(G.player, bot)) {
    parts.ring.material.opacity = 0.9;
    parts.ring.scale.setScalar(1.15 + Math.sin(G.time * 6) * 0.06);
  } else {
    parts.ring.material.opacity = 0.5;
    parts.ring.scale.setScalar(1);
  }
}

function botFire(bot, eye, dir, dist) {
  const wd = bot.wdef;
  const dp = G.player ? Math.hypot(bot.pos.x - G.player.pos.x, bot.pos.z - G.player.pos.z) : 99;
  if (dp < 55) Audio2.shoot(wd.sfx);
  const muzzle = new V3(bot.pos.x + Math.sin(bot.yaw) * 0.5, bot.pos.y + 1.35, bot.pos.z + Math.cos(bot.yaw) * 0.5);
  FX.muzzleFlash(muzzle, 0xffc060, 0.8);
  const pellets = wd.pellets || 1;
  for (let p = 0; p < pellets; p++) {
    let dd = dir;
    if (pellets > 1) {
      dd = dir.clone();
      dd.x += rand(-1, 1) * 0.05; dd.y += rand(-1, 1) * 0.05; dd.z += rand(-1, 1) * 0.05;
      dd.normalize();
    }
    const hit = traceShot(eye, dd, wd.range * 1.3, bot);
    if (hit.type === 'entity') {
      let body = wd.dmg * 0.5 * G.diff.dmg;
      if (hit.dist > wd.falloff[0]) body *= lerp(1, 0.55, clamp((hit.dist - wd.falloff[0]) / (wd.falloff[1] - wd.falloff[0]), 0, 1));
      const dmg = hit.head ? body * Math.min(wd.headMul, 2) : body;
      damageEntity(hit.entity, dmg, hit.head, bot, wd.name);
    } else if (hit.type === 'world') {
      FX.impact(hit.point, dd);
      if (Math.random() < 0.4 && dp < 40) Audio2.impact();
    }
    const end = hit.point || eye.clone().addScaledVector(dd, wd.range * 1.3);
    FX.tracer(muzzle, end, wd.tracer);
  }
}
