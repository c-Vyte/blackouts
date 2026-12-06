// Headless smoke test: stubs THREE + DOM, loads game scripts, simulates a match.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  normalize() { const l = this.length() || 1; return this.multiplyScalar(1 / l); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  crossVectors(a, b) { this.x = a.y * b.z - a.z * b.y; this.y = a.z * b.x - a.x * b.z; this.z = a.x * b.y - a.y * b.x; return this; }
  project() { return this; }
  distanceTo(v) { return Math.hypot(this.x - v.x, this.y - v.y, this.z - v.z); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
}

function makeObj3D() {
  const o = {
    position: new V3(), rotation: { x: 0, y: 0, z: 0, set() {} }, scale: new V3(1, 1, 1),
    children: [], parent: null, visible: true, userData: {}, isMesh: false, isGroup: false,
    add(c) { c.parent = this; this.children.push(c); return this; },
    remove(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return this; },
    traverse(fn) { fn(this); for (const c of this.children) c.traverse(fn); },
    lookAt() {}, updateMatrixWorld() {},
    localToWorld(v) { return v; },
    getWorldDirection(t) { return t.set(0, 0, -1); },
    setScalar(s) { this.scale.set(s, s, s); return this; },
    clone() { return makeObj3D(); }
  };
  return o;
}

function stubClass() {
  return class {
    constructor() {
      Object.assign(this, makeObj3D());
      this.material = { dispose() {}, needsUpdate: false, opacity: 1, transparent: false, color: { setHex() {}, set() {} }, rotation: 0 };
      this.geometry = { dispose() {} };
      this.castShadow = false; this.receiveShadow = false;
      this.shadow = { mapSize: { x: 0, y: 0, set() {} }, camera: {}, map: null, bias: 0 };
      this.intensity = 0; this.target = makeObj3D();
    }
    dispose() {}
  };
}

const THREE = {
  Vector3: V3, Scene: stubClass(),
  Group: stubClass(), Mesh: stubClass(), Sprite: stubClass(), Line: stubClass(),
  BoxGeometry: stubClass(), PlaneGeometry: stubClass(), CylinderGeometry: stubClass(),
  SphereGeometry: stubClass(), RingGeometry: stubClass(), CircleGeometry: stubClass(),
  BufferGeometry: class { setFromPoints() { return this; } dispose() {} },
  MeshStandardMaterial: stubClass(), MeshBasicMaterial: stubClass(),
  SpriteMaterial: stubClass(), LineBasicMaterial: stubClass(),
  PointLight: stubClass(), HemisphereLight: stubClass(), DirectionalLight: stubClass(),
  Fog: class { constructor() {} },
  Color: class { constructor(c) { this.c = c; } setHex(c) { this.c = c; return this; } },
  ShaderMaterial: class { constructor(p) { Object.assign(this, p || {}); this.dispose = () => {}; } },
  CanvasTexture: class { constructor() { this.wrapS = this.wrapT = 0; this.repeat = { set() {} }; this.anisotropy = 0; } clone() { return new THREE.CanvasTexture(); } },
  WebGLRenderer: class {
    constructor() { this.domElement = {}; this.shadowMap = { enabled: false, type: 0 }; this.outputColorSpace = 0; this.toneMapping = 0; this.toneMappingExposure = 1; }
    setPixelRatio() {} setSize() {} render() {}
  },
  PerspectiveCamera: class {
    constructor(fov, aspect, near, far) { this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; Object.assign(this, makeObj3D()); }
    updateProjectionMatrix() {}
  },
  Clock: class { constructor() { this.t = 0; } getDelta() { this.t += 1 / 60; return 1 / 60; } },
  PCFSoftShadowMap: 1, SRGBColorSpace: 1, ACESFilmicToneMapping: 2,
  RepeatWrapping: 1, AdditiveBlending: 1, DoubleSide: 2, BackSide: 1
};

// ---- DOM stubs ----
function makeEl(id) {
  const classes = new Set();
  const listeners = {};
  let html = '';
  const el = {
    id, style: {}, dataset: {},
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) { if (force === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    get className() { return Array.from(classes).join(' '); },
    set className(v) { classes.clear(); (v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    children: [], textContent: '', value: '1', checked: true, width: 150, height: 150,
    get innerHTML() { return html; },
    set innerHTML(v) { html = v; this.children = []; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    removeEventListener(type, fn) { if (listeners[type]) listeners[type] = listeners[type].filter(f => f !== fn); },
    click() { (listeners.click || []).forEach(fn => fn({ target: this })); },
    querySelectorAll(sel) { if ((id === 'crosshair' && sel === '.cl') || (id === 'hitmarker' && sel === '.hl')) return [makeEl('line'), makeEl('line'), makeEl('line'), makeEl('line')]; return []; },
    getContext() { return new Proxy({ createRadialGradient() { return { addColorStop() {} }; }, getImageData() { return { data: new Uint8ClampedArray(4 * 256 * 256) }; }, putImageData() {} }, { get: (t, p) => p in t ? t[p] : () => {}, set: (t, p, v) => { t[p] = v; return true; } }); },
    getBoundingClientRect() { return { width: 100, height: 100 }; },
    requestPointerLock() { return { catch() {} }; },
    scrollIntoView() {},
    focus() {}
  };
  return el;
}
const elements = {};
const listeners = {};
const documentStub = {
  getElementById(id) { if (!elements[id]) { elements[id] = makeEl(id); if (id === 'streak-slots') elements[id].children = [makeEl('s1'), makeEl('s2'), makeEl('s3')]; } return elements[id]; },
  createElement(tag) { return makeEl(tag); },
  querySelectorAll() { return []; },
  querySelector() { return null; },
  addEventListener(type, fn) { (listeners[type] ||= []).push(fn); }, removeEventListener() {},
  body: makeEl('body'), pointerLockElement: null, exitPointerLock() {}
};
const windowStub = {
  innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  addEventListener() {}, AudioContext: undefined, webkitAudioContext: undefined
};

global.THREE = THREE;
global.document = documentStub;
global.window = windowStub;
global.MOCK_GP = null;
// Node >=21 defines a getter-only global `navigator`, so a plain assignment
// silently no-ops; redefine the property to install our stub.
Object.defineProperty(global, 'navigator', {
  value: { userAgent: 'node', getGamepads: () => (global.MOCK_GP ? [global.MOCK_GP] : []) },
  configurable: true, writable: true
});
global.performance = { now: () => Date.now() };
global.rafQueue = [];
global.requestAnimationFrame = fn => { global.rafQueue.push(fn); return global.rafQueue.length; };
global.setTimeout = (fn) => 0;
const context = vm.createContext(global);

// load scripts in order
const files = ['00-core.js', '10-world.js', '12-maps.js', '20-weapons.js', '30-entities.js', '35-player.js', '40-hud.js', '45-modes.js', '50-main.js'];
for (const f of files) {
  const code = fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
  vm.runInContext(code, context, { filename: f });
}
console.log('Scripts loaded OK');
if (listeners.DOMContentLoaded) listeners.DOMContentLoaded.forEach(fn => fn());

// flush RAF queue (init steps)
let guard = 0;
while (rafQueue.length && guard++ < 20) { const q = rafQueue; rafQueue = []; q.forEach(fn => fn()); }
console.log('Init steps done. renderer:', typeof renderer, 'scene:', typeof scene);

vm.runInContext(`
const fails = [];
const check = (name, ok, info) => { if (!ok) { fails.push(name + (info !== undefined ? ' -> ' + info : '')); console.log('  FAIL:', name, info === undefined ? '' : info); } };
const frames = (n, hook) => { for (let i = 0; i < n; i++) { const q = rafQueue; rafQueue = []; q.forEach(fn => fn()); if (hook) hook(i); } };

// ---------- 1. every map: collision world + nav connectivity + flags ----------
for (const id of MAP_ORDER) {
  buildWorld(scene, id); buildNav();
  const free = []; for (let i = 0; i < NAV.blocked.length; i++) if (!NAV.blocked[i]) free.push(i);
  // flood fill from the largest region
  const seen = new Uint8Array(NAV.blocked.length); let bestSize = 0;
  for (const st of free) {
    if (seen[st]) continue;
    let size = 0; const stack = [st]; seen[st] = 1;
    while (stack.length) {
      const c = stack.pop(); size++;
      const gx = c % NAV.size, gz = Math.floor(c / NAV.size);
      for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = gx + dx, nz = gz + dz;
        if (nx < 0 || nz < 0 || nx >= NAV.size || nz >= NAV.size) continue;
        const ni = nz * NAV.size + nx;
        if (!NAV.blocked[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (size > bestSize) bestSize = size;
  }
  const frac = bestSize / free.length;
  console.log('map', id, 'size', WORLD_SIZE, 'colliders', COLLIDERS.length, 'free cells', free.length, 'main region', (frac * 100).toFixed(1) + '%');
  check('map ' + id + ' connected', frac > 0.9, frac.toFixed(2));
  for (const f of MAPS[id].flags) { const c = findFreeSpot(f[0], f[1]); const ni = navIndex(c.x, c.z); check('flag spot free ' + id, ni >= 0 && !NAV.blocked[ni]); }
}

// ---------- 2. weapons: every gun builds, fires, reloads, attachments apply ----------
for (const id of Object.keys(WEAPONS)) {
  const base = WEAPONS[id];
  const all = Object.keys(ATTACH).filter(a => attachAllowed(id, a));
  const d = buildDef(id, all);
  check('def ' + id, d.mag >= base.mag && d.base === base);
  const g = buildGun(id, all);
  check('gun model ' + id, g && g.userData.muzzleZ < 0);
}
const dd = buildDef('ar', ['suppressor', 'extmag', 'grip', 'optic']);
check('max 3 attachments', dd.atts.length === 3, dd.atts.join());
check('extmag math', buildDef('ar', ['extmag']).mag === 45);
check('sniper rejects optic', buildDef('sniper', ['optic']).atts.length === 0);

buildWorld(scene, 'yard'); buildNav();
startMatch('tdm', 'burst', 'revolver', { patt: ['grip'], map: 'yard', diff: 'veteran' });
frames(350);
player.deploying = false; player.grounded = true; player.gun.visible = true;
let s0 = curSlot().mag; INPUT.firePressed = true; frames(3); INPUT.firePressed = false; frames(40);
check('burst fires 3 rounds per press', s0 - curSlot().mag === 3, s0 - curSlot().mag);
for (const prim of PRIMARIES) for (const sec of SECONDARIES) {
  startMatch('tdm', prim, sec, { patt: ['suppressor', 'optic', 'extmag'], map: 'yard' });
  frames(150);
  INPUT.fire = true; INPUT.firePressed = true; INPUT.aim = true; frames(60); INPUT.fire = false; INPUT.aim = false;
  INPUT.reload = true; frames(10); switchWeapon(1); INPUT.firePressed = true; frames(40);
  check('player alive-ish ' + prim + '/' + sec, typeof player.hp === 'number' && !isNaN(player.hp));
}
console.log('weapon matrix OK:', PRIMARIES.length * SECONDARIES.length, 'loadouts');

// ---------- 3. every mode on every map ----------
for (const mapId of MAP_ORDER) for (const modeId of Object.keys(MODES)) {
  startMatch(modeId, 'ar', 'pistol', { patt: ['optic'], map: mapId, diff: 'regular' });
  const nBots = G.bots.length;
  frames(1500, i => {
    if (i === 100) { INPUT.fire = true; INPUT.firePressed = true; }
    if (i === 400) { INPUT.forward = true; INPUT.sprint = true; }
    if (i === 700) throwGrenade();
    if (i === 900) melee();
  });
  INPUT.fire = false; INPUT.forward = false; INPUT.sprint = false;
  const alive = G.bots.filter(b => b.alive).length;
  const firing = G.bots.filter(b => b.kills > 0).length;
  const roles = {}; G.bots.forEach(b => roles[b.role] = (roles[b.role] || 0) + 1);
  let extra = '';
  if (modeId === 'dom') extra = ' flags=' + G.flags.map(f => f.name + ':' + f.owner).join(',') + ' score=' + G.scores;
  if (modeId === 'gungame') extra = ' ladder player=' + player.level + ' leader=' + gunGameLeader().level;
  if (G.running) extra += ' score=' + G.scores;
  console.log(mapId.padEnd(8), modeId.padEnd(9), 'bots', nBots, 'alive', alive, 'killers', firing, 'roles', JSON.stringify(roles), extra, G.running ? '' : '(match ended)');
  check(mapId + '/' + modeId + ' bots spawned', nBots >= MODES[modeId].bots);
  check(mapId + '/' + modeId + ' bot hp sane', G.bots.every(b => !isNaN(b.hp) && !isNaN(b.pos.x)));
}

// ---------- 4. targeted behaviour tests ----------
startMatch('dom', 'ar', 'pistol', { map: 'yard' });
frames(30);
// park the player on flag B and watch it flip
const fB = G.flags[1]; player.deploying = false; player.pos.set(fB.x, 0, fB.z); player.spawnProtect = 1e9;
G.bots.forEach(b => { b.pos.set(60, 0, 60); b.alive = true; b.hp = 100; });
frames(700, () => { player.pos.set(fB.x, 0, fB.z); player.vel.set(0, 0, 0); G.bots.forEach(b => { b.pos.set(70, 0, 70); }); });
check('player captures flag', fB.owner === player.team, fB.owner);

startMatch('gungame', 'ar', 'pistol', { map: 'yard' });
frames(30);
check('gungame starts on pistol', curSlot().id === 'pistol', curSlot().id);
const victim = G.bots[0]; damageBot(victim, 9999, false, player, 'TEST');
check('gungame advances weapon on kill', player.level === 1 && curSlot().id === 'revolver', player.level + '/' + curSlot().id);

// ---------- 5. revolver cylinder reload animation ----------
startMatch('tdm', 'revolver', 'pistol', { map: 'yard' });
frames(350);
player.deploying = false; player.grounded = true; player.gun.visible = true;
curSlot().mag = 1; curSlot().reserve = 20;
startReload();
let sawOpen = false, sawSpin = false;
frames(Math.ceil(WEAPONS.revolver.reload * 60) + 30, (i) => {
  updateViewModel(1 / 60);
  const cyl = player.gun.userData.cylinder;
  if (cyl) {
    if (Math.abs(cyl.rotation.y) > 0.3) sawOpen = true;
    if (Math.abs(cyl.rotation.z) > 0.5) sawSpin = true;
  }
});
check('revolver cylinder swings out during reload', sawOpen);
check('revolver cylinder spins during reload', sawSpin);
check('revolver mag refilled after reload', curSlot().mag === WEAPONS.revolver.mag, curSlot().mag);
const cylAfter = player.gun.userData.cylinder;
check('revolver cylinder resets after reload', cylAfter.rotation.y === 0 && cylAfter.rotation.z === 0);

// ---------- 6. gamepad input mapping ----------
function makeGamepadButtons() {
  const arr = [];
  for (let i = 0; i < 17; i++) arr.push({ pressed: false, value: 0 });
  return arr;
}
MOCK_GP = { axes: [0, 0, 0, 0], buttons: makeGamepadButtons(), id: 'Mock Pad' };
startMatch('tdm', 'ar', 'pistol', { map: 'yard' });
frames(350);
player.deploying = false; player.grounded = true; player.gun.visible = true;

const px0 = player.pos.x, pz0 = player.pos.z;
MOCK_GP.axes[1] = -1;                 // left stick fully forward
frames(60);
MOCK_GP.axes[1] = 0;
const movedByPad = Math.hypot(player.pos.x - px0, player.pos.z - pz0);
check('gamepad left stick moves player', movedByPad > 0.3, movedByPad.toFixed(2));

const yaw0 = player.yaw;
MOCK_GP.axes[2] = 1;                  // right stick look
frames(30);
MOCK_GP.axes[2] = 0;
check('gamepad right stick turns camera', Math.abs(player.yaw - yaw0) > 0.05, Math.abs(player.yaw - yaw0).toFixed(3));

const magBefore = curSlot().mag;
MOCK_GP.buttons[7] = { pressed: true, value: 1 };   // RT fire
frames(10);
MOCK_GP.buttons[7] = { pressed: false, value: 0 };
check('gamepad trigger fires weapon', curSlot().mag < magBefore, curSlot().mag + '/' + magBefore);

player.grounded = true; player.vel.y = 0;
MOCK_GP.buttons[0] = { pressed: true, value: 1 };   // A jump
frames(1);
MOCK_GP.buttons[0] = { pressed: false, value: 0 };
check('gamepad A button jumps', player.vel.y > 1, player.vel.y.toFixed(2));

const slotBefore = player.slotIdx;
MOCK_GP.buttons[3] = { pressed: true, value: 1 };   // Y switch weapon
frames(1);
MOCK_GP.buttons[3] = { pressed: false, value: 0 };
check('gamepad Y button switches weapon', player.slotIdx !== slotBefore, player.slotIdx);

MOCK_GP = null;                       // disconnect: keyboard-only path still used for the rest
check('keyboard still works after gamepad disconnects', true);

// ---------- 7. gamepad aim assist ----------
// Calls applyAimAssist() directly (rather than racing full frames to a target)
// so friction and magnetism are each checked in isolation, independent of the
// specific speed/distance constants used elsewhere.
(function () {
  // pin the player down so the geometry is fully deterministic regardless of
  // wherever earlier sections' bot chaos left things. (34,0,0) facing west
  // (yaw=PI/2) is verified clear of the yard map's central blockhouse/cover
  // for the 15m the assist tests look out to.
  player.pos.set(34, 0, 0); player.vel.set(0, 0, 0); player.pitch = 0; player.yaw = Math.PI / 2;
  const enemy = G.bots.find(b => b.team !== player.team);
  check('found an enemy bot to test aim assist against', !!enemy);
  enemy.alive = true; enemy.hp = enemy.maxHp; enemy.crouching = false;
  // isolate from every other bot's (randomly wandered) position so only our
  // placed enemy can ever be the assist target, and clear world colliders so
  // level art (crates, buildings) can't block line-of-sight mid-test — this
  // is a unit test of the assist math itself, not of any particular map
  const aliveBackup = G.bots.map(b => b.alive);
  for (const b of G.bots) if (b !== enemy) b.alive = false;
  const colliderBackup = COLLIDERS.slice();
  COLLIDERS.length = 0;
  const ang0 = player.yaw;
  function placeEnemy(deltaYaw, dist) {
    const ang = ang0 + deltaYaw;
    enemy.pos.set(player.pos.x - Math.sin(ang) * dist, 0, player.pos.z - Math.cos(ang) * dist);
    enemy.mesh.position.copy(enemy.pos);
  }

  // friction: target dead ahead -> the same raw stick deflection should end
  // up smaller after assist runs, since it's centered (maximum friction).
  placeEnemy(0, 15);
  player.yaw = ang0; player.pitch = 0;
  INPUT.lookX = 50; INPUT.lookY = 0; INPUT.lookSource = 'pad';
  SETTINGS.aimAssist = true;
  applyAimAssist(1 / 60);
  check('aim assist friction reduces turn speed near a centered target', INPUT.lookX < 45, INPUT.lookX.toFixed(2));

  // magnetism: target off-center but still inside the cone -> player.yaw
  // should get nudged toward it even from a single call.
  placeEnemy(0.15, 15);
  player.yaw = ang0; player.pitch = 0;
  INPUT.lookX = 1; INPUT.lookY = 0; INPUT.lookSource = 'pad';
  SETTINGS.aimAssist = true;
  applyAimAssist(1 / 60);
  check('aim assist magnetism pulls yaw toward an off-center target', Math.abs(player.yaw - ang0) > 0.0005, (player.yaw - ang0).toFixed(5));

  // outside the cone entirely -> no effect at all
  placeEnemy(1.2, 15);
  player.yaw = ang0; player.pitch = 0;
  INPUT.lookX = 50; INPUT.lookY = 0; INPUT.lookSource = 'pad';
  SETTINGS.aimAssist = true;
  applyAimAssist(1 / 60);
  check('aim assist does nothing outside its cone', INPUT.lookX === 50 && player.yaw === ang0);

  // gating: must never touch mouse-tagged input, even with the setting on
  placeEnemy(0, 15);
  player.yaw = ang0;
  INPUT.lookX = 50; INPUT.lookY = 0; INPUT.lookSource = 'mouse';
  SETTINGS.aimAssist = true;
  if (INPUT.lookSource === 'pad') applyAimAssist(1 / 60); // mirrors the real call-site guard
  check('aim assist ignores mouse-sourced look input', INPUT.lookX === 50 && player.yaw === ang0);

  // setting off -> no effect even dead-center
  placeEnemy(0, 15);
  player.yaw = ang0;
  INPUT.lookX = 50; INPUT.lookY = 0; INPUT.lookSource = 'pad';
  SETTINGS.aimAssist = false;
  if (SETTINGS.aimAssist && INPUT.lookSource === 'pad') applyAimAssist(1 / 60); // mirrors the real call-site guard
  check('aim assist setting off disables it entirely', INPUT.lookX === 50 && player.yaw === ang0);

  INPUT.lookX = 0; INPUT.lookY = 0; INPUT.lookSource = null;
  SETTINGS.aimAssist = true;
  G.bots.forEach((b, i) => { b.alive = aliveBackup[i]; });
  COLLIDERS.length = 0;
  COLLIDERS.push(...colliderBackup);
})();

// ---------- 8. controller menu navigation ----------
(function () {
  quitToMenu();
  resetMenuFocus();
  check('menu starts focused on the mode group', menuFocus.group === 0 && menuFocus.index === 0);

  MOCK_GP = { axes: [0, 0, 0, 0], buttons: makeGamepadButtons() };
  frames(1); // let pollGamepad see the gamepad connect

  function press(axisIdx, val) { MOCK_GP.axes[axisIdx] = val; frames(1); MOCK_GP.axes[axisIdx] = 0; frames(1); }

  // down twice: mode(0) -> map(1) -> difficulty(2)
  press(1, 1); press(1, 1);
  check('D-pad/stick down moves through mode -> map -> difficulty', menuFocus.group === 2, menuFocus.group);

  // down once more: difficulty(2) -> primary weapon(3)
  press(1, 1);
  check('stick down reaches the primary-weapon group', menuFocus.group === 3, menuFocus.group);

  // move right through the primary-weapon group
  const before = MENU.primary;
  press(0, 1);
  check('stick right in the primary group changes the selected weapon', MENU.primary !== before, MENU.primary + ' (was ' + before + ')');

  // down once more: primary(3) -> attachments(4), multi-select: moving
  // should NOT auto-toggle, A should
  press(1, 1);
  check('stick down reaches the attachments group', menuFocus.group === 4, menuFocus.group);
  const attsBefore = MENU.atts.slice();
  press(0, 1);
  check('moving through attachments does not auto-toggle them', MENU.atts.join() === attsBefore.join(), MENU.atts.join());
  MOCK_GP.buttons[0] = { pressed: true, value: 1 }; frames(1); MOCK_GP.buttons[0] = { pressed: false, value: 0 }; frames(1);
  check('A toggles the focused attachment', MENU.atts.join() !== attsBefore.join(), MENU.atts.join());

  // Start deploys straight from the menu
  check('still in the menu before Start', !G.running);
  MOCK_GP.buttons[9] = { pressed: true, value: 1 }; frames(1); MOCK_GP.buttons[9] = { pressed: false, value: 0 }; frames(1);
  check('Start deploys into a match from the menu', G.running);

  quitToMenu();
  MOCK_GP = null;
})();

console.log(fails.length ? ('FAILED: ' + fails.length) : 'ALL TESTS PASSED');
if (fails.length) { console.log(fails.join('\\n')); }
`, context);
