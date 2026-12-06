
/* ------------------------------------------------------------
   PLAYER
   ------------------------------------------------------------ */
const player = {
  isPlayer: true,
  name: 'YOU',
  team: TEAM.BLUE,
  pos: new V3(0, 0, 20),
  vel: new V3(),
  yaw: Math.PI, pitch: 0,
  hp: CFG.hpMax,
  alive: true,
  crouching: false,
  grounded: false,
  slots: [],
  slotIdx: 0,
  fireCd: 0,
  ads: 0, adsTarget: 0,
  reloading: false, reloadT: 0, reloadDur: 0,
  bloom: 0,
  recoilPitch: 0, recoilYaw: 0, recoilVel: 0,
  viewKick: 0, viewKickRot: 0,
  bobPhase: 0, bobY: 0, bobX: 0,
  swayX: 0, swayY: 0,
  sprinting: false,
  sliding: false,
  slideTime: 0,
  slideDuration: 0.82,
  slideCooldown: 0,
  slideDir: new V3(),
  lastDamageAt: -99,
  lastShotAt: -99,
  streak: 0, kills: 0, deaths: 0, headshots: 0, shots: 0, hits: 0, damageDealt: 0,
  grenades: 2, nadeCd: 0,
  meleeCd: 0, meleeAnim: 0,
  respawnAt: 0, deathT: 0,
  spawnProtect: 0,
  deploying: false,
  deploySpeed: 5.2,
  killerName: '',
  scope: 0,
  gun: null,
  muzzleLight: null,
  lastStepAt: 0
};

function makeSlot(id, atts) {
  const def = buildDef(id, atts);
  return { def, id, mag: def.mag, reserve: def.reserve, reloading: false, reloadT: 0 };
}
function curSlot() { return player.slots[player.slotIdx]; }

function setupLoadout(primary, secondary, patt) {
  player.slots = [makeSlot(primary, patt), makeSlot(secondary)];
  player.burstLeft = 0;
  player.slotIdx = 0;
  attachViewModel();
}

function attachViewModel() {
  if (player.gun) player.camera.remove(player.gun);
  const gun = buildGun(curSlot().id, curSlot().def.atts);
  gun.position.set(0.26, -0.24, -0.42);
  gun.scale.setScalar(0.95);
  gun.rotation.set(0, -0.04, 0);
  gun.visible = true;
  player.camera.add(gun);
  player.gun = gun;

  if (player.muzzleLight) player.camera.remove(player.muzzleLight);
  const light = new THREE.PointLight(0xffcf7a, 0, 9, 2);
  light.position.set(0.24, -0.12, -1.1);
  player.camera.add(light);
  player.muzzleLight = light;

  // hide the old hands material clone weirdness
  player.scope = 0;
  HUD.el.weaponName.textContent = curSlot().def.name;
  HUD.el.weaponClass.textContent = curSlot().def.cls;
  refreshAmmoHUD();
}

function playerMuzzleWorld() {
  if (!player.gun) return player.camera.position.clone();
  const v = new V3(0, 0, player.gun.userData.muzzleZ);
  player.gun.updateMatrixWorld();
  return player.gun.localToWorld(v);
}

/* ------- weapon actions ------- */
function startReload() {
  const s = curSlot();
  if (player.deploying || s.reloading || s.mag === s.def.mag || s.reserve <= 0 || !player.alive) return;
  s.reloading = true;
  s.reloadT = 0;
  player.burstLeft = 0;
  player.reloading = true;
  player.reloadDur = s.def.reload;
  Audio2.reloadStart();
  HUD.el.reloadBar.classList.add('show');
}

function finishReload() {
  const s = curSlot();
  const need = s.def.mag - s.mag;
  const take = Math.min(need, s.reserve);
  s.mag += take;
  s.reserve -= take;
  s.reloading = false;
  player.reloading = false;
  Audio2.reloadEnd();
  HUD.el.reloadBar.classList.remove('show');
  refreshAmmoHUD();
}

function switchWeapon(idx) {
  if (idx === player.slotIdx || idx < 0 || idx >= player.slots.length) return;
  if (!player.alive) return;
  player.slotIdx = idx;
  player.burstLeft = 0;
  curSlot().reloading = false;
  player.reloading = false;
  HUD.el.reloadBar.classList.remove('show');
  player.adsTarget = 0;
  player.bloom = 0;
  Audio2.swap();
  attachViewModel();
  HUD.el.weaponName.textContent = curSlot().def.name;
  HUD.el.weaponClass.textContent = curSlot().def.cls;
  refreshAmmoHUD();
}

function currentSpread() {
  const d = curSlot().def;
  const base = lerp(d.hipSpread, d.adsSpread, player.ads);
  const movePenalty = Math.hypot(player.vel.x, player.vel.z) * (1.2 - player.ads) * 0.0045;
  const airPenalty = player.grounded ? 0 : 0.02;
  const crouchBonus = player.crouching ? 0.75 : 1;
  return (base * crouchBonus + player.bloom + movePenalty + airPenalty);
}

function shoot(burstFollow) {
  const s = curSlot();
  const d = s.def;
  if (!player.alive || player.deploying || player.reloading || player.fireCd > 0) return;
  if (s.mag <= 0) {
    Audio2.empty();
    player.fireCd = 0.2;
    startReload();
    return;
  }
  s.mag--;
  player.shots++;
  player.fireCd = 60 / d.rpm;
  player.lastShotAt = G.time;

  // burst weapons: queue the follow-up rounds, then add a pause
  if (d.burst) {
    player.burstLeft = burstFollow ? player.burstLeft - 1 : d.burst - 1;
    if (player.burstLeft <= 0) { player.burstLeft = 0; player.fireCd = 60 / d.rpm + 0.17; }
  }

  // bots hear unsuppressed shots
  G.noise = { pos: player.pos.clone(), t: G.time, r: d.suppressed ? 11 : 48 };

  Audio2.shoot(d.suppressed ? 'supp' : d.sfx);
  // muzzle flash light
  if (player.muzzleLight && !d.suppressed) {
    player.muzzleLight.intensity = 5;
    player.muzzleLight.position.set(0.24, -0.1, -1.2);
  }
  const muzzle = playerMuzzleWorld();
  if (d.suppressed) FX.smoke(muzzle, 0.22, 0.7, 0xb8bcc0);
  else FX.muzzleFlash(muzzle, 0xffd28a, 1);
  FX.eject(player, d);

  // recoil: less while ADS, more while hipfire
  const adsFactor = lerp(1, 0.62, player.ads);
  const rv = d.recoilV * adsFactor * (player.crouching ? 0.8 : 1);
  player.recoilPitch += rv;
  player.recoilYaw += rand(-1, 1) * d.recoilH * adsFactor;
  player.viewKick = Math.min(0.09, player.viewKick + rv * 1.6);
  player.viewKickRot = rand(-1, 1) * d.recoilH * 0.6;

  const pellets = d.pellets || 1;
  const spread = currentSpread();
  const camDir = new V3();
  player.camera.getWorldDirection(camDir);
  const origin = player.camera.position.clone();

  for (let p = 0; p < pellets; p++) {
    const dir = camDir.clone();
    // random cone offset
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * spread;
    const right = new V3().crossVectors(dir, new V3(0, 1, 0)).normalize();
    const up = new V3().crossVectors(right, dir).normalize();
    dir.addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();

    const hit = traceShot(origin, dir, d.range, player);
    const end = hit.point || origin.clone().addScaledVector(dir, d.range);
    FX.tracer(muzzle, end, d.tracer);

    if (hit.type === 'entity') {
      const dist = hit.dist;
      let dmg = d.dmg;
      if (dist > d.falloff[0]) {
        const t = clamp((dist - d.falloff[0]) / (d.falloff[1] - d.falloff[0]), 0, 1);
        dmg *= lerp(1, 0.55, t);
      }
      if (hit.head) dmg *= d.headMul;
      damageEntity(hit.entity, dmg, hit.head, player, d.name);
      player.hits++;
      player.damageDealt += dmg;
    } else if (hit.type === 'world') {
      FX.impact(hit.point, dir);
      FX.decal(hit.point, 1);
      if (Math.random() < 0.5) Audio2.impact();
    }
  }

  player.bloom = Math.min(d.maxBloom, player.bloom + d.bloom);
  if (player.ads > 0.6) shakeCamera(0.12 * (1 - player.ads * 0.5));
}

function throwGrenade() {
  if (player.deploying || player.grenades <= 0 || player.nadeCd > G.time || !player.alive) return;
  player.grenades--;
  player.nadeCd = G.time + 0.9;
  const dir = new V3();
  player.camera.getWorldDirection(dir);
  const p = player.camera.position.clone().addScaledVector(dir, 0.5);
  spawnProjectile(p, dir.multiplyScalar(18).add(new V3(0, 3.2, 0)), 'frag', player);
  Audio2.swap();
  updateGrenadeHUD();
}

function melee() {
  if (player.deploying || player.meleeCd > G.time || !player.alive) return;
  player.meleeCd = G.time + 0.75;
  player.meleeAnim = 1;
  Audio2.swap();
  const dir = new V3();
  player.camera.getWorldDirection(dir);
  const origin = player.camera.position.clone();
  const hit = traceShot(origin, dir, 2.8, player);
  if (hit.type === 'entity') {
    damageEntity(hit.entity, 150, true, player, 'COMBAT KNIFE');
    showHitmarker(true, true);
  } else {
    Audio2.impact();
  }
  // check all targets in front cone within range for reliability
  for (const e of G.targets) {
    if (e === player || !e.alive || !isEnemy(player, e)) continue;
    const to = new V3(e.pos.x - player.pos.x, 0, e.pos.z - player.pos.z);
    if (to.length() < 2.4 && to.normalize().dot(new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw))) > 0.6) {
      if (Math.abs(e.pos.y - player.pos.y) < 1.4) {
        damageEntity(e, 150, true, player, 'COMBAT KNIFE');
      }
    }
  }
}

/* ------- projectiles ------- */
G.projectiles = [];

function spawnProjectile(pos, vel, type, owner) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6),
    new THREE.MeshStandardMaterial({ color: type === 'frag' ? 0x3a4436 : 0x888888, roughness: 0.6, metalness: 0.4 }));
  mesh.position.copy(pos);
  mesh.castShadow = true;
  FX.group.add(mesh);
  G.projectiles.push({ pos: pos.clone(), vel: vel.clone(), mesh, type, owner, life: 0, exploded: false, spin: rand(6, 14) });
}

function updateProjectiles(dt) {
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const pr = G.projectiles[i];
    pr.life += dt;
    pr.vel.y += CFG.gravity * 0.9 * dt;
    const next = pr.pos.clone().addScaledVector(pr.vel, dt);
    // world collision
    const dir = next.clone().sub(pr.pos);
    const dist = dir.length();
    let bounced = false;
    if (dist > 1e-5) {
      dir.normalize();
      const w = traceWorld(pr.pos, dir, dist + 0.12);
      if (w.hit) {
        // bounce
        const p = pr.pos.clone().addScaledVector(dir, Math.max(0, w.dist - 0.12));
        pr.pos.copy(p);
        const n = new V3(w.normal === 1 ? 1 : w.normal === 2 ? 0 : 0, w.normal === 1 ? 0 : 1, w.normal === 2 ? 0 : 0);
        // simpler: reflect on dominant axis
        const vx = Math.abs(pr.vel.x), vy = Math.abs(pr.vel.y), vz = Math.abs(pr.vel.z);
        if (vy >= vx && vy >= vz) pr.vel.y *= -0.35;
        else if (vx >= vz) pr.vel.x *= -0.35;
        else pr.vel.z *= -0.35;
        pr.vel.multiplyScalar(0.6);
        bounced = true;
        if (pr.vel.length() < 1.2) { pr.vel.set(0, 0, 0); }
      } else {
        pr.pos.copy(next);
      }
    }
    pr.mesh.position.copy(pr.pos);
    pr.mesh.rotation.x += pr.spin * dt;
    pr.mesh.rotation.z += pr.spin * 0.7 * dt;
    if (pr.life > 2.6 || (bounced && pr.vel.lengthSq() < 0.05)) {
      explode(pr.pos, 6.5, 105, pr.owner);
      FX.group.remove(pr.mesh);
      pr.mesh.geometry.dispose(); pr.mesh.material.dispose();
      G.projectiles.splice(i, 1);
    }
  }
}

function explode(pos, radius, damage, owner) {
  FX.explosion(pos, radius);
  Audio2.explosion();
  shakeCamera(0.9, 0.4);
  const targets = G.targets.slice();
  for (const e of targets) {
    if (!e.alive) continue;
    if (e !== owner && !isEnemy(owner, e)) continue;
    if (e === owner) continue;
    const c = new V3(e.pos.x, e.pos.y + 1.1, e.pos.z);
    const d = c.distanceTo(pos);
    if (d > radius) continue;
    if (!hasLOS(pos, c)) continue;
    const dmg = damage * (1 - d / radius) * (d < 2 ? 1.25 : 1);
    damageEntity(e, dmg, false, owner, 'FRAG');
  }
  // self damage
  if (owner === player) {
    const d = new V3(player.pos.x, player.pos.y + 1.1, player.pos.z).distanceTo(pos);
    if (d < radius * 0.7) damagePlayer(damage * (1 - d / (radius * 0.7)) * 0.5, null, 'FRAG');
  }
}

/* ------- damage ------- */
function damageEntity(e, amount, isHead, attacker, weaponName) {
  if (!e.alive) return;
  if (e.isPlayer) damagePlayer(amount, attacker, weaponName, isHead);
  else damageBot(e, amount, isHead, attacker, weaponName);
}

function damagePlayer(amount, attacker, weaponName, isHead) {
  if (!player.alive || player.spawnProtect > G.time) return;
  player.hp -= amount;
  player.lastDamageAt = G.time;
  Audio2.hurt();
  HUD.hurtFlash();
  if (attacker && attacker.pos) {
    HUD.damageDirection(attacker.pos);
    player.lastAttacker = attacker;
  }
  if (isHead) shakeCamera(0.25);
  else shakeCamera(0.12);
  updateHealthHUD();
  if (player.hp <= 0) {
    player.hp = 0;
    player.alive = false;
    player.deaths++;
    player.deathT = 0;
    player.streak = 0;
    player.respawnAt = G.time + CFG.respawnTime;
    player.killerName = attacker ? attacker.name : 'UNKNOWN';
    player.adsTarget = 0;
    player.ads = 0;
    G.killfeed.push({
      killer: player.killerName, victim: player.name, head: !!isHead, weapon: weaponName || 'VK-4',
      t: 6, killerTeam: attacker ? attacker.team : 1, victimTeam: player.team
    });
    if (attacker && !attacker.isPlayer) { attacker.kills = (attacker.kills || 0) + 1; addTeamScore(attacker.team, 1); }
    if (attacker) registerKill(attacker, player, weaponName);
    HUD.showDeath(player.killerName, CFG.respawnTime);
    Audio2.lose();
    if (player.gun) player.gun.visible = false;
    updateScoreboard();
  }
}

function respawnPlayer(insertion) {
  const sp = pickSpawnPoint(player.team);
  player.pos.copy(sp);
  player.deploying = !!insertion;
  player.deploySpeed = 5.2;
  player.pos.y = insertion ? 27 : 0;
  player.vel.set(0, 0, 0);
  player.hp = CFG.hpMax;
  player.alive = true;
  player.grounded = !insertion;
  player.sliding = false;
  player.slideTime = 0;
  player.crouching = false;
  player.spawnProtect = G.time + (insertion ? 8.5 : 1.6);
  player.bloom = 0;
  player.recoilPitch = 0; player.recoilYaw = 0;
  player.burstLeft = 0;
  // Camera forward is local -Z; face from the spawn point toward arena center.
  player.yaw = Math.atan2(sp.x, sp.z);
  player.pitch = insertion ? -0.18 : 0;
  player.grenades = 2;
  for (const s of player.slots) { s.mag = s.def.mag; s.reserve = s.def.reserve; s.reloading = false; }
  player.reloading = false;
  HUD.el.reloadBar.classList.remove('show');
  if (player.gun) player.gun.visible = !player.deploying;
  HUD.hideDeath();
  updateHealthHUD();
  refreshAmmoHUD();
  updateGrenadeHUD();
  Audio2.spawn();
}

/* ------- per-frame update ------- */
/* ------------------------------------------------------------
   GAMEPAD AIM ASSIST
   Only ever touches input tagged INPUT.lookSource === 'pad', and only
   while the stick is actively being moved (see the call site) — it never
   nudges the camera on its own, it just helps a turn-in-progress land on
   a nearby enemy. Two parts, both scaled by how close the target is to
   dead center: "friction" slows the raw stick turn down, and "magnetism"
   adds a small extra pull toward the target on top of it.
   ------------------------------------------------------------ */
const AIM_ASSIST_CONE = 0.24;     // ~14 degrees — beyond this, no assist at all
const AIM_ASSIST_FRICTION = 0.62; // up to 62% turn-speed reduction at dead center
const AIM_ASSIST_MAGNET = 3.4;    // rad/sec pull rate at dead center

function findAimAssistTarget() {
  const eye = new V3(player.pos.x, player.pos.y + 1.55, player.pos.z);
  // same -sin/cos(yaw) convention used for `fwd` below and for the camera
  const look = new V3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
  const minDot = Math.cos(AIM_ASSIST_CONE);
  let best = null, bestDot = minDot;
  for (const e of G.targets) {
    if (e === player || !e.alive || !isEnemy(player, e)) continue;
    const tp = new V3(e.pos.x, e.pos.y + (e.crouching ? 1.0 : 1.3), e.pos.z);
    const to = tp.clone().sub(eye);
    const dist = to.length();
    if (dist < 0.6 || dist > 60) continue;
    to.normalize();
    const dot = to.dot(look);
    if (dot <= bestDot) continue;
    if (!hasLOS(eye, tp)) continue;
    bestDot = dot; best = { dir: to, dot };
  }
  return best;
}

function applyAimAssist(dt) {
  const target = findAimAssistTarget();
  if (!target) return;
  const angle = Math.acos(clamp(target.dot, -1, 1));
  const k = clamp(1 - angle / AIM_ASSIST_CONE, 0, 1);
  if (k <= 0) return;

  // friction: the harder you're already lined up, the slower the stick turns
  INPUT.lookX *= 1 - k * AIM_ASSIST_FRICTION;
  INPUT.lookY *= 1 - k * AIM_ASSIST_FRICTION;

  // magnetism: a small extra nudge straight at the target, on top of that
  const wantYaw = Math.atan2(-target.dir.x, -target.dir.z);
  const wantPitch = Math.asin(clamp(target.dir.y, -1, 1));
  const dYaw = ((wantYaw - player.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  const dPitch = wantPitch - player.pitch;
  player.yaw += dYaw * k * AIM_ASSIST_MAGNET * dt;
  player.pitch = clamp(player.pitch + dPitch * k * AIM_ASSIST_MAGNET * dt, -1.45, 1.45);
}

function updatePlayer(dt) {
  const now = G.time;

  if (!player.alive) {
    player.deathT += dt;
    if (now >= player.respawnAt && G.running) respawnPlayer();
    updateCamera(dt);
    return;
  }

  // ---- look ----
  if (INPUT.lookX || INPUT.lookY) {
    if (SETTINGS.aimAssist && INPUT.lookSource === 'pad') applyAimAssist(dt);
    const adsScale = lerp(1, player.slots.length ? curSlot().def.adsSens : 1, player.ads) *
      lerp(1, player.camera.fov / SETTINGS.fov, player.ads);
    const s = SETTINGS.sens * 0.0022 * adsScale;
    player.yaw -= INPUT.lookX * s;
    player.pitch -= INPUT.lookY * s * (SETTINGS.invert ? -1 : 1);
    player.pitch = clamp(player.pitch, -1.45, 1.45);
    player.swayX = lerp(player.swayX, clamp(-INPUT.lookX * 0.0016, -0.05, 0.05), 0.35);
    player.swayY = lerp(player.swayY, clamp(INPUT.lookY * 0.0016, -0.05, 0.05), 0.35);
    INPUT.lookX = 0; INPUT.lookY = 0;
  }

  // ---- movement ----
  const def = curSlot().def;
  const wish = new V3();
  // Three.js camera looks along local -Z, so forward input must use the
  // negative yaw direction (the old sign made W and S feel reversed).
  const fwd = new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const right = new V3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  if (INPUT.forward) wish.add(fwd);
  if (INPUT.back) wish.sub(fwd);
  if (INPUT.right) wish.add(right);
  if (INPUT.left) wish.sub(right);
  const moving = wish.lengthSq() > 0.01;
  if (moving) wish.normalize();

  // Slide is triggered by pressing crouch while sprinting at speed.
  if (player.sliding) {
    player.slideTime -= dt;
    if (player.slideTime <= 0 || !player.grounded) player.sliding = false;
  }
  const currentSpeed = Math.hypot(player.vel.x, player.vel.z);
  const slidePressed = INPUT.crouch && INPUT.sprint && INPUT.forward && !player.deploying &&
    player.grounded && currentSpeed > 4.2 && now >= player.slideCooldown;
  if (slidePressed && !player.sliding) {
    player.sliding = true;
    player.slideTime = player.slideDuration;
    player.slideCooldown = now + 1.15;
    player.slideDir.set(player.vel.x, 0, player.vel.z);
    if (player.slideDir.lengthSq() < 0.01) player.slideDir.copy(wish);
    player.slideDir.normalize();
    Audio2.footstep(true);
    shakeCamera(0.08);
  }

  const wantSprint = !player.deploying && !player.sliding && INPUT.sprint && INPUT.forward && !INPUT.back && player.ads < 0.3 && !INPUT.crouch && player.grounded;
  player.sprinting = wantSprint && moving;
  player.crouching = !player.deploying && (player.sliding || (INPUT.crouch && player.grounded));

  let speed = player.deploying ? 6.2 : (wantSprint ? CFG.sprintSpeed : CFG.walkSpeed);
  if (player.sliding) {
    const progress = 1 - clamp(player.slideTime / player.slideDuration, 0, 1);
    speed = lerp(8.8, 2.4, progress);
  } else if (player.crouching) speed = CFG.crouchSpeed;
  speed *= def.speed;
  speed *= lerp(1, CFG.adsSpeedFactor, player.ads * (player.crouching ? 1.3 : 1));

  let moveWish = wish;
  if (player.sliding) moveWish = player.slideDir.clone().lerp(wish, moving ? 0.12 : 0).normalize();
  const accel = player.grounded ? 42 : 9;
  player.vel.x = lerp(player.vel.x, moveWish.x * speed, clamp(accel * dt, 0, 1));
  player.vel.z = lerp(player.vel.z, moveWish.z * speed, clamp(accel * dt, 0, 1));

  if (!player.deploying && INPUT.jump && player.grounded) {
    player.vel.y = CFG.jumpVel;
    player.grounded = false;
    Audio2.footstep(true);
  }
  INPUT.jump = false;

  const prevY = player.pos.y;
  if (player.deploying) {
    // Hold a controlled parachute descent while preserving normal horizontal collision.
    player.vel.y = -player.deploySpeed - CFG.gravity * dt;
    moveEntity(player, dt, CFG.playerRadius, 1.75);
    if (player.grounded) {
      player.deploying = false;
      player.vel.y = 0;
      player.pitch = 0;
      if (player.gun) player.gun.visible = true;
      HUD.centerMessage('TOUCHDOWN', 'Insertion complete — weapons live', 1.8);
      Audio2.footstep(true);
    }
  } else {
    moveEntity(player, dt, CFG.playerRadius, player.crouching ? 1.1 : 1.75);
  }
  if (!player.deploying && !player.grounded && prevY - player.pos.y > 0.5) Audio2.footstep(true);

  // ---- footsteps ----
  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  if (player.grounded && horizSpeed > 1.5) {
    player.bobPhase += dt * horizSpeed * 1.9;
    const stepGap = wantSprint ? 0.29 : 0.44;
    if (now - player.lastStepAt > stepGap) {
      player.lastStepAt = now;
      Audio2.footstep(wantSprint);
    }
  } else {
    player.bobPhase += dt * 1.2;
  }

  // ---- ADS ----
  player.adsTarget = (INPUT.aim && !player.sprinting && !player.reloading) ? 1 : 0;
  const adsSpeed = 1 / Math.max(0.05, def.adsTime);
  player.ads = clamp(player.ads + (player.adsTarget ? adsSpeed : -adsSpeed * 1.4) * dt, 0, 1);
  player.scope = def.scope ? clamp((player.ads - 0.55) / 0.45, 0, 1) : 0;

  // ---- fire ----
  player.fireCd -= dt;
  player.bloom = Math.max(0, player.bloom - dt * 0.028);
  const wantFire = def.auto ? INPUT.fire : INPUT.firePressed;
  if (player.burstLeft > 0) {
    if (player.fireCd <= 0) shoot(true);
  } else if (wantFire) shoot();
  INPUT.firePressed = false;

  // ---- reload ----
  if (INPUT.reload) { startReload(); INPUT.reload = false; }
  const s = curSlot();
  if (s.reloading) {
    s.reloadT += dt;
    HUD.el.reloadBar.style.width = Math.min(100, (s.reloadT / s.def.reload) * 100) + '%';
    if (s.reloadT >= s.def.reload) finishReload();
  }

  // ---- recoil recovery ----
  player.recoilPitch = lerp(player.recoilPitch, 0, clamp(dt * 7.5, 0, 1));
  player.recoilYaw = lerp(player.recoilYaw, 0, clamp(dt * 6, 0, 1));
  player.viewKick = lerp(player.viewKick, 0, clamp(dt * 9, 0, 1));
  player.viewKickRot = lerp(player.viewKickRot, 0, clamp(dt * 9, 0, 1));

  // ---- health regen ----
  if (now - player.lastDamageAt > CFG.regenDelay && player.hp < CFG.hpMax) {
    player.hp = Math.min(CFG.hpMax, player.hp + CFG.regenRate * dt);
    updateHealthHUD();
  }
  if (player.spawnProtect > now) HUD.spawnShield(true); else HUD.spawnShield(false);

  // ---- grenade / melee cooldown ----
  player.meleeAnim = Math.max(0, player.meleeAnim - dt * 3.4);
  if (player.muzzleLight) player.muzzleLight.intensity = Math.max(0, player.muzzleLight.intensity - dt * 55);

  updateCamera(dt);
  updateViewModel(dt);
  updateAmmoHUDThrottled();
}

function updateCamera(dt) {
  const cam = player.camera;
  const targetFov = player.slots.length
    ? lerp(SETTINGS.fov, curSlot().def.adsFov, player.ads)
    : SETTINGS.fov;
  cam.fov = lerp(cam.fov, targetFov, clamp(dt * 14, 0, 1));
  cam.updateProjectionMatrix();

  const eyeBase = lerp(CFG.eyeHeight, CFG.crouchEye, player.crouching ? 1 : 0);
  let bobY = 0, bobX = 0, roll = 0;
  if (SETTINGS.bob && player.alive) {
    const hsp = Math.hypot(player.vel.x, player.vel.z);
    const amp = (hsp / CFG.sprintSpeed) * (1 - player.ads * 0.75) * 0.055;
    bobY = Math.sin(player.bobPhase * 2) * amp;
    bobX = Math.cos(player.bobPhase) * amp * 0.7;
    roll = Math.cos(player.bobPhase) * amp * 0.35;
  }
  // shake
  const sh = G.shake || 0;
  const shX = sh ? rand(-1, 1) * sh * 0.02 : 0;
  const shY = sh ? rand(-1, 1) * sh * 0.02 : 0;

  const eye = eyeBase + bobY + shY;
  cam.position.set(player.pos.x + bobX * 0.5, player.pos.y + eye, player.pos.z);
  cam.rotation.set(
    player.pitch + player.recoilPitch + shY * 0.4,
    player.yaw + player.recoilYaw + shX * 0.4,
    roll,
    'YXZ'
  );
  G.shake = Math.max(0, sh - dt * 2.6);
}

function updateViewModel(dt) {
  const gun = player.gun;
  if (!gun) return;
  const def = curSlot().def;
  const ads = player.ads;
  const hipPos = new V3(0.26, -0.245, -0.44);
  const adsPos = new V3(0, -gun.userData.sightY - 0.015, -0.34);
  let px = lerp(hipPos.x, adsPos.x, ads);
  let py = lerp(hipPos.y, adsPos.y, ads);
  let pz = lerp(hipPos.z, adsPos.z, ads);

  // reload animation
  const s = curSlot();
  let reloadRot = 0, reloadDrop = 0, reloadRoll = 0;
  const cyl = gun.userData.cylinder;
  if (s.reloading && def.id === 'revolver' && cyl) {
    // swing-out cylinder reload: open sideways, spin while loading, swing shut
    const t = clamp(s.reloadT / s.def.reload, 0, 1);
    const openK = easeOut(clamp(t / 0.26, 0, 1));
    const shutK = easeOut(clamp((t - 0.78) / 0.22, 0, 1));
    const swing = openK * (1 - shutK);
    const home = gun.userData.cylinderHome;
    cyl.position.set(home.x - 0.075 * swing, home.y + 0.012 * swing, home.z);
    cyl.rotation.y = 0.98 * swing;
    const spinK = clamp((t - 0.22) / 0.58, 0, 1);
    cyl.rotation.z = spinK * Math.PI * 5.4;
    reloadRot = -0.3 * swing;
    reloadDrop = -0.05 * swing;
    reloadRoll = swing * 0.14;
  } else {
    if (cyl) {
      const home = gun.userData.cylinderHome;
      cyl.position.set(home.x, home.y, home.z);
      cyl.rotation.y = 0;
      cyl.rotation.z = 0;
    }
    if (s.reloading) {
      const t = clamp(s.reloadT / s.def.reload, 0, 1);
      const curve = Math.sin(Math.PI * Math.min(1, t * 1.05));
      reloadRot = -curve * 0.85;
      reloadDrop = -curve * 0.16;
      reloadRoll = curve * 0.4;
    }
  }
  // sprint pose
  const sprintK = player.sprinting && !s.reloading ? 1 : 0;
  py += sprintK * -0.1;
  px += sprintK * 0.09;
  reloadRoll += sprintK * -0.5;
  reloadRot += sprintK * -0.25;

  // Lower and cant the weapon during the low, fast slide pose.
  if (player.sliding) {
    py -= 0.075;
    px += Math.sin(player.bobPhase) * 0.025;
    reloadRot += 0.18;
    reloadRoll += Math.sin(player.bobPhase) * 0.08;
  }

  // melee animation
  if (player.meleeAnim > 0) {
    const k = player.meleeAnim;
    pz += Math.sin(k * Math.PI) * 0.25;
    reloadRoll += Math.sin(k * Math.PI) * 0.9;
  }

  // sway + bob
  const bobK = (1 - ads * 0.8) * (SETTINGS.bob ? 1 : 0);
  const hsp = Math.hypot(player.vel.x, player.vel.z);
  const bx = Math.cos(player.bobPhase) * (hsp / CFG.sprintSpeed) * 0.018 * bobK;
  const by = Math.sin(player.bobPhase * 2) * (hsp / CFG.sprintSpeed) * 0.016 * bobK;

  pz += player.viewKick * 1.5;
  const targetRotX = player.viewKick * 2.2 + reloadRot;
  gun.position.set(px + bx + player.swayX * (1 - ads * 0.85), py + by + player.swayY * (1 - ads * 0.85), pz);
  gun.rotation.set(targetRotX, -0.04 + player.viewKickRot * 0.7, reloadRoll);
  gun.visible = !player.deploying && !(def.scope && player.scope > 0.75);
}
