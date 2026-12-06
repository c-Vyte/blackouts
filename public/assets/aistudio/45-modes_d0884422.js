/* ------------------------------------------------------------
   GAME MODES — difficulty, Domination (flags), Gun Game (ladder)
   ------------------------------------------------------------ */

const DIFFICULTY = {
  recruit: { id: 'recruit', label: 'RECRUIT', skill: 0.72, dmg: 0.8,  react: 1.35 },
  regular: { id: 'regular', label: 'REGULAR', skill: 1.0,  dmg: 1.0,  react: 1.0 },
  veteran: { id: 'veteran', label: 'VETERAN', skill: 1.22, dmg: 1.15, react: 0.75 }
};

/* ============ shared HUD pieces ============ */
const MODEHUD = { root: null, dom: null, domChips: [], gg: null, labels: [] };

function setupModeHUD() {
  if (MODEHUD.root) return;
  const hud = document.getElementById('hud');
  const root = document.createElement('div');
  root.id = 'mode-hud';
  root.style.cssText = 'position:absolute;left:50%;top:78px;transform:translateX(-50%);text-align:center;pointer-events:none;';
  hud.appendChild(root);
  MODEHUD.root = root;

  const dom = document.createElement('div');
  dom.style.cssText = 'display:none;gap:8px;justify-content:center;';
  for (let i = 0; i < 3; i++) {
    const chip = document.createElement('div');
    chip.style.cssText = 'width:42px;height:42px;border-radius:8px;border:2px solid rgba(255,255,255,.35);background:rgba(6,10,12,.55);color:#fff;font-weight:800;font-size:20px;line-height:38px;';
    chip.textContent = 'ABC'[i];
    dom.appendChild(chip);
    MODEHUD.domChips.push(chip);
  }
  root.appendChild(dom);
  MODEHUD.dom = dom;

  const gg = document.createElement('div');
  gg.style.cssText = 'display:none;background:rgba(6,10,12,.6);border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:6px 14px;font-size:12px;letter-spacing:2px;color:#dfeee6;font-weight:700;';
  root.appendChild(gg);
  MODEHUD.gg = gg;
}

function resetModeHUD() {
  if (!MODEHUD.root) return;
  MODEHUD.dom.style.display = 'none';
  MODEHUD.gg.style.display = 'none';
  for (const l of MODEHUD.labels) { if (l.parentNode) l.parentNode.removeChild(l); }
  MODEHUD.labels = [];
}

/* ============ kill hook (called from damageBot / damagePlayer) ============ */
function registerKill(attacker, victim, weaponName) {
  if (G.mode && G.mode.gungame && attacker && attacker !== victim) gunGameKill(attacker, victim, weaponName);
}

/* ============ DOMINATION ============ */
const DOM = { root: null, flags: [], tick: 0, geo: null };
const DOM_RADIUS = 6.5;
const DOM_COLORS = { none: 0xb8bfc4, 0: TEAM_COLOR[0], 1: TEAM_COLOR[1] };

function findFreeSpot(x, z) {
  for (let r = 0; r < 14; r++) {
    for (let a = 0; a < (r === 0 ? 1 : 12); a++) {
      const px = x + Math.cos(a / 12 * 6.283) * r * 2, pz = z + Math.sin(a / 12 * 6.283) * r * 2;
      const i = navIndex(px, pz);
      if (i >= 0 && !NAV.blocked[i]) {
        // want a clear patch, not a gap between walls: check the neighbours too
        let ok = true;
        for (const [ox, oz] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const j = navIndex(px + ox, pz + oz);
          if (j < 0 || NAV.blocked[j]) { ok = false; break; }
        }
        if (ok) return navCellCenter(i);
      }
    }
  }
  return new V3(x, 0, z);
}

function disposeDomination() {
  if (DOM.root && DOM.root.parent) DOM.root.parent.remove(DOM.root);
  DOM.root = null; DOM.flags = []; G.flags = [];
}

function initDomination() {
  disposeDomination();
  DOM.root = new THREE.Group();
  scene.add(DOM.root);
  DOM.tick = 0;
  MODEHUD.dom.style.display = 'flex';
  const pts = G.map.flags;
  for (let i = 0; i < pts.length; i++) {
    const c = findFreeSpot(pts[i][0], pts[i][1]);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.2, 8), new THREE.MeshStandardMaterial({ color: 0xcfd4d8, roughness: 0.4, metalness: 0.7 }));
    pole.position.set(c.x, 2.6, c.z);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.05), new THREE.MeshBasicMaterial({ color: DOM_COLORS.none, side: THREE.DoubleSide }));
    cloth.position.set(c.x + 0.85, 4.6, c.z);
    const ring = new THREE.Mesh(new THREE.RingGeometry(DOM_RADIUS - 0.3, DOM_RADIUS, 48), new THREE.MeshBasicMaterial({ color: DOM_COLORS.none, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(c.x, 0.06, c.z);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 36, 10, 1, true), new THREE.MeshBasicMaterial({ color: DOM_COLORS.none, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.set(c.x, 18, c.z);
    DOM.root.add(pole); DOM.root.add(cloth); DOM.root.add(ring); DOM.root.add(beam);
    const label = document.createElement('div');
    label.style.cssText = 'position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:rgba(6,10,12,.6);border:2px solid #fff;color:#fff;font-weight:800;font-size:18px;line-height:30px;text-align:center;';
    label.textContent = 'ABC'[i];
    document.getElementById('hud').appendChild(label);
    MODEHUD.labels.push(label);
    DOM.flags.push({ name: 'ABC'[i], x: c.x, z: c.z, owner: -1, capTeam: -1, prog: 0, cloth, ring, beam, label, lastOwner: -1 });
  }
  G.flags = DOM.flags;
}

function domPresence(f) {
  let blue = 0, red = 0;
  for (const e of G.targets) {
    if (!e.alive) continue;
    if (Math.hypot(e.pos.x - f.x, e.pos.z - f.z) > DOM_RADIUS || Math.abs(e.pos.y - 0) > 3.5) continue;
    if (e.team === TEAM.BLUE) blue++; else red++;
  }
  return [blue, red];
}

function updateDomination(dt) {
  if (!DOM.flags.length) return;
  const tmp = new V3();
  for (let i = 0; i < DOM.flags.length; i++) {
    const f = DOM.flags[i];
    const pr = domPresence(f);
    const present = pr[0] > 0 && pr[1] > 0 ? -1 : pr[0] > 0 ? 0 : pr[1] > 0 ? 1 : -1;
    const n = present === 0 ? pr[0] : present === 1 ? pr[1] : 0;
    if (present >= 0) {
      if (f.owner === present && f.capTeam < 0) {
        f.prog = 1;
      } else if (f.capTeam !== present) {
        f.prog -= 0.35 * dt;                           // undo the other team's progress first
        if (f.prog <= 0) { f.prog = 0; f.capTeam = present; }
      } else {
        f.prog += 0.2 * dt * (1 + 0.4 * (Math.min(n, 4) - 1));
        if (f.prog >= 1) {
          f.prog = 1;
          const prev = f.owner;
          f.owner = present;
          f.capTeam = -1;
          if (present === player.team) HUD.centerMessage('FLAG ' + f.name + ' CAPTURED', 'Your team holds it', 1.6);
          else if (prev === player.team) HUD.centerMessage('FLAG ' + f.name + ' LOST', 'Take it back', 1.6);
          Audio2.uav();
        }
      }
    } else if (f.capTeam >= 0 && f.owner >= 0 && f.capTeam !== f.owner) {
      // nobody on it: capture progress slowly decays and the owner keeps the flag
      f.prog = Math.max(0, f.prog - 0.1 * dt);
      if (f.prog <= 0) f.capTeam = -1;
    }

    // visuals
    const showTeam = f.capTeam >= 0 ? f.capTeam : f.owner;
    const col = showTeam >= 0 ? TEAM_COLOR[showTeam] : DOM_COLORS.none;
    f.cloth.material.color.setHex(col);
    f.ring.material.color.setHex(col);
    f.beam.material.color.setHex(col);
    f.ring.material.opacity = f.capTeam >= 0 ? 0.35 + 0.3 * Math.abs(Math.sin(G.time * 5)) : 0.5;
    f.cloth.position.y = 4.6 - (f.owner >= 0 && f.capTeam < 0 ? 0 : (1 - f.prog) * 1.2);

    // HUD chip
    const chip = MODEHUD.domChips[i];
    if (chip) {
      const c = showTeam >= 0 ? '#' + TEAM_COLOR[showTeam].toString(16).padStart(6, '0') : 'rgba(6,10,12,.55)';
      chip.style.background = f.capTeam >= 0 ? 'linear-gradient(0deg,' + c + ' ' + Math.round(f.prog * 100) + '%, rgba(6,10,12,.55) ' + Math.round(f.prog * 100) + '%)' : c;
    }
    // floating letter
    if (f.label && camera) {
      tmp.set(f.x, 6.2, f.z).project(camera);
      if (tmp.z < 1 && tmp.z > -1) {
        f.label.style.display = 'block';
        f.label.style.left = ((tmp.x * 0.5 + 0.5) * window.innerWidth) + 'px';
        f.label.style.top = ((-tmp.y * 0.5 + 0.5) * window.innerHeight) + 'px';
        const lc = showTeam >= 0 ? '#' + TEAM_COLOR[showTeam].toString(16).padStart(6, '0') : '#ffffff';
        f.label.style.borderColor = lc;
      } else f.label.style.display = 'none';
    }
  }
  // score ticks: owned flags pay out every few seconds
  DOM.tick += dt;
  if (DOM.tick >= 2.5) {
    DOM.tick = 0;
    for (const f of DOM.flags) if (f.owner >= 0) addTeamScore(f.owner, 1);
  }
}

/* ============ GUN GAME ============ */
const GUN_LADDER = ['pistol', 'revolver', 'shotgun', 'smg', 'burst', 'ar', 'lmg', 'dmr', 'sniper'];

function gunGameEquip(e) {
  const id = GUN_LADDER[Math.min(e.level || 0, GUN_LADDER.length - 1)];
  if (e.isPlayer) {
    player.slots = [makeSlot(id)];
    player.slotIdx = 0;
    player.burstLeft = 0;
    player.reloading = false;
    HUD.el.reloadBar.classList.remove('show');
    attachViewModel();
  } else {
    e.wdef = WEAPONS[id];
    e.mag = e.wdef.mag;
    e.reloading = false;
  }
}

function gunGameInit() {
  player.level = 0;
  for (const b of G.bots) { b.level = 0; gunGameEquip(b); }
  gunGameEquip(player);
  MODEHUD.gg.style.display = 'block';
  updateGunGameHUD();
}

function gunGameKill(attacker, victim, weaponName) {
  attacker.level = (attacker.level || 0) + 1;
  if (attacker.level >= GUN_LADDER.length) {
    endMatch(!!attacker.isPlayer, attacker.name + ' finished the weapon ladder');
    return;
  }
  gunGameEquip(attacker);
  if (attacker.isPlayer) {
    HUD.centerMessage('LEVEL ' + (attacker.level + 1), WEAPONS[GUN_LADDER[attacker.level]].name, 1.4);
    Audio2.uav();
  }
  updateGunGameHUD();
}

function gunGameLeader() {
  let best = null;
  for (const b of G.bots) if (!best || (b.level || 0) > (best.level || 0)) best = b;
  return best;
}

function updateGunGameHUD() {
  if (!MODEHUD.gg) return;
  const lv = player.level || 0;
  const next = GUN_LADDER[lv + 1] ? WEAPONS[GUN_LADDER[lv + 1]].name : 'FINAL KILL';
  const lead = gunGameLeader();
  MODEHUD.gg.textContent = 'LEVEL ' + (lv + 1) + '/' + GUN_LADDER.length + '  ·  NEXT: ' + next + (lead ? '  ·  LEADER ' + lead.name + ' ' + ((lead.level || 0) + 1) : '');
}

/* ============ per-mode lifecycle ============ */
function modeStart() {
  setupModeHUD();
  resetModeHUD();
  disposeDomination();
  G.intel = [null, null];
  G.noise = null;
  if (G.mode.id === 'dom') initDomination();
  if (G.mode.gungame) gunGameInit();
}

function modeUpdate(dt) {
  if (G.mode.id === 'dom') updateDomination(dt);
}

function modeEnd() {
  resetModeHUD();
  disposeDomination();
}
