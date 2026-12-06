
/* ------------------------------------------------------------
   HUD
   ------------------------------------------------------------ */
const HUD = {
  el: {},
  hitT: 0,
  hitHead: false,
  hitKill: false,
  hurtT: 0,
  lastAmmo: '',
  lastHealth: -1,
  lastScore: '',
  lastTimer: -1,
  lastGrenades: -1,
  killfeed: [],
  feedEl: null,
  feedItems: [],
  centerMsg: null,
  centerMsgT: 0,
  dirArrows: [],
  streakMsg: null,
  streakT: 0,

  build() {
    const el = this.el;
    const $ = id => document.getElementById(id);
    el.root = $('hud');
    el.cross = $('crosshair');
    el.crossLines = $('crosshair').querySelectorAll('.cl');
    el.hit = $('hitmarker');
    el.hitLines = $('hitmarker').querySelectorAll('.hl');
    el.healthFill = $('health-fill');
    el.healthNum = $('health-num');
    el.armor = $('armor-num');
    el.ammoMag = $('ammo-mag');
    el.ammoRes = $('ammo-res');
    el.weaponName = $('weapon-name');
    el.weaponClass = $('weapon-class');
    el.reloadBar = $('reload-bar');
    el.reloadWrap = $('reload-wrap');
    el.scoreBlue = $('score-blue');
    el.scoreRed = $('score-red');
    el.timer = $('match-timer');
    el.modeName = $('mode-name');
    el.feed = $('killfeed');
    el.center = $('center-msg');
    el.streak = $('streak-msg');
    el.hurt = $('hurt-vignette');
    el.dirWrap = $('damage-dir');
    el.grenades = $('grenade-count');
    el.streaks = $('streak-panel');
    el.streakSlots = $('streak-slots');
    el.deathScreen = $('death-screen');
    el.deathKiller = $('death-killer');
    el.respawnTimer = $('respawn-timer');
    el.shield = $('spawn-shield');
    el.slide = $('slide-indicator');
    el.parachute = $('parachute-overlay');
    el.dropAltitude = $('drop-altitude');
    el.scope = $('scope-overlay');
    el.scopeCircle = $('scope-circle');
    el.scopeLines = $('scope-lines');
    el.radar = $('radar-canvas');
    el.radarCtx = el.radar.getContext('2d');
    el.radarWrap = $('radar-wrap');
    el.uav = $('uav-status');
    el.hitDir = $('hit-dir');
    el.pauseMenu = $('pause-menu');
    el.endScreen = $('end-screen');
    el.endTitle = $('end-title');
    el.endSub = $('end-sub');
    el.endStats = $('end-stats');
    el.menu = $('main-menu');
    el.loading = $('loading-screen');
    el.loadBar = $('load-bar-fill');
    el.loadText = $('load-text');
    el.hud = $('hud');

    // damage direction arrows pool
    for (let i = 0; i < 4; i++) {
      const d = document.createElement('div');
      d.className = 'dir-arrow';
      d.style.display = 'none';
      el.dirWrap.appendChild(d);
      this.dirArrows.push(d);
    }
    this.dirIdx = 0;

    // killfeed items
    this.feedEl = el.feed;
  },

  showMenu() { this.el.menu.style.display = 'flex'; this.el.hud.style.display = 'none'; },
  hideMenu() { this.el.menu.style.display = 'none'; this.el.hud.style.display = 'block'; },
  showLoading() { this.el.loading.style.display = 'flex'; },
  hideLoading() { this.el.loading.style.display = 'none'; },

  setLoading(pct, text) {
    this.el.loadBar.style.width = pct + '%';
    if (text) this.el.loadText.textContent = text;
  },

  updateCrosshair() {
    const spreadPx = 6 + currentSpread() * 420 * (1 - player.ads * 0.6);
    const gap = clamp(spreadPx, 4, 46);
    const color = SETTINGS.crosshair;
    const lines = this.el.crossLines;
    lines[0].style.transform = `translate(-50%,-50%) translateY(-${gap}px)`;
    lines[1].style.transform = `translate(-50%,-50%) translateY(${gap}px)`;
    lines[2].style.transform = `translate(-50%,-50%) translateX(-${gap}px)`;
    lines[3].style.transform = `translate(-50%,-50%) translateX(${gap}px)`;
    for (const l of lines) { l.style.background = color; l.style.boxShadow = `0 0 4px ${color}`; }
    this.el.cross.style.opacity = player.ads > 0.85 ? 0.25 : 1;
    this.el.hit.style.opacity = this.hitT > 0 ? 1 : 0;
    const hc = this.hitKill ? '#ff4444' : this.hitHead ? '#ffd24a' : '#ffffff';
    for (const l of this.el.hitLines) { l.style.background = hc; l.style.boxShadow = `0 0 5px ${hc}`; }
  },

  hurtFlash() {
    this.hurtT = 1;
  },

  damageDirection(attackerPos) {
    const el = this.dirArrows[this.dirIdx++ % this.dirArrows.length];
    const ang = Math.atan2(attackerPos.x - player.pos.x, attackerPos.z - player.pos.z);
    let rel = ang - player.yaw;
    rel = ((rel + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    el.style.display = 'block';
    el.style.transform = `translate(-50%,-50%) rotate(${-rel}rad) translateY(-120px)`;
    el.dataset.t = 1;
  },

  centerMessage(text, sub, dur) {
    this.el.center.innerHTML = `<div class="cm-main">${text}</div>${sub ? `<div class="cm-sub">${sub}</div>` : ''}`;
    this.el.center.style.display = 'block';
    this.centerMsgT = dur || 2.4;
  },

  streakMessage(text) {
    this.el.streak.textContent = text;
    this.el.streak.style.display = 'block';
    this.streakT = 2.6;
  },

  showDeath(killer, secs) {
    this.el.deathKiller.textContent = killer;
    this.el.deathScreen.style.display = 'flex';
    this.el.respawnTimer.textContent = secs.toFixed(1);
  },
  hideDeath() { this.el.deathScreen.style.display = 'none'; },

  spawnShield(on) { this.el.shield.style.display = on ? 'block' : 'none'; },

  update(dt) {
    // hitmarker fade
    if (this.hitT > 0) this.hitT -= dt * 3.2;
    if (this.hurtT > 0) this.hurtT -= dt * 1.6;
    this.el.hurt.style.opacity = Math.max(0, this.hurtT) * 0.75;

    // damage direction fade
    for (const d of this.dirArrows) {
      if (d.style.display === 'none') continue;
      const t = parseFloat(d.dataset.t || 0) - dt * 1.4;
      if (t <= 0) { d.style.display = 'none'; }
      else { d.dataset.t = t; d.style.opacity = Math.min(1, t * 2); }
    }

    // center message
    if (this.centerMsgT > 0) {
      this.centerMsgT -= dt;
      if (this.centerMsgT <= 0) this.el.center.style.display = 'none';
    }
    if (this.streakT > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) this.el.streak.style.display = 'none';
    }

    // killfeed
    this.updateKillfeed(dt);

    // respawn countdown
    if (!player.alive && G.running) {
      this.el.respawnTimer.textContent = Math.max(0, player.respawnAt - G.time).toFixed(1);
    }

    // timer + scores
    const t = Math.max(0, G.matchTime);
    const mm = Math.floor(t / 60), ss = Math.floor(t % 60);
    const tstr = `${mm}:${ss.toString().padStart(2, '0')}`;
    if (tstr !== this.lastTimer) { this.lastTimer = tstr; this.el.timer.textContent = tstr; }
    const sc = `${G.scores[0]}|${G.scores[1]}`;
    if (sc !== this.lastScore) {
      this.lastScore = sc;
      this.el.scoreBlue.textContent = G.scores[0];
      this.el.scoreRed.textContent = G.scores[1];
    }

    // crosshair + scope
    this.updateCrosshair();
    const scopeK = player.scope || 0;
    this.el.scope.style.display = scopeK > 0.02 ? 'block' : 'none';
    if (scopeK > 0.02) {
      this.el.scope.style.opacity = scopeK;
      this.el.scopeCircle.style.width = this.el.scopeCircle.style.height = (window.innerHeight * 0.86) + 'px';
      this.el.scopeLines.style.opacity = scopeK;
    }

    // UAV status
    if (G.uavUntil > G.time) {
      this.el.uav.style.display = 'block';
      this.el.uav.textContent = 'UAV ACTIVE — ' + Math.ceil(G.uavUntil - G.time) + 's';
    } else {
      this.el.uav.style.display = 'none';
    }

    if (this.el.slide) this.el.slide.style.display = player.sliding ? 'block' : 'none';

    // Parachute insertion HUD
    if (this.el.parachute) {
      this.el.parachute.style.display = player.deploying ? 'block' : 'none';
      if (player.deploying && this.el.dropAltitude) {
        this.el.dropAltitude.textContent = Math.max(0, Math.ceil(player.pos.y)) + ' M';
      }
    }

    // streak panel
    this.updateStreakPanel();

    // controller connected indicator
    if (!this._padBadge) {
      const b = document.createElement('div');
      b.style.cssText = 'position:absolute;left:14px;top:14px;display:none;background:rgba(6,10,12,.55);border:1px solid rgba(255,255,255,.15);border-radius:6px;padding:4px 9px;font-size:11px;letter-spacing:1px;color:#9fe8c9;';
      b.textContent = '🎮 CONTROLLER';
      this.el.root.appendChild(b);
      this._padBadge = b;
    }
    this._padBadge.style.display = PAD.connected ? 'block' : 'none';
  },

  updateKillfeed(dt) {
    // prune old
    for (let i = G.killfeed.length - 1; i >= 0; i--) {
      G.killfeed[i].t -= dt;
      if (G.killfeed[i].t <= 0) G.killfeed.splice(i, 1);
    }
    const want = G.killfeed.slice(-5);
    // rebuild if changed
    const sig = want.map(k => k.killer + '>' + k.victim + k.t.toFixed(0)).join('|');
    if (sig !== this.feedSig) {
      this.feedSig = sig;
      this.el.feed.innerHTML = '';
      for (const k of want) {
        const div = document.createElement('div');
        div.className = 'feed-item';
        const kc = k.killerTeam === TEAM.BLUE ? '#6fd3ff' : '#ff8a7a';
        const vc = k.victimTeam === TEAM.BLUE ? '#6fd3ff' : '#ff8a7a';
        div.innerHTML = `<span style="color:${kc}">${k.killer}</span> <span class="feed-weapon">${k.weapon}${k.head ? ' ⌖' : ''}</span> <span style="color:${vc}">${k.victim}</span>`;
        this.el.feed.appendChild(div);
      }
    }
  },

  updateStreakPanel() {
    const s = player.streak;
    const slots = this.el.streakSlots.children;
    const defs = [
      { need: 3, label: 'UAV', desc: '3 kills' },
      { need: 5, label: 'PREDATOR', desc: '5 kills' },
      { need: 7, label: 'NUKE', desc: '7 kills' }
    ];
    for (let i = 0; i < 3; i++) {
      const d = defs[i];
      const el = slots[i];
      const got = s >= d.need;
      el.className = 'streak-slot' + (got ? ' got' : '');
      el.innerHTML = `<b>${d.label}</b><small>${got ? 'READY' : d.desc}</small>`;
    }
    this.el.streaks.style.display = s > 0 ? 'block' : 'none';
  },

  updateRadar() {
    const ctx = this.el.radarCtx;
    const W = this.el.radar.width, H = this.el.radar.height;
    const cx = W / 2, cy = H / 2, R = W / 2 - 6;
    ctx.clearRect(0, 0, W, H);
    // bg
    ctx.fillStyle = 'rgba(8,18,14,0.72)';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(90,255,170,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.55, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // sweep
    const sweep = (G.time * 1.6) % (Math.PI * 2);
    const grad = ctx.createConicGradient ? null : null;
    ctx.strokeStyle = 'rgba(120,255,190,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * R, cy + Math.sin(sweep) * R); ctx.stroke();

    const range = 42;
    const uav = G.uavUntil > G.time;
    for (const e of G.targets) {
      if (e === player || !e.alive) continue;
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      const show = uav || (G.radarPing && G.radarPing.includes(e));
      if (!show && d > range) continue;
      if (!show) continue;
      // rotate so up = facing
      const ang = Math.atan2(dx, dz) - player.yaw;
      const rr = clamp(d / range, 0, 1) * (R - 4);
      const px = cx + Math.sin(ang) * rr;
      const py = cy - Math.cos(ang) * rr;
      const enemy = isEnemy(player, e);
      ctx.fillStyle = enemy ? '#ff5a48' : '#38b4ff';
      ctx.beginPath(); ctx.arc(px, py, enemy ? 3.4 : 2.6, 0, 7); ctx.fill();
    }
    // player arrow
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx - 4, cy + 5); ctx.lineTo(cx + 4, cy + 5);
    ctx.closePath(); ctx.fill();
  }
};

/* ------- HUD helper functions used by gameplay ------- */
function showHitmarker(head, kill) {
  HUD.hitT = 1;
  HUD.hitHead = !!head;
  HUD.hitKill = !!kill;
}

function refreshAmmoHUD() {
  const s = curSlot();
  if (!s) return;
  HUD.el.ammoMag.textContent = s.mag;
  HUD.el.ammoRes.textContent = s.reserve;
  HUD.el.ammoMag.classList.toggle('low', s.mag <= Math.ceil(s.def.mag * 0.3));
  HUD.el.ammoMag.classList.toggle('empty', s.mag === 0);
  HUD.el.weaponName.textContent = s.def.name;
  HUD.el.weaponClass.textContent = s.def.cls;
}

function updateAmmoHUDThrottled() {
  const s = curSlot();
  if (!s) return;
  const key = s.mag + '/' + s.reserve + '/' + s.id;
  if (key !== HUD.lastAmmo) { HUD.lastAmmo = key; refreshAmmoHUD(); }
}

function updateHealthHUD() {
  const hp = Math.ceil(player.hp);
  if (hp === HUD.lastHealth) return;
  HUD.lastHealth = hp;
  HUD.el.healthNum.textContent = hp;
  HUD.el.healthFill.style.width = clamp(hp, 0, 100) + '%';
  HUD.el.healthFill.style.background = hp > 50 ? 'linear-gradient(90deg,#2ee6a8,#7dffce)' : hp > 25 ? 'linear-gradient(90deg,#ffb03a,#ffd24a)' : 'linear-gradient(90deg,#ff4444,#ff7a5c)';
  HUD.el.healthNum.style.color = hp <= 25 ? '#ff6b5c' : '#eafff5';
}

function updateGrenadeHUD() {
  HUD.el.grenades.textContent = player.grenades;
}

function shakeCamera(amount, decay) {
  G.shake = Math.min(1.4, (G.shake || 0) + amount);
}

function onPlayerKill(victim, head) {
  addTeamScore(player.team, 1);
  player.kills++;
  if (head) player.headshots++;
  player.streak++;
  Audio2.kill();
  HUD.centerMessage(head ? 'HEADSHOT' : 'ELIMINATED', victim.name + ' down', 1.1);
  // killstreaks (off in Gun Game)
  if (G.mode.gungame) {
    // no streak rewards
  } else if (player.streak === 3) {
    G.uavUntil = G.time + 14;
    Audio2.uav();
    HUD.streakMessage('UAV ONLINE — ENEMIES MARKED ON RADAR');
  } else if (player.streak === 5) {
    predatorStrike();
    HUD.streakMessage('PREDATOR MISSILE AWAY');
  } else if (player.streak === 7) {
    nuke();
    HUD.streakMessage('TACTICAL NUKE INBOUND');
  } else if (player.streak > 0 && player.streak % 3 === 0) {
    G.uavUntil = G.time + 14;
    HUD.streakMessage('UAV RE-DEPLOYED');
  }
  updateScoreboard();
}

function predatorStrike() {
  const enemies = G.targets.filter(e => e.isBot && e.alive && isEnemy(player, e));
  if (!enemies.length) return;
  const t = enemies[Math.floor(Math.random() * enemies.length)];
  const pos = new V3(t.pos.x, t.pos.y + 1, t.pos.z);
  explode(pos, 9, 160, player);
}

function nuke() {
  const enemies = G.targets.filter(e => e.isBot && e.alive && isEnemy(player, e));
  for (const e of enemies) {
    const pos = new V3(e.pos.x, e.pos.y + 1, e.pos.z);
    explode(pos, 14, 220, player);
  }
  HUD.centerMessage('TACTICAL NUKE', 'Enemy team neutralized', 3);
}

function addTeamScore(team, n) {
  if (G.mode.ffa) {
    // in FFA the "team" is the killer's own score
    G.scores[team] = (G.scores[team] || 0) + n;
    return;
  }
  G.scores[team] = (G.scores[team] || 0) + n;
}

function updateScoreboard() {
  // handled by HUD.update each frame
}

/* ------------------------------------------------------------
   INPUT
   ------------------------------------------------------------ */
const INPUT = {
  forward: false, back: false, left: false, right: false,
  jump: false, sprint: false, crouch: false,
  fire: false, firePressed: false,
  aim: false, reload: false,
  lookX: 0, lookY: 0,
  lookSource: null,  // 'mouse' | 'pad' — which device produced this frame's look delta, for aim assist
  locked: false,
  fallbackLook: false,
  fallbackX: 0, fallbackY: 0, fallbackHasPos: false,
  esc: false
};

// Raw keyboard/mouse state. INPUT.* above is the combined result the rest of
// the game reads; pollGamepad() merges KEY/MOUSE with the controller every
// frame so either input method (or both at once) works.
const KEY = { forward: false, back: false, left: false, right: false, sprint: false, crouch: false };
const MOUSE = { fire: false, aim: false };
const PAD = { connected: false, forward: false, back: false, left: false, right: false, sprint: false, crouch: false, fire: false, aim: false };
const GP_DEADZONE = 0.18;
const GP_LOOK_SPEED = 2200; // "mouse pixels per second" equivalent at full stick deflection, scaled by SETTINGS.sens like the mouse is
let gpPrevButtons = {};

// repeat-aware directional stepper for menu navigation: fires once on press,
// then again if held, after an initial delay and then at a steady interval
let navClock = 0;
const NAVX = { last: 0, repeatAt: 0 };
const NAVY = { last: 0, repeatAt: 0 };
function stepDir(state, dir, now, onFire) {
  if (dir !== state.last) {
    state.last = dir;
    if (dir !== 0) { onFire(dir); state.repeatAt = now + 0.4; }
  } else if (dir !== 0 && now >= state.repeatAt) {
    onFire(dir);
    state.repeatAt = now + 0.16;
  }
}

function gpAxis(v) {
  if (Math.abs(v) < GP_DEADZONE) return 0;
  const sign = v > 0 ? 1 : -1;
  return sign * (Math.abs(v) - GP_DEADZONE) / (1 - GP_DEADZONE);
}

// Standard-mapping gamepad: left stick move, right stick look, triggers
// fire/aim, face buttons for jump/reload/switch, bumpers for melee/grenade,
// Start to pause (or deploy/resume from the menus), L3 to sprint.
function pollGamepad(dt) {
  navClock += dt;
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  let gp = null;
  for (let i = 0; i < pads.length; i++) { if (pads[i]) { gp = pads[i]; break; } }
  PAD.connected = !!gp;

  if (!gp) {
    PAD.forward = PAD.back = PAD.left = PAD.right = PAD.sprint = PAD.crouch = PAD.fire = PAD.aim = false;
    gpPrevButtons = {};
    NAVX.last = 0; NAVY.last = 0;
  } else {
    const held = i => { const b = gp.buttons[i]; return !!(b && (b.pressed || b.value > 0.5)); };
    const edge = i => { const now = held(i); const was = !!gpPrevButtons[i]; gpPrevButtons[i] = now; return now && !was; };

    const lx = gpAxis(gp.axes[0] || 0), ly = gpAxis(gp.axes[1] || 0);
    const rx = gpAxis(gp.axes[2] || 0), ry = gpAxis(gp.axes[3] || 0);

    const active = G.running && !G.paused;
    PAD.forward = active && ly < 0;
    PAD.back = active && ly > 0;
    PAD.left = active && lx < 0;
    PAD.right = active && lx > 0;
    PAD.crouch = active && held(1);   // B
    PAD.sprint = active && held(10);  // L3 click
    PAD.aim = active && held(6);      // LT
    PAD.fire = active && held(7);     // RT

    if (active && (rx || ry)) {
      INPUT.lookX += rx * GP_LOOK_SPEED * SETTINGS.sens * dt / 1.0;
      INPUT.lookY += ry * GP_LOOK_SPEED * SETTINGS.sens * dt / 1.0;
      INPUT.lookSource = 'pad';
    }

    const aPressed = edge(0), startPressed = edge(9);
    if (active) {
      if (aPressed) INPUT.jump = true;
      if (edge(2)) INPUT.reload = true;                                   // X
      if (edge(3)) switchWeapon(player.slotIdx === 0 ? 1 : 0);            // Y
      if (edge(4)) melee();                                               // LB
      if (edge(5)) throwGrenade();                                        // RB
      if (held(7) && !gpPrevButtons.rtHeld) INPUT.firePressed = true;
      gpPrevButtons.rtHeld = held(7);
      if (edge(14)) switchWeapon(0);                                      // D-pad left
      if (edge(15)) switchWeapon(1);                                      // D-pad right
      if (startPressed) togglePause();
    } else if (G.paused) {
      if (aPressed || startPressed) togglePause(false);
      NAVX.last = 0; NAVY.last = 0;
    } else {
      // main loadout menu: D-pad/stick moves the focus ring, A confirms
      const dx = Math.abs(lx) > 0.5 ? Math.sign(lx) : (held(14) ? -1 : held(15) ? 1 : 0);
      const dy = Math.abs(ly) > 0.5 ? Math.sign(ly) : (held(12) ? -1 : held(13) ? 1 : 0);
      stepDir(NAVX, dx, navClock, d => menuMoveIndex(d));
      stepDir(NAVY, dy, navClock, d => menuMoveGroup(d));
      if (startPressed) { const btn = document.getElementById('btn-deploy'); if (btn) btn.click(); }
      else if (aPressed) menuActivate();
    }
  }

  INPUT.forward = KEY.forward || PAD.forward;
  INPUT.back = KEY.back || PAD.back;
  INPUT.left = KEY.left || PAD.left;
  INPUT.right = KEY.right || PAD.right;
  INPUT.sprint = KEY.sprint || PAD.sprint;
  INPUT.crouch = KEY.crouch || PAD.crouch;
  INPUT.fire = MOUSE.fire || PAD.fire;
  INPUT.aim = MOUSE.aim || PAD.aim;
}

function setupInput(canvas) {
  const el = canvas;

  document.addEventListener('keydown', e => {
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': KEY.forward = true; break;
      case 'KeyS': case 'ArrowDown': KEY.back = true; break;
      case 'KeyA': case 'ArrowLeft': KEY.left = true; break;
      case 'KeyD': case 'ArrowRight': KEY.right = true; break;
      case 'Space': INPUT.jump = true; e.preventDefault(); break;
      case 'ShiftLeft': case 'ShiftRight': KEY.sprint = true; break;
      case 'KeyC': case 'ControlLeft': KEY.crouch = true; break;
      case 'KeyR': INPUT.reload = true; break;
      case 'KeyG': throwGrenade(); break;
      case 'KeyF': melee(); break;
      case 'Digit1': switchWeapon(0); break;
      case 'Digit2': switchWeapon(1); break;
      case 'KeyQ': switchWeapon(player.slotIdx === 0 ? 1 : 0); break;
      case 'KeyP': case 'Escape': togglePause(); break;
      case 'KeyM': SETTINGS.volume = SETTINGS.volume > 0 ? 0 : 0.65; Audio2.setVolume(SETTINGS.volume); break;
    }
  });
  document.addEventListener('keyup', e => {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': KEY.forward = false; break;
      case 'KeyS': case 'ArrowDown': KEY.back = false; break;
      case 'KeyA': case 'ArrowLeft': KEY.left = false; break;
      case 'KeyD': case 'ArrowRight': KEY.right = false; break;
      case 'ShiftLeft': case 'ShiftRight': KEY.sprint = false; break;
      case 'KeyC': case 'ControlLeft': KEY.crouch = false; break;
    }
  });

  document.addEventListener('mousemove', e => {
    if (INPUT.locked) {
      INPUT.lookX += e.movementX || 0;
      INPUT.lookY += e.movementY || 0;
      INPUT.lookSource = 'mouse';
      return;
    }
    // Pointer-lock is blocked in some embedded previews. Use regular mouse
    // movement as a fallback so aiming still works with the cursor visible.
    if (INPUT.fallbackLook && G.running && !G.paused) {
      if (!INPUT.fallbackHasPos) {
        INPUT.fallbackX = e.clientX;
        INPUT.fallbackY = e.clientY;
        INPUT.fallbackHasPos = true;
        return;
      }
      INPUT.lookX += e.clientX - INPUT.fallbackX;
      INPUT.lookY += e.clientY - INPUT.fallbackY;
      INPUT.lookSource = 'mouse';
      INPUT.fallbackX = e.clientX;
      INPUT.fallbackY = e.clientY;
    }
  });

  document.addEventListener('mousedown', e => {
    if (!INPUT.locked && !(INPUT.fallbackLook && G.running && !G.paused)) return;
    if (e.button === 0) { MOUSE.fire = true; INPUT.firePressed = true; }
    if (e.button === 2) MOUSE.aim = true;
  });
  document.addEventListener('mouseup', e => {
    if (e.button === 0) MOUSE.fire = false;
    if (e.button === 2) MOUSE.aim = false;
  });
  document.addEventListener('contextmenu', e => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    const wasLocked = INPUT.locked;
    INPUT.locked = document.pointerLockElement === el;
    if (INPUT.locked) {
      INPUT.fallbackLook = false;
      INPUT.fallbackHasPos = false;
    } else if (wasLocked && G.running && !G.paused) {
      // Only pause when a previously locked pointer is actually released.
      togglePause(true);
    }
  });

  el.addEventListener('click', e => {
    if (!INPUT.locked && G.running && !G.paused) {
      INPUT.fallbackLook = true;
      INPUT.fallbackHasPos = true;
      INPUT.fallbackX = e.clientX;
      INPUT.fallbackY = e.clientY;
      lockPointer();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    INPUT.locked = false;
    if (G.running && !G.paused) INPUT.fallbackLook = true;
  });
}

function lockPointer() {
  const el = document.getElementById('game-canvas');
  // Enable drag/visible-cursor look immediately; successful pointer-lock
  // replaces it without requiring a second click.
  if (G.running && !G.paused) INPUT.fallbackLook = true;
  if (el && el.requestPointerLock) {
    try {
      const p = el.requestPointerLock();
      if (p && p.catch) p.catch(() => { INPUT.fallbackLook = G.running && !G.paused; });
    } catch (_) {
      INPUT.fallbackLook = G.running && !G.paused;
    }
  }
}

function togglePause(force) {
  if (!G.running) return;
  G.paused = force === true ? true : !G.paused;
  if (G.paused) {
    HUD.el.pauseMenu.style.display = 'flex';
    if (document.pointerLockElement) document.exitPointerLock();
  } else {
    HUD.el.pauseMenu.style.display = 'none';
    lockPointer();
  }
}

/* ------------------------------------------------------------
   MENUS
   ------------------------------------------------------------ */

/* ------- loadout / map / mode picker (cards are generated from game data) ------- */
const MENU = { mode: 'tdm', map: 'yard', diff: 'regular', primary: 'ar', secondary: 'pistol', atts: [] };

function weaponStats(d) {
  const eff = d.dmg * (d.pellets ? d.pellets * 0.7 : 1);
  const dmg = clamp(Math.pow(eff / 118, 0.6) * 100, 6, 100);
  const rate = clamp((d.rpm * (d.burst ? 0.55 : 1)) / 9.5, 6, 100);
  const rng = clamp(Math.pow(d.range / 200, 0.6) * 100, 8, 100);
  return { dmg, rate, rng };
}

function cardHTML(title, sub, stats) {
  let h = '<h4>' + title + '</h4><p>' + sub + '</p>';
  if (stats) {
    h += '<div class="weapon-stats">' +
      '<div><span>Damage</span><span class="bar"><i style="width:' + stats.dmg.toFixed(0) + '%"></i></span></div>' +
      '<div><span>Fire rate</span><span class="bar"><i style="width:' + stats.rate.toFixed(0) + '%"></i></span></div>' +
      '<div><span>Range</span><span class="bar"><i style="width:' + stats.rng.toFixed(0) + '%"></i></span></div></div>';
  }
  return h;
}

function pickCards(containerId, items, cardClass, selectedId, onPick) {
  const box = document.getElementById(containerId);
  if (!box) return;
  box.innerHTML = '';
  const nodes = [];
  for (const it of items) {
    const el = document.createElement('div');
    el.className = cardClass + (it.id === selectedId ? ' selected' : '');
    el.dataset.id = it.id;
    el.innerHTML = it.html;
    el.addEventListener('click', () => {
      nodes.forEach(n => n.classList.remove('selected'));
      el.classList.add('selected');
      onPick(it.id);
    });
    box.appendChild(el);
    nodes.push(el);
  }
}

function refreshAttachCards() {
  const box = document.getElementById('att-cards');
  if (!box) return;
  box.innerHTML = '';
  MENU.atts = MENU.atts.filter(a => attachAllowed(MENU.primary, a));
  for (const id of Object.keys(ATTACH)) {
    const a = ATTACH[id];
    const allowed = attachAllowed(MENU.primary, id);
    const on = MENU.atts.includes(id);
    const el = document.createElement('div');
    el.className = 'att-card' + (on ? ' selected' : '') + (allowed ? '' : ' disabled');
    el.innerHTML = '<h4>' + a.name + '</h4><p>' + (allowed ? a.desc : 'Not available on this weapon') + '</p>';
    el.addEventListener('click', () => {
      if (!allowed) return;
      const i = MENU.atts.indexOf(id);
      if (i >= 0) MENU.atts.splice(i, 1);
      else if (MENU.atts.length < MAX_ATTACH) MENU.atts.push(id);
      refreshAttachCards();
    });
    box.appendChild(el);
  }
  const cnt = document.getElementById('att-count');
  if (cnt) cnt.textContent = '(' + MENU.atts.length + '/' + MAX_ATTACH + ')';
  renderMenuFocus(); // this group's DOM was just rebuilt; keep the ring visible if it was here
}

/* ------- controller navigation for the loadout menu -------
   Lets a gamepad move a focus ring between the card groups (and finally
   the deploy button) without needing a mouse. Left/right (or the D-pad)
   moves within the current group and selects as you go for single-select
   groups (mode/map/diff/primary/secondary); up/down moves between groups.
   The attachments group is multi-select, so moving through it only shows
   the ring — A/the deploy button itself confirms (toggles) a card. */
const MENU_GROUPS = ['mode-cards', 'map-cards', 'diff-cards', 'primary-cards', 'att-cards', 'secondary-cards'];
const menuFocus = { group: 0, index: 0 };

function menuGroupNodes(g) {
  const box = document.getElementById(MENU_GROUPS[g]);
  if (!box) return [];
  return Array.from(box.children).filter(el => !el.classList.contains('disabled'));
}

function clearMenuFocus() {
  for (const id of MENU_GROUPS) {
    const box = document.getElementById(id);
    if (box) Array.from(box.children).forEach(el => el.classList.remove('focused'));
  }
  const btn = document.getElementById('btn-deploy');
  if (btn) btn.classList.remove('focused');
}

function renderMenuFocus() {
  clearMenuFocus();
  if (menuFocus.group >= MENU_GROUPS.length) {
    const btn = document.getElementById('btn-deploy');
    if (btn) { btn.classList.add('focused'); btn.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return;
  }
  const nodes = menuGroupNodes(menuFocus.group);
  if (!nodes.length) return;
  menuFocus.index = ((menuFocus.index % nodes.length) + nodes.length) % nodes.length;
  const el = nodes[menuFocus.index];
  el.classList.add('focused');
  el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function resetMenuFocus() {
  menuFocus.group = 0;
  menuFocus.index = 0;
  renderMenuFocus();
}

// move up/down between groups (and the final deploy stop); just moves the
// ring, never clicks, since the previously-selected card is already active
function menuMoveGroup(dir) {
  let g = menuFocus.group;
  for (let tries = 0; tries <= MENU_GROUPS.length; tries++) {
    const next = clamp(g + dir, 0, MENU_GROUPS.length);
    if (next === g) break;
    g = next;
    if (g === MENU_GROUPS.length || menuGroupNodes(g).length > 0) break;
  }
  menuFocus.group = g;
  menuFocus.index = 0;
  renderMenuFocus();
}

// move left/right within a group; single-select groups pick as you go,
// the multi-select attachments group just moves the ring (A toggles it)
function menuMoveIndex(dir) {
  if (menuFocus.group >= MENU_GROUPS.length) return;
  const nodes = menuGroupNodes(menuFocus.group);
  if (!nodes.length) return;
  menuFocus.index = ((menuFocus.index + dir) % nodes.length + nodes.length) % nodes.length;
  renderMenuFocus();
  if (MENU_GROUPS[menuFocus.group] !== 'att-cards') nodes[menuFocus.index].click();
}

// A button: confirm whatever's under the ring (toggles an attachment,
// re-picks a single-select card, or deploys)
function menuActivate() {
  if (menuFocus.group >= MENU_GROUPS.length) {
    const btn = document.getElementById('btn-deploy');
    if (btn) btn.click();
    return;
  }
  const nodes = menuGroupNodes(menuFocus.group);
  const el = nodes[menuFocus.index];
  if (el) el.click();
}

function buildMenus() {
  pickCards('mode-cards', Object.keys(MODES).map(id => ({ id, html: cardHTML(MODES[id].name, MODES[id].desc || '') })),
    'mode-card', MENU.mode, id => { MENU.mode = id; });
  pickCards('map-cards', MAP_ORDER.map(id => ({ id, html: cardHTML(MAPS[id].name, MAPS[id].desc + ' (' + MAPS[id].size + 'm)') })),
    'mode-card', MENU.map, id => { MENU.map = id; });
  pickCards('diff-cards', Object.keys(DIFFICULTY).map(id => ({ id, html: cardHTML(DIFFICULTY[id].label, id === 'recruit' ? 'Slower reactions, weaker aim.' : id === 'regular' ? 'The standard fight.' : 'Faster, sharper, hits harder.') })),
    'mode-card', MENU.diff, id => { MENU.diff = id; });
  pickCards('primary-cards', PRIMARIES.map(id => { const d = WEAPONS[id]; return { id, html: cardHTML(d.name, d.cls, weaponStats(d)) }; }),
    'weapon-card', MENU.primary, id => { MENU.primary = id; refreshAttachCards(); });
  pickCards('secondary-cards', SECONDARIES.map(id => { const d = WEAPONS[id]; return { id, html: cardHTML(d.name, d.cls, weaponStats(d)) }; }),
    'weapon-card', MENU.secondary, id => { MENU.secondary = id; });
  refreshAttachCards();
}

function setupMenus() {
  const $ = id => document.getElementById(id);

  buildMenus();
  resetMenuFocus();

  $('btn-deploy').addEventListener('click', () => {
    Audio2.init();
    Audio2.resume();
    startMatch(MENU.mode, MENU.primary, MENU.secondary, { patt: MENU.atts.slice(), map: MENU.map, diff: MENU.diff });
  });

  $('btn-resume').addEventListener('click', () => togglePause(false));
  $('btn-quit').addEventListener('click', quitToMenu);
  $('btn-restart').addEventListener('click', () => {
    HUD.el.endScreen.style.display = 'none';
    const L = G.loadout;
    startMatch(L.mode, L.primary, L.secondary, { patt: L.patt, map: L.map, diff: L.diff });
  });
  $('btn-menu2').addEventListener('click', quitToMenu);

  // settings bindings
  bindSetting('set-sens', v => SETTINGS.sens = v, () => SETTINGS.sens, 0.2, 3, 0.05);
  bindSetting('set-fov', v => SETTINGS.fov = v, () => SETTINGS.fov, 70, 110, 1);
  bindSetting('set-vol', v => { SETTINGS.volume = v; Audio2.setVolume(v); }, () => SETTINGS.volume, 0, 1, 0.05);
  bindSetting('set-quality', v => { SETTINGS.quality = Math.round(v); applyQuality(); }, () => SETTINGS.quality, 0, 2, 1);
  $('set-bob').addEventListener('change', e => SETTINGS.bob = e.target.checked);
  $('set-shadows').addEventListener('change', e => { SETTINGS.shadows = e.target.checked; applyQuality(); });
  $('set-invert').addEventListener('change', e => SETTINGS.invert = e.target.checked);
  $('set-aim-assist').addEventListener('change', e => SETTINGS.aimAssist = e.target.checked);
  $('set-cross').addEventListener('change', e => SETTINGS.crosshair = e.target.value);

  // how to play
  $('btn-how').addEventListener('click', () => $('how-panel').style.display = 'flex');
  $('btn-how-close').addEventListener('click', () => $('how-panel').style.display = 'none');
}

function bindSetting(id, setter, getter, min, max, step) {
  const el = document.getElementById(id);
  if (!el) return;
  el.min = min; el.max = max; el.step = step;
  el.value = getter();
  el.addEventListener('input', () => setter(parseFloat(el.value)));
}

function quitToMenu() {
  G.running = false;
  G.paused = false;
  HUD.el.pauseMenu.style.display = 'none';
  HUD.el.endScreen.style.display = 'none';
  HUD.hideDeath();
  HUD.showMenu();
  if (document.pointerLockElement) document.exitPointerLock();
  // clear bots
  for (const b of G.bots) { if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh); }
  G.bots = [];
  G.targets = G.targets.filter(t => t.isPlayer);
  FX.clear();
  G.killfeed = [];
  G.scores = [0, 0];
  modeEnd();
}
