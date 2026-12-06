
/* ------------------------------------------------------------
   MAIN
   ------------------------------------------------------------ */
let renderer, scene, camera, clock;
let sunLight, hemiLight;
let shadowMapSize = 2048;
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);

function init() {
  const canvas = document.getElementById('game-canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fa8bf);
  buildSky(scene);
  camera = new THREE.PerspectiveCamera(SETTINGS.fov, window.innerWidth / window.innerHeight, 0.05, 400);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // lights
  hemiLight = new THREE.HemisphereLight(0xbfd4e6, 0x4a4438, 0.85);
  scene.add(hemiLight);
  sunLight = new THREE.DirectionalLight(0xfff2d8, 2.1);
  sunLight.position.set(42, 58, 28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sunLight.shadow.camera.left = -60;
  sunLight.shadow.camera.right = 60;
  sunLight.shadow.camera.top = 60;
  sunLight.shadow.camera.bottom = -60;
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 160;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);
  scene.add(sunLight.target);

  clock = new THREE.Clock();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  setupInput(canvas);
  HUD.build();
  setupModeHUD();
  setupMenus();
  HUD.showMenu();
  HUD.showLoading();
  HUD.setLoading(5, 'Initializing engine…');

  // build world in steps so the loading bar feels alive
  requestAnimationFrame(() => {
    HUD.setLoading(20, 'Building textures…');
    buildTextures();
    buildMaterials();
    buildGunMats();

    requestAnimationFrame(() => {
      HUD.setLoading(45, 'Constructing map…');
      buildWorld(scene, 'yard');
      FX.init(scene);

      requestAnimationFrame(() => {
        HUD.setLoading(70, 'Computing navigation…');
        buildNav();

        requestAnimationFrame(() => {
          HUD.setLoading(90, 'Finalizing…');
          player.camera = camera;
          G.player = player;
          G.targets = [player];
          HUD.setLoading(100, 'Ready');
          setTimeout(() => HUD.hideLoading(), 350);
          animate();
        });
      });
    });
  });
}

function applyQuality() {
  if (!renderer) return;
  const q = SETTINGS.quality;
  const shadows = SETTINGS.shadows && q > 0;
  renderer.shadowMap.enabled = shadows;
  if (shadows) {
    const size = q === 2 ? 2048 : 1024;
    if (sunLight.shadow.mapSize.x !== size) {
      sunLight.shadow.mapSize.set(size, size);
      if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    }
  }
  scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 0 ? 1 : q === 1 ? 1.5 : 2));
}

/* ------------------------------------------------------------
   MATCH FLOW
   ------------------------------------------------------------ */
const MODES = {
  tdm: { id: 'tdm', name: 'TEAM DEATHMATCH', ffa: false, scoreLimit: 75, time: 480, survival: false, bots: 11,
    desc: 'You and 5 bots against 6. First team to 75 kills, or the lead when time runs out.' },
  dom: { id: 'dom', name: 'DOMINATION', ffa: false, scoreLimit: 200, time: 600, survival: false, bots: 11,
    desc: 'Hold flags A, B and C. Each flag you own pays points over time. First to 200.' },
  gungame: { id: 'gungame', name: 'GUN GAME', ffa: true, scoreLimit: 9999, time: 600, survival: false, gungame: true, bots: 7,
    desc: 'Every kill swaps you to the next weapon. First to finish the 9-gun ladder wins.' },
  ffa: { id: 'ffa', name: 'FREE-FOR-ALL', ffa: true, scoreLimit: 30, time: 420, survival: false, bots: 7,
    desc: '8 combatants, no teams. First to 30 kills wins.' },
  survival: { id: 'survival', name: 'SURVIVAL', ffa: true, scoreLimit: 9999, time: 9999, survival: true, bots: 8,
    desc: '9 enemies hunt you. You have 3 lives. How long can you last?' }
};

function startMatch(modeId, primary, secondary, opts) {
  opts = opts || {};
  const mode = MODES[modeId] || MODES.tdm;
  const mapId = MAPS[opts.map] ? opts.map : 'yard';
  G.loadout = { mode: mode.id, primary, secondary, patt: opts.patt || [], map: mapId, diff: opts.diff || 'regular' };
  G.diff = DIFFICULTY[G.loadout.diff] || DIFFICULTY.regular;
  G.mode = mode;
  if (!G.map || G.map.id !== mapId) { buildWorld(scene, mapId); buildNav(); }
  G.running = true;
  G.paused = false;
  G.matchTime = mode.time;
  G.scores = [0, 0];
  G.killfeed = [];
  G.uavUntil = 0;
  G.time = 0;
  G.radarPing = [];
  for (const pr of G.projectiles) FX.group.remove(pr.mesh);
  G.projectiles.length = 0;

  // clear old bots
  for (const b of G.bots) { if (b.mesh && b.mesh.parent) b.mesh.parent.remove(b.mesh); }
  G.bots = [];
  G.targets = [player];
  FX.clear();

  // spawn bots
  const extra = G.map.size >= 120 ? 4 : G.map.size >= 95 ? 2 : 0;
  const botCount = mode.bots + extra;
  for (let i = 0; i < botCount; i++) {
    let team;
    if (mode.ffa) team = i % 2;               // FFA: teams irrelevant, everyone enemy
    else team = i % 2 === 0 ? TEAM.BLUE : TEAM.RED;
    const bot = createBot(team, clamp(rand(0.45, 0.85) * G.diff.skill, 0.2, 0.97));
    bot.team = team;
    G.bots.push(bot);
    G.targets.push(bot);
    scene.add(bot.mesh);
  }

  // player setup
  player.team = mode.ffa ? TEAM.BLUE : TEAM.BLUE;
  player.kills = 0; player.deaths = 0; player.headshots = 0;
  player.streak = 0; player.shots = 0; player.hits = 0; player.damageDealt = 0;
  player.hp = CFG.hpMax;
  player.alive = true;
  player.grenades = 2;
  setupLoadout(primary, secondary, opts.patt);
  modeStart();
  // Opening spawn is a parachute insertion; normal death respawns stay on foot.
  respawnPlayer(true);

  HUD.hideMenu();
  HUD.el.endScreen.style.display = 'none';
  HUD.el.pauseMenu.style.display = 'none';
  HUD.el.modeName.textContent = mode.name;
  HUD.el.timer.textContent = fmtTime(G.matchTime);
  updateHealthHUD();
  updateGrenadeHUD();
  refreshAmmoHUD();
  HUD.centerMessage(mode.name, mode.id === 'dom' ? 'Capture and hold the flags' : mode.gungame ? 'Kill to upgrade your weapon' : mode.ffa ? 'Every man for himself' : 'First to ' + mode.scoreLimit + ' kills', 3);
  Audio2.spawn();

  lockPointer();
}

function fmtTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return m + ':' + s.toString().padStart(2, '0');
}

function endMatch(playerWon, reason) {
  G.running = false;
  G.paused = false;
  if (document.pointerLockElement) document.exitPointerLock();
  HUD.el.endTitle.textContent = playerWon ? 'VICTORY' : 'DEFEAT';
  HUD.el.endTitle.style.color = playerWon ? '#7dffce' : '#ff6b5c';
  HUD.el.endSub.textContent = reason;
  const acc = player.shots ? Math.round((player.hits / player.shots) * 100) : 0;
  const kd = player.deaths ? (player.kills / player.deaths).toFixed(2) : player.kills.toFixed(2);
  HUD.el.endStats.innerHTML = `
    <div class="stat"><span>Kills</span><b>${player.kills}</b></div>
    <div class="stat"><span>Deaths</span><b>${player.deaths}</b></div>
    <div class="stat"><span>K/D</span><b>${kd}</b></div>
    <div class="stat"><span>Headshots</span><b>${player.headshots}</b></div>
    <div class="stat"><span>Accuracy</span><b>${acc}%</b></div>
    <div class="stat"><span>Damage</span><b>${Math.round(player.damageDealt)}</b></div>
    <div class="stat"><span>Best streak</span><b>${player.bestStreak || 0}</b></div>`;
  HUD.el.endScreen.style.display = 'flex';
  if (playerWon) Audio2.win(); else Audio2.lose();
}

/* ------------------------------------------------------------
   GAME LOOP
   ------------------------------------------------------------ */
let lastT = 0;
let radarT = 0;
let ggT = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  pollGamepad(dt);
  const running = G.running && !G.paused;

  if (running) {
    G.time += dt;
    G.matchTime -= dt;

    // match end checks
    if (G.mode.survival) {
      if (!player.alive && player.deaths >= 3) {
        endMatch(false, 'You were eliminated — 3 lives lost');
      }
    } else if (G.mode.gungame) {
      if (G.matchTime <= 0) {
        const lead = gunGameLeader();
        endMatch((player.level || 0) >= (lead ? (lead.level || 0) : 0), 'Time expired — you reached level ' + ((player.level || 0) + 1));
      }
    } else {
      const limit = G.mode.scoreLimit;
      if (G.scores[TEAM.BLUE] >= limit || G.scores[TEAM.RED] >= limit) {
        endMatch(G.scores[TEAM.BLUE] > G.scores[TEAM.RED], 'Score limit reached — ' + G.scores[TEAM.BLUE] + ' : ' + G.scores[TEAM.RED]);
      } else if (G.matchTime <= 0) {
        endMatch(G.scores[TEAM.BLUE] > G.scores[TEAM.RED], 'Time expired — ' + G.scores[TEAM.BLUE] + ' : ' + G.scores[TEAM.RED]);
      }
    }

    // player
    updatePlayer(dt);

    // bots
    for (const b of G.bots) updateBot(b, dt);
    modeUpdate(dt);
    if (G.mode.gungame) {
      ggT -= dt;
      if (ggT <= 0) { ggT = 0.5; updateGunGameHUD(); HUD.el.scoreBlue.textContent = (player.level || 0) + 1; const ld = gunGameLeader(); HUD.el.scoreRed.textContent = ld ? (ld.level || 0) + 1 : 1; }
    }

    // projectiles + fx
    updateProjectiles(dt);
    FX.update(dt);

    // radar ping refresh (UAV or periodic)
    radarT -= dt;
    if (radarT <= 0) {
      radarT = 0.5;
      if (G.uavUntil > G.time) {
        G.radarPing = G.targets.filter(t => t.isBot && t.alive && isEnemy(player, t));
      } else {
        // gunfire reveals shooter briefly
        G.radarPing = [];
      }
    }

    // best streak tracking
    if (player.streak > (player.bestStreak || 0)) player.bestStreak = player.streak;

    HUD.update(dt);
    HUD.updateRadar();
  } else {
    // idle camera drift behind menu
    if (!G.running) {
      const t = performance.now() * 0.0001;
      camera.position.set(Math.cos(t) * 26, 9 + Math.sin(t * 0.7) * 2, Math.sin(t) * 26);
      camera.lookAt(0, 1.5, 0);
    }
    FX.update(dt);
  }

  if (SKY.mesh) SKY.mesh.position.copy(camera.position);
  renderer.render(scene, camera);
}

document.addEventListener('DOMContentLoaded', init);
