
/* ------------------------------------------------------------
   WEAPONS
   ------------------------------------------------------------ */
const WEAPONS = {
  ar: {
    id: 'ar', name: 'VK-4 VANGUARD', cls: 'ASSAULT RIFLE', sfx: 'ar', auto: true,
    dmg: 26, headMul: 2.2, rpm: 700, mag: 30, reserve: 180, reload: 2.2,
    hipSpread: 0.015, adsSpread: 0.0032, bloom: 0.0022, maxBloom: 0.02,
    recoilV: 0.0135, recoilH: 0.006, adsFov: 56, range: 60, falloff: [22, 55],
    speed: 1.0, tracer: 0x9fe8ff, adsTime: 0.2, adsSens: 0.75
  },
  smg: {
    id: 'smg', name: 'HORNET-9', cls: 'SUBMACHINE GUN', sfx: 'smg', auto: true,
    dmg: 19, headMul: 2.0, rpm: 950, mag: 35, reserve: 210, reload: 1.85,
    hipSpread: 0.02, adsSpread: 0.0062, bloom: 0.0026, maxBloom: 0.024,
    recoilV: 0.0098, recoilH: 0.0075, adsFov: 64, range: 40, falloff: [14, 34],
    speed: 1.06, tracer: 0xffe08a, adsTime: 0.16, adsSens: 0.82
  },
  shotgun: {
    id: 'shotgun', name: 'BREACHER-12', cls: 'SHOTGUN', sfx: 'shotgun', auto: false,
    dmg: 12, pellets: 9, headMul: 1.5, rpm: 88, mag: 6, reserve: 36, reload: 2.9,
    hipSpread: 0.055, adsSpread: 0.04, bloom: 0.004, maxBloom: 0.03,
    recoilV: 0.055, recoilH: 0.02, adsFov: 70, range: 22, falloff: [6, 18],
    speed: 1.0, tracer: 0xffb95e, adsTime: 0.24, adsSens: 0.9
  },
  sniper: {
    id: 'sniper', name: 'LONGBOW .50', cls: 'SNIPER RIFLE', sfx: 'sniper', auto: false,
    dmg: 118, headMul: 1.6, rpm: 46, mag: 5, reserve: 25, reload: 3.2,
    hipSpread: 0.07, adsSpread: 0.0004, bloom: 0.02, maxBloom: 0.07,
    recoilV: 0.06, recoilH: 0.012, adsFov: 19, range: 200, falloff: [120, 200],
    speed: 0.93, tracer: 0xe8f4ff, adsTime: 0.34, adsSens: 0.42, scope: true
  },
  pistol: {
    id: 'pistol', name: 'M9 SIDEWINDER', cls: 'PISTOL', sfx: 'pistol', auto: false,
    dmg: 28, headMul: 2.0, rpm: 430, mag: 15, reserve: 90, reload: 1.6,
    hipSpread: 0.013, adsSpread: 0.004, bloom: 0.004, maxBloom: 0.02,
    recoilV: 0.016, recoilH: 0.008, adsFov: 72, range: 40, falloff: [16, 38],
    speed: 1.08, tracer: 0xfff0b0, adsTime: 0.15, adsSens: 0.85
  }
};

Object.assign(WEAPONS, {
  lmg: {
    id: 'lmg', name: 'GRIZZLY-240', cls: 'LIGHT MACHINE GUN', sfx: 'lmg', auto: true,
    dmg: 24, headMul: 2.0, rpm: 620, mag: 100, reserve: 200, reload: 4.6,
    hipSpread: 0.032, adsSpread: 0.0065, bloom: 0.0016, maxBloom: 0.022,
    recoilV: 0.0082, recoilH: 0.0085, adsFov: 62, range: 65, falloff: [26, 60],
    speed: 0.86, tracer: 0xffd27a, adsTime: 0.4, adsSens: 0.68
  },
  dmr: {
    id: 'dmr', name: 'RAVEN DMR', cls: 'MARKSMAN RIFLE', sfx: 'dmr', auto: false,
    dmg: 54, headMul: 2.0, rpm: 250, mag: 12, reserve: 60, reload: 2.5,
    hipSpread: 0.045, adsSpread: 0.0008, bloom: 0.009, maxBloom: 0.04,
    recoilV: 0.03, recoilH: 0.006, adsFov: 34, range: 120, falloff: [60, 115],
    speed: 0.97, tracer: 0xcfe9ff, adsTime: 0.27, adsSens: 0.55
  },
  burst: {
    id: 'burst', name: 'TRIDENT-3', cls: 'BURST RIFLE', sfx: 'burst', auto: false, burst: 3,
    dmg: 31, headMul: 2.1, rpm: 900, mag: 36, reserve: 180, reload: 2.1,
    hipSpread: 0.014, adsSpread: 0.003, bloom: 0.0015, maxBloom: 0.018,
    recoilV: 0.0095, recoilH: 0.005, adsFov: 58, range: 68, falloff: [28, 60],
    speed: 1.0, tracer: 0xb8ffd8, adsTime: 0.19, adsSens: 0.76
  },
  revolver: {
    id: 'revolver', name: 'MAGNUM .357', cls: 'REVOLVER', sfx: 'revolver', auto: false,
    dmg: 64, headMul: 2.0, rpm: 150, mag: 6, reserve: 36, reload: 2.8,
    hipSpread: 0.012, adsSpread: 0.0025, bloom: 0.006, maxBloom: 0.03,
    recoilV: 0.045, recoilH: 0.012, adsFov: 68, range: 55, falloff: [22, 48],
    speed: 1.05, tracer: 0xffe2a8, adsTime: 0.14, adsSens: 0.85
  }
});
// category + attachment compatibility
const PRIMARIES = ['ar', 'burst', 'smg', 'lmg', 'dmr', 'shotgun', 'sniper'];
const SECONDARIES = ['pistol', 'revolver', 'smg'];
WEAPONS.shotgun.noAtt = ['grip'];
WEAPONS.sniper.noAtt = ['optic', 'grip'];
WEAPONS.dmr.noAtt = ['optic'];

const ATTACH = {
  suppressor: { name: 'SUPPRESSOR', desc: 'Quiet shots, no flash, bots hear you less. -10% damage', apply: d => { d.dmg *= 0.9; d.suppressed = true; } },
  extmag:     { name: 'EXT MAG',    desc: '+50% magazine. Reload is 15% slower', apply: d => { d.mag = Math.round(d.mag * 1.5); d.reload *= 1.15; } },
  grip:       { name: 'FOREGRIP',   desc: '-25% recoil, tighter bloom. Slightly slower aim', apply: d => { d.recoilV *= 0.75; d.recoilH *= 0.75; d.bloom *= 0.8; d.adsTime *= 1.08; } },
  optic:      { name: 'RED DOT',    desc: 'Faster aim, tighter ADS spread, clear sight picture', apply: d => { d.adsTime *= 0.9; d.adsSpread *= 0.85; d.adsFov = Math.round(d.adsFov * 0.92); } }
};
const MAX_ATTACH = 3;

function attachAllowed(weaponId, attId) {
  const w = WEAPONS[weaponId];
  return !!w && !(w.noAtt && w.noAtt.includes(attId));
}

// Builds a per-loadout copy of a weapon definition with attachments applied.
function buildDef(id, atts) {
  const base = WEAPONS[id];
  const d = Object.assign({}, base);
  d.falloff = base.falloff.slice();
  d.base = base;
  d.atts = [];
  (atts || []).slice(0, MAX_ATTACH).forEach(a => {
    if (ATTACH[a] && attachAllowed(id, a) && !d.atts.includes(a)) { ATTACH[a].apply(d); d.atts.push(a); }
  });
  d.reserve = Math.round(base.reserve * (d.mag / base.mag));
  return d;
}

// where attachments mount on each gun model
const ANCH = {
  ar:      { mz: -1.22, oy: 0.105, oz: -0.46, gy: -0.09, gz: -0.7,  my: -0.1,  mzz: -0.36, by: 0.02 },
  smg:     { mz: -0.78, oy: 0.1,   oz: -0.3,  gy: -0.07, gz: -0.5,  my: -0.14, mzz: -0.24, by: 0.015 },
  shotgun: { mz: -1.03, oy: 0.115, oz: -0.4,  gy: -0.06, gz: -0.74, my: -0.03, mzz: -0.6,  by: 0.03 },
  sniper:  { mz: -1.5,  oy: 0.12,  oz: -0.4,  gy: -0.1,  gz: -0.8,  my: -0.09, mzz: -0.32, by: 0.02 },
  pistol:  { mz: -0.38, oy: 0.06,  oz: -0.18, gy: -0.1,  gz: -0.2,  my: -0.14, mzz: -0.08, by: 0.01 },
  lmg:     { mz: -1.32, oy: 0.12,  oz: -0.44, gy: -0.09, gz: -0.95, my: -0.15, mzz: -0.32, by: 0.02 },
  dmr:     { mz: -1.4,  oy: 0.1,   oz: -0.5,  gy: -0.08, gz: -0.8,  my: -0.1,  mzz: -0.34, by: 0.02 },
  burst:   { mz: -0.98, oy: 0.1,   oz: -0.4,  gy: -0.07, gz: -0.62, my: -0.1,  mzz: -0.3,  by: 0.02 },
  revolver:{ mz: -0.53, oy: 0.06,  oz: -0.14, gy: -0.1,  gz: -0.2,  my: -0.08, mzz: -0.04, by: 0.025 }
};

/* --------- view model geometry --------- */
const GUNMAT = {};
function buildGunMats() {
  GUNMAT.body = new THREE.MeshStandardMaterial({ color: 0x2b2f34, roughness: 0.55, metalness: 0.7 });
  GUNMAT.body2 = new THREE.MeshStandardMaterial({ color: 0x40464e, roughness: 0.45, metalness: 0.8 });
  GUNMAT.poly = new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.85, metalness: 0.1 });
  GUNMAT.wood = new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.8 });
  GUNMAT.accent = new THREE.MeshStandardMaterial({ color: 0x8a949f, roughness: 0.35, metalness: 0.9 });
  GUNMAT.glass = new THREE.MeshStandardMaterial({ color: 0x7fd8ff, roughness: 0.1, metalness: 0.4, emissive: 0x1b4a63 });
  GUNMAT.hand = new THREE.MeshStandardMaterial({ color: 0x2f3a2c, roughness: 0.9 });
  GUNMAT.dot = new THREE.MeshBasicMaterial({ color: 0xff3b2e });
  GUNMAT.supp = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6, metalness: 0.6 });
}

function gbox(g, x, y, z, w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = false; m.receiveShadow = false;
  g.add(m);
  return m;
}
function gcyl(g, x, y, z, r, len, mat, rotX, rotZ) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
  m.rotation.x = (rotX === undefined ? Math.PI / 2 : rotX);
  if (rotZ) m.rotation.z = rotZ;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function buildGun(kind, atts) {
  atts = atts || [];
  const g = new THREE.Group();
  const B = GUNMAT.body, B2 = GUNMAT.body2, P = GUNMAT.poly, A = GUNMAT.accent;
  let muzzleZ = -0.9, sightY = 0.1;

  if (kind === 'ar') {
    gbox(g, 0, 0, -0.32, 0.09, 0.12, 0.62, B);          // receiver
    gbox(g, 0, 0.015, -0.72, 0.06, 0.06, 0.34, B2);      // handguard
    gcyl(g, 0, 0.02, -0.98, 0.022, 0.34, A);             // barrel
    gcyl(g, 0, 0.02, -1.16, 0.032, 0.1, P);              // muzzle brake
    gbox(g, 0, -0.1, -0.36, 0.055, 0.19, 0.1, P);        // magazine
    gbox(g, 0.005, -0.1, -0.3, 0.05, 0.16, 0.09, B2);
    gbox(g, 0, -0.055, 0.02, 0.05, 0.13, 0.07, P);       // grip
    gbox(g, 0, 0.005, 0.16, 0.06, 0.1, 0.28, B2);        // stock
    gbox(g, 0, 0.085, -0.4, 0.05, 0.035, 0.5, A);        // top rail
    gbox(g, 0, 0.12, -0.45, 0.05, 0.05, 0.1, P);         // rear sight
    gbox(g, 0, 0.12, -0.86, 0.035, 0.05, 0.06, P);       // front sight
    gbox(g, 0, -0.045, -0.66, 0.05, 0.06, 0.16, P);      // foregrip
    muzzleZ = -1.2; sightY = 0.13;
  } else if (kind === 'smg') {
    gbox(g, 0, 0, -0.26, 0.085, 0.11, 0.46, B);
    gcyl(g, 0, 0.015, -0.6, 0.02, 0.28, A);
    gcyl(g, 0, 0.015, -0.74, 0.028, 0.08, P);
    gbox(g, 0, -0.14, -0.24, 0.05, 0.26, 0.09, P);       // long mag
    gbox(g, 0, -0.06, 0.0, 0.05, 0.12, 0.06, P);
    gbox(g, 0, 0.0, 0.14, 0.04, 0.05, 0.2, A);           // wire stock
    gbox(g, 0, 0.0, 0.03, 0.04, 0.05, 0.16, A);
    gbox(g, 0, 0.08, -0.3, 0.04, 0.035, 0.34, A);
    gbox(g, 0, 0.11, -0.42, 0.04, 0.05, 0.06, P);
    muzzleZ = -0.8; sightY = 0.12;
  } else if (kind === 'shotgun') {
    gcyl(g, 0, 0.03, -0.62, 0.04, 0.78, B);              // barrel
    gcyl(g, 0, -0.03, -0.6, 0.032, 0.7, B2);             // tube
    gbox(g, 0, 0.02, -0.72, 0.09, 0.08, 0.26, P);        // pump
    gbox(g, 0, -0.01, -0.22, 0.09, 0.12, 0.42, B);       // receiver
    gbox(g, 0, -0.07, 0.03, 0.05, 0.13, 0.08, GUNMAT.wood);
    gbox(g, 0, 0.0, 0.2, 0.06, 0.1, 0.26, GUNMAT.wood);  // stock
    gbox(g, 0, 0.1, -0.4, 0.03, 0.03, 0.3, A);
    muzzleZ = -1.02; sightY = 0.1;
  } else if (kind === 'sniper') {
    gcyl(g, 0, 0.02, -0.95, 0.028, 0.95, B);             // long barrel
    gcyl(g, 0, 0.02, -1.44, 0.04, 0.12, P);              // brake
    gbox(g, 0, 0, -0.3, 0.09, 0.11, 0.62, B);            // receiver
    gbox(g, 0, -0.05, 0.06, 0.05, 0.13, 0.08, P);
    gbox(g, 0, 0.0, 0.26, 0.07, 0.12, 0.34, B2);         // stock
    gbox(g, 0, 0.0, 0.44, 0.05, 0.16, 0.06, P);
    gbox(g, 0, 0.12, -0.36, 0.05, 0.11, 0.06, A);        // scope mounts
    gbox(g, 0, 0.12, -0.55, 0.05, 0.11, 0.06, A);
    gcyl(g, 0, 0.19, -0.46, 0.055, 0.42, P);             // scope tube
    gcyl(g, 0, 0.19, -0.68, 0.062, 0.05, A);
    gcyl(g, 0, 0.19, -0.24, 0.05, 0.05, A);
    gbox(g, 0, -0.09, -0.32, 0.05, 0.14, 0.09, P);       // mag
    gbox(g, 0, -0.09, -0.9, 0.03, 0.1, 0.03, A);         // bipod
    gbox(g, -0.06, -0.13, -0.9, 0.03, 0.1, 0.03, A);
    muzzleZ = -1.55; sightY = 0.19;
  } else if (kind === 'lmg') {
    gbox(g, 0, 0, -0.34, 0.1, 0.14, 0.7, B);             // receiver
    gbox(g, 0, 0.01, -0.85, 0.075, 0.09, 0.42, B2);      // shroud
    gcyl(g, 0, 0.02, -1.15, 0.026, 0.3, A);              // barrel
    gcyl(g, 0, 0.02, -1.3, 0.034, 0.08, P);              // flash hider
    gbox(g, 0, -0.15, -0.32, 0.13, 0.2, 0.2, P);         // box mag
    gbox(g, 0, -0.06, 0.02, 0.05, 0.13, 0.07, P);        // grip
    gbox(g, 0, 0.0, 0.2, 0.07, 0.13, 0.3, B2);           // stock
    gbox(g, 0, 0.1, -0.4, 0.04, 0.05, 0.4, A);           // carry rail
    gbox(g, 0.03, -0.1, -0.95, 0.02, 0.14, 0.02, A);     // bipod
    gbox(g, -0.03, -0.1, -0.95, 0.02, 0.14, 0.02, A);
    muzzleZ = -1.34; sightY = 0.14;
  } else if (kind === 'dmr') {
    gbox(g, 0, 0, -0.3, 0.085, 0.115, 0.6, B);
    gbox(g, 0, 0.01, -0.74, 0.06, 0.07, 0.32, B2);
    gcyl(g, 0, 0.02, -1.05, 0.022, 0.6, A);
    gcyl(g, 0, 0.02, -1.35, 0.03, 0.1, P);
    gbox(g, 0, -0.1, -0.34, 0.05, 0.17, 0.09, P);
    gbox(g, 0, -0.055, 0.02, 0.05, 0.13, 0.07, P);
    gbox(g, 0, 0.0, 0.24, 0.065, 0.12, 0.32, GUNMAT.wood);
    gbox(g, 0, 0.09, -0.34, 0.04, 0.05, 0.05, A);        // scope mounts
    gbox(g, 0, 0.09, -0.52, 0.04, 0.05, 0.05, A);
    gcyl(g, 0, 0.14, -0.43, 0.04, 0.3, P);               // small scope
    gcyl(g, 0, 0.14, -0.59, 0.046, 0.04, A);
    muzzleZ = -1.42; sightY = 0.14;
  } else if (kind === 'burst') {
    gbox(g, 0, 0, -0.28, 0.09, 0.12, 0.54, B);
    gbox(g, 0, 0.012, -0.62, 0.058, 0.058, 0.26, B2);
    gcyl(g, 0, 0.015, -0.84, 0.02, 0.18, A);
    gbox(g, 0.026, 0.04, -0.96, 0.012, 0.012, 0.07, P);  // three-prong brake
    gbox(g, -0.026, 0.04, -0.96, 0.012, 0.012, 0.07, P);
    gbox(g, 0, -0.02, -0.96, 0.012, 0.012, 0.07, P);
    gbox(g, 0, -0.1, -0.3, 0.05, 0.17, 0.08, P);
    gbox(g, 0, -0.055, 0.02, 0.05, 0.13, 0.07, P);
    gbox(g, 0, 0.005, 0.15, 0.06, 0.1, 0.26, B2);
    gbox(g, 0, 0.085, -0.34, 0.05, 0.03, 0.4, A);
    gbox(g, 0, 0.11, -0.42, 0.04, 0.045, 0.05, P);
    gbox(g, 0, 0.11, -0.78, 0.03, 0.045, 0.05, P);
    muzzleZ = -1.0; sightY = 0.12;
  } else if (kind === 'revolver') {
    gbox(g, 0, 0.0, -0.14, 0.07, 0.1, 0.26, B);          // frame
    const cyl = gcyl(g, 0, 0.005, -0.2, 0.045, 0.12, B2); // cylinder (swings out + spins on reload)
    g.userData.cylinder = cyl;
    g.userData.cylinderHome = { x: cyl.position.x, y: cyl.position.y, z: cyl.position.z };
    gcyl(g, 0, 0.025, -0.38, 0.02, 0.28, A);             // barrel
    gbox(g, 0, -0.08, -0.04, 0.06, 0.14, 0.1, GUNMAT.wood);
    gbox(g, 0, 0.055, -0.5, 0.02, 0.025, 0.03, P);       // front sight
    gbox(g, 0, 0.06, -0.02, 0.03, 0.025, 0.04, P);
    muzzleZ = -0.53; sightY = 0.08;
  } else {
    gbox(g, 0, 0.005, -0.16, 0.075, 0.1, 0.32, B);       // slide
    gbox(g, 0, -0.075, -0.1, 0.065, 0.12, 0.13, P);      // grip
    gbox(g, 0, -0.14, -0.08, 0.06, 0.05, 0.11, A);       // mag base
    gcyl(g, 0, 0.01, -0.33, 0.016, 0.06, A);
    gbox(g, 0, 0.05, -0.3, 0.03, 0.03, 0.04, P);
    gbox(g, 0, 0.05, -0.06, 0.03, 0.03, 0.04, P);
    muzzleZ = -0.38; sightY = 0.07;
  }

  // attachments
  const an = ANCH[kind];
  if (an) {
    if (atts.includes('extmag')) {
      gbox(g, 0, an.my - 0.06, an.mzz, 0.058, 0.22, 0.1, B2);
    }
    if (atts.includes('grip') && kind !== 'pistol') {
      gbox(g, 0, an.gy, an.gz, 0.04, 0.12, 0.05, P);
    }
    if (atts.includes('optic')) {
      gbox(g, 0, an.oy + 0.02, an.oz, 0.045, 0.05, 0.1, P);
      gbox(g, 0, an.oy + 0.055, an.oz, 0.05, 0.03, 0.09, A);
      const dot = gbox(g, 0, an.oy + 0.052, an.oz - 0.02, 0.008, 0.008, 0.008, GUNMAT.dot);
      dot.scale.set(1, 1, 1);
      sightY = Math.max(sightY, an.oy + 0.07);
    }
    if (atts.includes('suppressor')) {
      gcyl(g, 0, an.by, an.mz - 0.1, 0.034, 0.3, GUNMAT.supp);
      muzzleZ = an.mz - 0.26;
    }
  }

  // hands
  const h1 = gbox(g, 0.0, -0.16, -0.02, 0.11, 0.13, 0.15, GUNMAT.hand); // trigger hand
  h1.rotation.x = 0.25;
  if (kind !== 'pistol' && kind !== 'revolver') {
    const h2 = gbox(g, 0.0, -0.14, -0.6, 0.12, 0.11, 0.18, GUNMAT.hand); // support hand
    h2.rotation.x = -0.1;
  }
  g.userData.muzzleZ = muzzleZ;
  g.userData.sightY = sightY;
  return g;
}

/* ------------------------------------------------------------
   EFFECTS
   ------------------------------------------------------------ */
const FX = {
  group: null,
  items: [],
  decals: [],
  decalIdx: 0,
  maxDecals: 140,
  splats: [],
  splatIdx: 0,
  maxSplats: 40,
  casings: 0,

  init(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    // decal pool
    const dGeo = new THREE.CircleGeometry(0.055, 7);
    const dMat = new THREE.MeshBasicMaterial({ color: 0x14161a, transparent: true, opacity: 0.85, depthWrite: false });
    for (let i = 0; i < this.maxDecals; i++) {
      const d = new THREE.Mesh(dGeo, dMat);
      d.visible = false;
      d.renderOrder = 2;
      this.group.add(d);
      this.decals.push(d);
    }
    // spark texture
    this.sparkTex = canvasTex(32, 32, (g) => {
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.35, 'rgba(255,210,120,.9)');
      grd.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    });
    this.smokeTex = canvasTex(64, 64, (g) => {
      const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, 'rgba(255,255,255,.55)');
      grd.addColorStop(0.5, 'rgba(255,255,255,.22)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    });
    this.flashTex = canvasTex(64, 64, (g) => {
      g.translate(32, 32);
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, 30);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.3, 'rgba(255,215,120,.9)');
      grd.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = grd;
      for (let i = 0; i < 6; i++) {
        g.rotate(Math.PI / 3);
        g.beginPath(); g.moveTo(0, -3); g.lineTo(30, 0); g.lineTo(0, 3); g.closePath(); g.fill();
      }
      g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill();
    });
    this.ringTex = canvasTex(64, 64, (g) => {
      const grd = g.createRadialGradient(32, 32, 20, 32, 32, 31);
      grd.addColorStop(0, 'rgba(255,220,160,0)');
      grd.addColorStop(0.7, 'rgba(255,200,120,.8)');
      grd.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    });
    // blood splats + scorch marks on the ground
    const sGeo = new THREE.CircleGeometry(0.5, 10);
    for (let i = 0; i < this.maxSplats; i++) {
      const m = new THREE.Mesh(sGeo, new THREE.MeshBasicMaterial({ color: 0x5a0d0a, transparent: true, opacity: 0.75, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      m.renderOrder = 1;
      this.group.add(m);
      this.splats.push(m);
    }
    this.casingGeo = new THREE.BoxGeometry(0.018, 0.018, 0.05);
    this.casingMat = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.35, metalness: 0.9 });
    this.bloodTex = canvasTex(32, 32, (g) => {
      const grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grd.addColorStop(0, 'rgba(255,60,50,1)');
      grd.addColorStop(1, 'rgba(120,0,0,0)');
      g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
    });
  },

  decal(pos, normalA) {
    const d = this.decals[this.decalIdx++ % this.maxDecals];
    d.position.copy(pos);
    d.lookAt(pos.clone().add(new V3(0, normalA === 1 ? 1 : normalA === 2 ? 0 : 0, normalA === 2 ? 1 : 0)));
    d.rotation.z = rand(0, 6.28);
    d.visible = true;
  },

  spark(pos, color) {
    const mat = new THREE.SpriteMaterial({ map: this.sparkTex, color: color || 0xffcc66, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(rand(0.18, 0.32));
    this.group.add(s);
    this.items.push({ obj: s, life: 0, ttl: 0.16, kind: 'spark' });
  },

  blood(pos, dir) {
    for (let i = 0; i < 7; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.bloodTex, color: 0xd42a1c, transparent: true, opacity: 0.95, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos).add(new V3(rand(-0.1, 0.1), rand(-0.1, 0.1), rand(-0.1, 0.1)));
      sp.scale.setScalar(rand(0.08, 0.22));
      this.group.add(sp);
      const v = new V3(rand(-1.6, 1.6), rand(0.2, 2.4), rand(-1.6, 1.6));
      if (dir) v.addScaledVector(dir, rand(1.5, 4));
      this.items.push({ obj: sp, life: 0, ttl: rand(0.3, 0.6), kind: 'blood', vel: v });
    }
    if (Math.random() < 0.6) this.splat(new V3(pos.x + rand(-0.5, 0.5), 0, pos.z + rand(-0.5, 0.5)), rand(0.25, 0.6), 0x5a0d0a);
  },

  splat(pos, size, color) {
    const m = this.splats[this.splatIdx++ % this.maxSplats];
    m.position.set(pos.x, (typeof groundHeightAt === 'function' ? groundHeightAt(pos.x, pos.z, pos.y + 1, 0.05) : 0) + 0.015, pos.z);
    m.scale.setScalar(size);
    m.rotation.z = rand(0, 6.28);
    m.material.color.setHex(color || 0x5a0d0a);
    m.visible = true;
  },

  smoke(pos, size, ttl, color, rise) {
    const mat = new THREE.SpriteMaterial({ map: this.smokeTex, color: color || 0xcfd2d6, transparent: true, opacity: 0.6, depthWrite: false });
    const sp = new THREE.Sprite(mat);
    sp.position.copy(pos);
    sp.scale.setScalar(size);
    this.group.add(sp);
    this.items.push({ obj: sp, life: 0, ttl: ttl || 0.8, kind: 'smoke', size, rise: rise === undefined ? 0.6 : rise, drift: new V3(rand(-0.25, 0.25), 0, rand(-0.25, 0.25)) });
  },

  // spent shell casing flying out of the ejection port
  eject(shooter, def) {
    if (this.casings > 24 || def.suppressedNoShell) return;
    if (def.id === 'shotgun' ? false : false) return;
    const m = new THREE.Mesh(this.casingGeo, this.casingMat);
    const cam = shooter.camera;
    const right = new V3(Math.cos(shooter.yaw), 0, -Math.sin(shooter.yaw));
    const p = playerMuzzleWorld().clone();
    p.addScaledVector(cam.getWorldDirection(new V3()), 0.75);
    p.addScaledVector(right, 0.08);
    p.y -= 0.02;
    m.position.copy(p);
    this.group.add(m);
    this.casings++;
    const big = def.id === 'shotgun' || def.id === 'sniper' || def.id === 'revolver';
    if (big) m.scale.set(1.5, 1.5, 1.5);
    this.items.push({ obj: m, life: 0, ttl: 2.4, kind: 'casing', bounced: 0,
      vel: right.clone().multiplyScalar(rand(1.6, 2.6)).add(new V3(0, rand(1.6, 2.8), 0)).addScaledVector(cam.getWorldDirection(new V3()), -0.3),
      spin: new V3(rand(-14, 14), rand(-14, 14), rand(-14, 14)) });
  },

  // bullet strike: chips, dust puff and a spark, replaces the old single spark
  impact(pos, dir) {
    this.spark(pos, 0xffbb66);
    const back = dir ? dir.clone().multiplyScalar(-1) : new V3(0, 1, 0);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({ map: this.sparkTex, color: 0xcfc6b4, transparent: true, opacity: 0.9, depthWrite: false });
      const sp = new THREE.Sprite(mat);
      sp.position.copy(pos);
      sp.scale.setScalar(rand(0.04, 0.09));
      this.group.add(sp);
      const v = new V3(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).add(back.clone().multiplyScalar(1.4)).multiplyScalar(rand(1.5, 4));
      this.items.push({ obj: sp, life: 0, ttl: rand(0.25, 0.5), kind: 'debris', vel: v });
    }
    if (Math.random() < 0.7) this.smoke(pos.clone().addScaledVector(back, 0.08), rand(0.25, 0.45), rand(0.5, 0.9), 0xbdb6a8, 0.35);
  },

  tracer(from, to, color) {
    const geo = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
    const mat = new THREE.LineBasicMaterial({ color: color || 0xaeeaff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this.items.push({ obj: line, life: 0, ttl: 0.07, kind: 'tracer' });
  },

  muzzleFlash(worldPos, color, scale) {
    const k = scale || 1;
    const mat = new THREE.SpriteMaterial({ map: this.flashTex, color: color || 0xffd070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    mat.rotation = rand(0, 6.28);
    const s = new THREE.Sprite(mat);
    s.position.copy(worldPos);
    s.scale.setScalar(rand(0.45, 0.7) * k);
    this.group.add(s);
    this.items.push({ obj: s, life: 0, ttl: 0.065, kind: 'flash' });
    // little smoke wisp after each shot
    if (Math.random() < 0.55) this.smoke(worldPos, rand(0.12, 0.2), rand(0.5, 0.9), 0xd5d8dc, 0.5);
  },

  explosion(pos, radius) {
    const mat = new THREE.SpriteMaterial({ map: this.sparkTex, color: 0xffa33c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(mat);
    s.position.copy(pos);
    s.scale.setScalar(1.2);
    this.group.add(s);
    this.items.push({ obj: s, life: 0, ttl: 0.5, kind: 'boom', grow: radius * 2.4 });

    const light = new THREE.PointLight(0xffa040, 12, radius * 5, 2);
    light.position.copy(pos);
    this.group.add(light);
    this.items.push({ obj: light, life: 0, ttl: 0.35, kind: 'light' });

    // shockwave ring, smoke plume and a scorch mark
    const ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ringTex, color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.position.copy(pos);
    ring.scale.setScalar(0.8);
    this.group.add(ring);
    this.items.push({ obj: ring, life: 0, ttl: 0.45, kind: 'boom', grow: radius * 3.4 });
    for (let i = 0; i < 9; i++) {
      this.smoke(pos.clone().add(new V3(rand(-0.8, 0.8), rand(0, 1.2), rand(-0.8, 0.8))), rand(2.2, 4.2) * (radius / 6.5), rand(1.6, 2.8), i % 3 === 0 ? 0x3a3a3a : 0x6b6b6b, rand(1.0, 2.2));
    }
    this.splat(new V3(pos.x, 0, pos.z), radius * 0.45, 0x16130f);
    for (let i = 0; i < 14; i++) {
      const m2 = new THREE.SpriteMaterial({ map: this.sparkTex, color: 0xffb050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const sp = new THREE.Sprite(m2);
      sp.position.copy(pos);
      sp.scale.setScalar(rand(0.2, 0.5));
      this.group.add(sp);
      this.items.push({ obj: sp, life: 0, ttl: rand(0.3, 0.7), kind: 'debris', vel: new V3(rand(-1, 1), rand(0.2, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 11)) });
    }
  },

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life += dt;
      const k = it.life / it.ttl;
      if (k >= 1) {
        this.group.remove(it.obj);
        if (it.kind === 'casing') this.casings = Math.max(0, this.casings - 1);
        else if (it.obj.material) it.obj.material.dispose();
        if (it.obj.geometry && it.kind === 'tracer') it.obj.geometry.dispose();
        this.items.splice(i, 1);
        continue;
      }
      if (it.kind === 'smoke') {
        it.obj.material.opacity = 0.6 * (1 - k) * Math.min(1, k * 6);
        it.obj.scale.setScalar(it.size * (1 + k * 2.2));
        it.obj.position.y += it.rise * dt;
        it.obj.position.addScaledVector(it.drift, dt);
      } else if (it.kind === 'casing') {
        it.vel.y -= 14 * dt;
        const o = it.obj;
        o.position.addScaledVector(it.vel, dt);
        o.rotation.x += it.spin.x * dt; o.rotation.y += it.spin.y * dt; o.rotation.z += it.spin.z * dt;
        const gy = (typeof groundHeightAt === 'function' ? groundHeightAt(o.position.x, o.position.z, o.position.y + 0.3, 0.02) : 0) + 0.012;
        if (o.position.y < gy) {
          o.position.y = gy;
          if (it.vel.y < -0.8 && it.bounced < 3) { it.vel.y *= -0.35; it.vel.x *= 0.5; it.vel.z *= 0.5; it.bounced++; }
          else { it.vel.set(0, 0, 0); it.spin.set(0, 0, 0); }
        }
        if (k > 0.8) o.scale.multiplyScalar(1 - dt * 3);
      } else if (it.kind === 'spark' || it.kind === 'flash') {
        it.obj.material.opacity = 1 - k;
        it.obj.scale.multiplyScalar(1 + dt * 3);
      } else if (it.kind === 'blood' || it.kind === 'debris') {
        it.obj.material.opacity = 1 - k;
        it.obj.position.addScaledVector(it.vel, dt);
        it.vel.y -= 9 * dt;
        it.obj.scale.multiplyScalar(1 - dt * 0.8);
      } else if (it.kind === 'tracer') {
        it.obj.material.opacity = 0.85 * (1 - k);
      } else if (it.kind === 'boom') {
        it.obj.material.opacity = 1 - k;
        it.obj.scale.setScalar(1.2 + it.grow * k);
      } else if (it.kind === 'light') {
        it.obj.intensity = 12 * (1 - k);
      }
    }
  },

  clear() {
    for (const it of this.items) {
      this.group.remove(it.obj);
      if (it.kind !== 'casing' && it.obj.material) it.obj.material.dispose();
    }
    this.items.length = 0;
    this.casings = 0;
    for (const d of this.decals) d.visible = false;
    for (const m of this.splats) m.visible = false;
  }
};
