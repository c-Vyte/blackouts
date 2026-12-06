/* ------------------------------------------------------------
   MAPS — three arenas, each with its own look, size and layout
   ------------------------------------------------------------ */

// small seeded random so a map always builds the same way
function seededRand(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tintedTex(tex, rx, ry) {
  const t = tex.clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  return t;
}
function stdMat(color, opts) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.9 }, opts || {}));
}

/* ---------- shared building helpers ---------- */

// wall along X (at fixed z) or along Z (at fixed x) with door / window openings
function wallRun(axis, fixed, from, to, h, mat, openings, t) {
  t = t || 0.55;
  const ops = (openings || []).slice().sort((a, b) => a.c - b.c);
  const seg = (a, b, y0, y1) => {
    const len = b - a;
    if (len < 0.05 || y1 - y0 < 0.05) return;
    const mid = (a + b) / 2;
    if (axis === 'x') block(mid, y0, fixed, len, y1 - y0, t, mat);
    else block(fixed, y0, mid, t, y1 - y0, len, mat);
  };
  let cur = from;
  for (const o of ops) {
    const a = o.c - o.w / 2, b = o.c + o.w / 2;
    seg(cur, a, 0, h);
    if (o.type === 'window') { seg(a, b, 0, 1.0); seg(a, b, 2.2, h); }
    else seg(a, b, Math.min(h - 0.5, 2.35), h);        // lintel above a doorway
    cur = b;
  }
  seg(cur, to, 0, h);
}

// straight run of steps. dir is 'e','w','n','s' (direction you climb toward)
function stairRun(x, z, dir, steps, rise, run, width, mat) {
  const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0;
  const dz = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
  for (let i = 0; i < steps; i++) {
    const sx = x + dx * (i + 0.5) * run, sz = z + dz * (i + 0.5) * run;
    const w = dx ? run + 0.04 : width, d = dz ? run + 0.04 : width;
    block(sx, i * rise, sz, w, rise, d, mat);
  }
}

// hollow building. door: letters of the sides with a doorway ('n','s','e','w'), e.g. 'ew'
function house(cx, cz, w, d, h, door, mats, opts) {
  opts = opts || {};
  const t = 0.55, gap = opts.doorW || 3.6;
  const has = side => door.indexOf(side) >= 0;
  const ops = (side, len) => {
    const o = [];
    if (has(side)) o.push({ c: 0, w: gap, type: 'door' });
    else if (opts.windows !== false && len > 7) {
      o.push({ c: -len * 0.22, w: 2.2, type: 'window' });
      if (len > 10) o.push({ c: len * 0.24, w: 2.2, type: 'window' });
    }
    return o;
  };
  const shift = (arr, base) => arr.map(o => ({ c: base + o.c, w: o.w, type: o.type }));
  wallRun('x', cz - d / 2, cx - w / 2, cx + w / 2, h, mats.wall, shift(ops('n', w), cx), t);
  wallRun('x', cz + d / 2, cx - w / 2, cx + w / 2, h, mats.wall, shift(ops('s', w), cx), t);
  wallRun('z', cx - w / 2, cz - d / 2, cz + d / 2, h, mats.wall, shift(ops('w', d), cz), t);
  wallRun('z', cx + w / 2, cz - d / 2, cz + d / 2, h, mats.wall, shift(ops('e', d), cz), t);
  // roof slab
  block(cx, h, cz, w + 0.7, 0.4, d + 0.7, mats.roof);
  const top = h + 0.4;
  // parapet cover on the roof, left open on the stair side
  if (opts.parapet !== false) {
    const ps = 0.5, e = 0.25;
    if (opts.stairs !== 'n') block(cx, top, cz - d / 2 - 0.1, w * 0.9, ps, 0.35, mats.wall);
    if (opts.stairs !== 's') block(cx, top, cz + d / 2 + 0.1, w * 0.9, ps, 0.35, mats.wall);
    if (opts.stairs !== 'w') block(cx - w / 2 - 0.1, top, cz, 0.35, ps, d * 0.9, mats.wall);
    if (opts.stairs !== 'e') block(cx + w / 2 + 0.1, top, cz, 0.35, ps, d * 0.9, mats.wall);
  }
  // exterior stairs up to the roof
  if (opts.stairs) {
    const steps = Math.ceil(top / 0.46), rise = top / steps, run = 1.0, width = 2.0;
    const s = opts.stairs;
    if (s === 'e' || s === 'w') {
      const sx = cx + (s === 'e' ? 1 : -1) * (w / 2 + 0.35 + width / 2);
      stairRun(sx, cz - d / 2 + 0.5, 's', steps, rise, run, width, mats.stair || mats.wall);
    } else {
      const sz = cz + (s === 's' ? 1 : -1) * (d / 2 + 0.35 + width / 2);
      stairRun(cx - w / 2 + 0.5, sz, 'e', steps, rise, run, width, mats.stair || mats.wall);
    }
  }
}

function truckProp(cx, cz, alongX, bodyMat, cabMat) {
  const L = 5.2, W = 2.3;
  const bw = alongX ? L : W, bd = alongX ? W : L;
  block(cx, 0.35, cz, bw, 1.9, bd, bodyMat);
  const off = alongX ? [L / 2 + 0.9, 0] : [0, L / 2 + 0.9];
  block(cx + off[0], 0.35, cz + off[1], alongX ? 1.8 : W, 2.3, alongX ? W : 1.8, cabMat);
  // wheels as low non-solid dark blocks
  const wheel = stdMat(0x1a1a1a);
  for (const s of [-1, 1]) {
    for (const f of [-1.4, 1.4]) {
      if (alongX) block(cx + f, 0, cz + s * (W / 2 + 0.05), 0.9, 0.9, 0.3, wheel, { solid: false });
      else block(cx + s * (W / 2 + 0.05), 0, cz + f, 0.3, 0.9, 0.9, wheel, { solid: false });
    }
  }
}

function marketStall(cx, cz, alongX, clothMat, woodMat) {
  const w = alongX ? 3.2 : 1.6, d = alongX ? 1.6 : 3.2;
  block(cx, 0, cz, w, 1.0, d, woodMat);
  const px = alongX ? 1.5 : 0.7, pz = alongX ? 0.7 : 1.5;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(cx + sx * px, 0, cz + sz * pz, 0.12, 2.5, 0.12, woodMat, { solid: false, shadow: false });
  block(cx, 2.5, cz, w + 0.6, 0.1, d + 0.6, clothMat, { solid: false });
}

function scatterProps(list, fn) { for (const p of list) fn.apply(null, p); }

/* ---------- sky ---------- */
const SKY = { mesh: null, mat: null };
function buildSky(scene) {
  if (SKY.mesh) return;
  const geo = new THREE.SphereGeometry(300, 24, 16);
  SKY.mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x4f7fb0) },
      horizon: { value: new THREE.Color(0xbfd4e6) },
      bottom: { value: new THREE.Color(0x5a606a) },
      sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4) },
      sunColor: { value: new THREE.Color(0xfff0cc) }
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; varying vec3 vDir;',
      'void main(){',
      '  vec3 d = normalize(vDir); float h = d.y;',
      '  vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.5)) : mix(horizon, bottom, clamp(-h * 3.0, 0.0, 1.0));',
      '  float sd = max(dot(d, normalize(sunDir)), 0.0);',
      '  col += sunColor * (pow(sd, 1200.0) * 2.5 + pow(sd, 16.0) * 0.22);',
      '  gl_FragColor = vec4(col, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });
  SKY.mesh = new THREE.Mesh(geo, SKY.mat);
  SKY.mesh.renderOrder = -10;
  SKY.mesh.frustumCulled = false;
  scene.add(SKY.mesh);
}

function applyMapLook(map) {
  const L = map.look;
  scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
  scene.background = new THREE.Color(L.horizon);
  if (hemiLight) {
    if (hemiLight.color && hemiLight.color.setHex) hemiLight.color.setHex(L.hemiSky);
    if (hemiLight.groundColor && hemiLight.groundColor.setHex) hemiLight.groundColor.setHex(L.hemiGround);
    hemiLight.intensity = L.hemiI;
  }
  if (sunLight) {
    if (sunLight.color && sunLight.color.setHex) sunLight.color.setHex(L.sun);
    sunLight.intensity = L.sunI;
    sunLight.position.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]);
    const e = map.shadowExt, sc = sunLight.shadow.camera;
    sc.left = -e; sc.right = e; sc.top = e; sc.bottom = -e; sc.near = 5; sc.far = 260;
    if (sc.updateProjectionMatrix) sc.updateProjectionMatrix();
  }
  if (renderer) renderer.toneMappingExposure = L.exposure;
  if (SKY.mat) {
    const u = SKY.mat.uniforms;
    u.top.value.setHex(L.skyTop); u.horizon.value.setHex(L.horizon); u.bottom.value.setHex(L.skyBottom);
    u.sunColor.value.setHex(L.sun);
    u.sunDir.value.set(L.sunPos[0], L.sunPos[1], L.sunPos[2]).normalize();
  }
}

/* ---------- materials cache (textures exist once buildTextures ran) ---------- */
const MAPMAT = {};
function outpostMats() {
  if (!MAPMAT.outpost) {
    const tc = TEX.concrete;
    MAPMAT.outpost = {
      ground: new THREE.MeshStandardMaterial({ map: tintedTex(tc, 22, 22), color: 0xd9bb8a, roughness: 1 }),
      wall: new THREE.MeshStandardMaterial({ map: tc, color: 0xb59a72, roughness: 0.95 }),
      adobe: new THREE.MeshStandardMaterial({ map: tc, color: 0xcdb083, roughness: 0.95 }),
      adobeDark: new THREE.MeshStandardMaterial({ map: tc, color: 0xa68a62, roughness: 0.95 }),
      roof: new THREE.MeshStandardMaterial({ map: tc, color: 0x8d7456, roughness: 0.95 }),
      wood: stdMat(0x6b4a2a),
      clothA: stdMat(0xa83a2e, { side: THREE.DoubleSide }),
      clothB: stdMat(0x2e5a8a, { side: THREE.DoubleSide }),
      clothC: stdMat(0xc9902f, { side: THREE.DoubleSide }),
      truckA: new THREE.MeshStandardMaterial({ map: TEX.metal, color: 0x7a6a4a, roughness: 0.7, metalness: 0.35 }),
      truckB: new THREE.MeshStandardMaterial({ map: TEX.metal, color: 0x4d6a52, roughness: 0.7, metalness: 0.35 }),
      dune: stdMat(0xc9a877, { roughness: 1 })
    };
  }
  return MAPMAT.outpost;
}
function harborMats() {
  if (!MAPMAT.harbor) {
    const tm = TEX.metal;
    const mk = c => new THREE.MeshStandardMaterial({ map: tm, color: c, roughness: 0.62, metalness: 0.45 });
    MAPMAT.harbor = {
      ground: new THREE.MeshStandardMaterial({ map: tintedTex(TEX.asphalt, 16, 16), color: 0x9aa0a8, roughness: 0.95 }),
      wall: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0x8a9096, roughness: 0.92 }),
      concrete: new THREE.MeshStandardMaterial({ map: TEX.concrete, color: 0xb7bbc0, roughness: 0.9 }),
      roof: new THREE.MeshStandardMaterial({ map: tm, color: 0x6e7880, roughness: 0.7, metalness: 0.4 }),
      conts: [mk(0x4f7fa8), mk(0xa8564c), mk(0x4f8a5a), mk(0xc9a43a), mk(0x9aa2ab), mk(0xd7dce0), mk(0xb87333)],
      steel: new THREE.MeshStandardMaterial({ map: tm, color: 0xc7a23a, roughness: 0.5, metalness: 0.6 }),
      line: stdMat(0xe8e2c8, { roughness: 1 })
    };
  }
  return MAPMAT.harbor;
}

/* ============================================================
   MAP DEFINITIONS
   ============================================================ */
const MAPS = {};

MAPS.yard = {
  id: 'yard', name: 'WAREHOUSE YARD', size: 76, wallH: 9, shadowExt: 60,
  desc: 'Compact industrial arena. Fast fights around a central blockhouse.',
  skirt: 0x2c2f33,
  flags: [[-24, 3], [0, 0], [24, -3]],
  look: { skyTop: 0x4f7fb0, horizon: 0xbfd4e6, skyBottom: 0x5a606a, fog: 0x9fb0c0, fogNear: 70, fogFar: 190,
    hemiSky: 0xbfd4e6, hemiGround: 0x4a4438, hemiI: 0.85, sun: 0xfff2d8, sunI: 2.1, sunPos: [42, 58, 28], exposure: 1.05 },
  materials: () => ({ ground: MAT.asphalt, wall: MAT.concreteDark }),
  build: buildYard
};

MAPS.outpost = {
  id: 'outpost', name: 'DUSTLINE OUTPOST', size: 130, wallH: 9, shadowExt: 90,
  desc: 'Big desert village. Houses, a market street, rooftops and a sniper tower.',
  skirt: 0xb99a6a,
  flags: [[-38, 4], [0, 10], [38, -4]],
  look: { skyTop: 0x2f6fc0, horizon: 0xf1dfc0, skyBottom: 0x8a7556, fog: 0xe0c9a0, fogNear: 95, fogFar: 270,
    hemiSky: 0xe8d9bc, hemiGround: 0x6b5a40, hemiI: 0.85, sun: 0xffe0b0, sunPos: [70, 52, -30], sunI: 2.4, exposure: 1.1 },
  materials: () => { const m = outpostMats(); return { ground: m.ground, wall: m.wall }; },
  build(half) {
    const m = outpostMats();
    const hm = { wall: m.adobe, roof: m.roof, stair: m.adobeDark };
    // [cx, cz, w, d, h, doors, stairs]
    const houses = [
      [-34, -40, 14, 11, 3.6, 's', 'e'], [-10, -44, 10, 9, 3.2, 'w', null], [14, -42, 12, 10, 3.4, 'sn', 'w'],
      [42, -38, 14, 12, 3.8, 'w', null], [-50, -14, 10, 12, 3.2, 'e', 's'], [-24, -18, 9, 9, 3.0, 'n', null],
      [24, -20, 10, 9, 3.2, 's', null], [50, -6, 10, 12, 3.4, 'wn', 'n'], [-46, 18, 12, 10, 3.4, 'e', null],
      [-20, 28, 10, 10, 3.2, 'ns', 'e'], [22, 30, 12, 10, 3.6, 'n', null], [46, 28, 14, 11, 3.4, 'w', 's'],
      [-6, 46, 10, 9, 3.0, 'e', null], [10, 50, 9, 8, 3.0, 'w', null], [-56, -44, 9, 9, 3.0, 'e', null]
    ];
    for (const h of houses) house(h[0], h[1], h[2], h[3], h[4], h[5], hm, { stairs: h[6] || undefined });

    // plaza fountain + low walls
    block(0, 0, 0, 5.4, 0.8, 5.4, m.adobeDark);
    block(0, 0.8, 0, 2.4, 1.3, 2.4, m.adobe);
    for (const [bx, bz, r] of [[-7, -5, false], [7, 5, false], [-5, 7, true], [5, -7, true]]) {
      const w = r ? 0.5 : 4, d = r ? 4 : 0.5;
      block(bx, 0, bz, w, 1.0, d, m.adobeDark);
    }

    // market street stalls
    const cloths = [m.clothA, m.clothB, m.clothC];
    [-44, -33, -22, 22, 33, 44].forEach((x, i) => {
      marketStall(x, i % 2 ? 7.5 : -7.5, true, cloths[i % 3], m.wood);
    });

    // wrecked trucks as cover
    truckProp(-14, 11, true, m.truckA, m.truckB);
    truckProp(13, -9, true, m.truckB, m.truckA);
    truckProp(-37, 6, false, m.truckA, m.truckA);
    truckProp(35, 10, false, m.truckB, m.truckB);
    truckProp(0, -28, true, m.truckA, m.truckB);
    truckProp(2, 33, true, m.truckB, m.truckA);

    // SW walled compound with a gate on the north and east
    const cxC = -44, czC = 46, cw = 22, cd = 16, ch = 2.8;
    wallRun('x', czC - cd / 2, cxC - cw / 2, cxC + cw / 2, ch, m.wall, [{ c: cxC - 1, w: 4, type: 'door' }], 0.7);
    wallRun('x', czC + cd / 2, cxC - cw / 2, cxC + cw / 2, ch, m.wall, [], 0.7);
    wallRun('z', cxC - cw / 2, czC - cd / 2, czC + cd / 2, ch, m.wall, [], 0.7);
    wallRun('z', cxC + cw / 2, czC - cd / 2, czC + cd / 2, ch, m.wall, [{ c: czC + 1, w: 4, type: 'door' }], 0.7);
    house(cxC - 6, czC + 2, 6, 6, 3.0, 'e', hm, { windows: false });
    crateStack(cxC + 5, czC - 3, 3, 1.5); crateStack(cxC + 7, czC + 4, 2, 1.4);

    // sniper tower in the NE corner
    const tx = 52, tz = -54;
    for (const [lx, lz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) block(tx + lx, 0, tz + lz, 0.7, 5.4, 0.7, m.wall);
    block(tx, 5.4, tz, 6.4, 0.4, 6.4, m.roof);
    block(tx, 5.8, tz - 3, 6.4, 0.9, 0.3, m.wall);
    block(tx, 5.8, tz + 3, 6.4, 0.9, 0.3, m.wall);
    block(tx + 3, 5.8, tz, 0.3, 0.9, 6.4, m.wall);
    const tsteps = 12, trise = 5.8 / tsteps;
    stairRun(tx - 3.2 - tsteps * 1.0, tz + 0.5, 'e', tsteps, trise, 1.0, 2.0, m.adobeDark);

    // crates and barriers sprinkled around
    scatterProps([[-16, -6, 2, 1.5], [18, 6, 3, 1.4], [-30, 14, 2, 1.5], [32, -16, 2, 1.5], [-8, 22, 3, 1.5],
      [8, -24, 2, 1.4], [-54, 4, 2, 1.5], [56, 10, 2, 1.4], [-28, -32, 2, 1.5], [30, 44, 2, 1.5], [-2, -52, 3, 1.4], [54, 50, 2, 1.5]],
      (x, z, n, sz) => crateStack(x, z, n, sz));
    scatterProps([[-12, 0, 5, true], [12, 2, 5, true], [-26, 6, 6, false], [28, -8, 6, false], [-40, -26, 7, false],
      [40, 18, 7, false], [4, 20, 5, true], [-4, -18, 5, true], [-58, 30, 6, true], [58, -30, 6, true]],
      (x, z, len, rot) => barrier(x, z, len, rot));
    // sandbag nests
    for (const [sx, sz] of [[-30, 0], [30, 0], [0, -14], [0, 18]]) {
      block(sx, 0, sz, 3, 0.8, 0.9, MAT.sand); block(sx, 0, sz + 1, 2.2, 1.5, 0.9, MAT.sand);
    }

    // dunes outside the walls
    const rnd = seededRand(7);
    for (let i = 0; i < 30; i++) {
      const a = rnd() * Math.PI * 2, r = 80 + rnd() * 90;
      const w = 20 + rnd() * 40, h = 4 + rnd() * 9, d = 20 + rnd() * 40;
      const dn = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m.dune);
      dn.position.set(Math.cos(a) * r, h / 2 - 1.2, Math.sin(a) * r);
      dn.rotation.y = rnd() * 3;
      worldGroup.add(dn);
    }
  }
};

MAPS.harbor = {
  id: 'harbor', name: 'HARBOR 9', size: 100, wallH: 9, shadowExt: 72,
  desc: 'Container port. Tight lanes, warehouses and a crane in the middle.',
  skirt: 0x2d3a47,
  flags: [[-30, -13], [0, 0], [30, 13]],
  look: { skyTop: 0x56697e, horizon: 0xaab7c4, skyBottom: 0x3c4650, fog: 0x93a2b0, fogNear: 55, fogFar: 175,
    hemiSky: 0x9fb2c6, hemiGround: 0x3c3a36, hemiI: 0.9, sun: 0xffd0a0, sunI: 1.6, sunPos: [-46, 38, 30], exposure: 1.0 },
  materials: () => { const m = harborMats(); return { ground: m.ground, wall: m.wall }; },
  build(half) {
    const m = harborMats();
    const rnd = seededRand(1309);
    const pickMat = () => m.conts[Math.floor(rnd() * m.conts.length)];

    // container rows north and south, lanes between them
    const xs = [-39, -24, -9, 6, 21, 36];
    const rows = [[-45, 0], [-37, 0], [-29, 0], [29, 1], [37, 1], [45, 1]];
    for (const [rz, south] of rows) {
      for (const x of xs) {
        if (south && Math.abs(x) < 10) continue;      // office lives there
        if (rnd() < 0.28) continue;                   // gaps keep the lanes open
        const rot = rnd() < 0.25;
        const w = rot ? 2.6 : 12, d = rot ? 10 : 2.6;
        const mat = pickMat();
        container(x, rz, w, d, 2.6, mat, 0);
        if (rnd() < 0.35) container(x, rz, w, d, 2.6, pickMat(), 2.6);
      }
    }

    // warehouses with doors at both ends
    const hm = { wall: m.concrete, roof: m.roof };
    house(-34, 0, 24, 16, 5.6, 'ew', hm, { doorW: 4.6, parapet: false });
    house(34, 0, 24, 16, 5.6, 'ew', hm, { doorW: 4.6, parapet: false });
    crateStack(-38, -4, 3, 1.5); crateStack(-30, 4, 2, 1.5); crateStack(-36, 5, 2, 1.4);
    crateStack(38, 4, 3, 1.5); crateStack(30, -4, 2, 1.5); crateStack(36, -5, 2, 1.4);

    // office block with roof stairs
    house(0, 40, 16, 11, 4.0, 'n', { wall: m.concrete, roof: m.roof, stair: m.wall }, { stairs: 'e' });

    // gantry crane over the middle
    for (const px of [-9, 9]) {
      for (const pz of [-6, 6]) block(px, 0, pz, 1.1, 8, 1.1, m.steel);
      block(px, 8, 0, 1.4, 1.1, 14, m.steel);
    }
    block(0, 9.1, 0, 20, 1.0, 1.6, m.steel);

    // cover in the open yard
    scatterProps([[-14, 12, 5, false], [14, -12, 5, false], [-14, -12, 5, true], [14, 12, 5, true],
      [0, 16, 6, false], [0, -16, 6, false], [-4, -6, 4, true], [4, 6, 4, true]],
      (x, z, len, rot) => barrier(x, z, len, rot));
    scatterProps([[-18, 18, 2, 1.5], [18, -18, 2, 1.5], [-6, 12, 2, 1.4], [6, -12, 2, 1.4], [-20, -2, 3, 1.5], [20, 2, 3, 1.5]],
      (x, z, n, sz) => crateStack(x, z, n, sz));

    // rail tracks and lane paint (flat, not solid)
    for (const z of [-20, 20]) {
      block(0, 0, z - 0.7, 98, 0.05, 0.12, MAT.metalGrey, { solid: false, shadow: false });
      block(0, 0, z + 0.7, 98, 0.05, 0.12, MAT.metalGrey, { solid: false, shadow: false });
    }
    for (let x = -44; x <= 44; x += 8) block(x, 0, 0, 3, 0.02, 0.15, m.line, { solid: false, shadow: false });

    // harbor skyline: cranes and stacks beyond the walls
    const sk = stdMat(0x2b3440);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, r = 64 + rnd() * 70;
      const w = 6 + rnd() * 14, h = 8 + rnd() * 34, d = 6 + rnd() * 14;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), sk);
      b.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
      b.rotation.y = rnd() * 3;
      worldGroup.add(b);
    }
  }
};

/* ---------- tower-specific helpers (baseY-aware wall/stair builders) ----------
   The shared wallRun()/stairRun() above always start at y=0, which is fine
   for single-storey buildings but not for stacking floors. These local
   versions take a baseY so a floor's walls/stairs can start partway up. */

// a straight wall run with full-height 'door' gaps or sill+header 'window'
// gaps, starting at baseY instead of always at the ground
function towerWall(axis, fixed, from, to, baseY, h, mat, openings) {
  const segs = (openings || []).slice().sort((a, b) => a.c - b.c);
  const put = (a, b, y0, y1) => {
    const len = b - a;
    if (len < 0.05 || y1 - y0 < 0.05) return;
    const mid = (a + b) / 2;
    if (axis === 'x') block(mid, y0, fixed, len, y1 - y0, 0.5, mat);
    else block(fixed, y0, mid, 0.5, y1 - y0, len, mat);
  };
  let cur = from;
  for (const o of segs) {
    const a = o.c - o.w / 2, b = o.c + o.w / 2;
    put(cur, a, baseY, baseY + h);
    if (o.type === 'window') { put(a, b, baseY, baseY + 1.1); put(a, b, baseY + h - 1.1, baseY + h); }
    cur = b;
  }
  put(cur, to, baseY, baseY + h);
}

// one open floor's four walls: a door opposite north/south (so a stair can
// land on either side) and a window pair on the other two sides
function towerFloorWalls(cx, cz, w, d, baseY, h, mat) {
  const doorW = 3.4, winW = 2.8;
  towerWall('x', cz + d / 2, cx - w / 2, cx + w / 2, baseY, h, mat, [{ c: cx, w: doorW, type: 'door' }]); // south
  towerWall('x', cz - d / 2, cx - w / 2, cx + w / 2, baseY, h, mat, [{ c: cx, w: doorW, type: 'door' }]); // north
  towerWall('z', cx + w / 2, cz - d / 2, cz + d / 2, baseY, h, mat,
    [{ c: cz - d * 0.24, w: winW, type: 'window' }, { c: cz + d * 0.24, w: winW, type: 'window' }]); // east
  towerWall('z', cx - w / 2, cz - d / 2, cz + d / 2, baseY, h, mat,
    [{ c: cz - d * 0.24, w: winW, type: 'window' }, { c: cz + d * 0.24, w: winW, type: 'window' }]); // west
}

// low roof parapet, with one gap on the south side for the final stair flight
function towerRoofParapet(cx, cz, w, d, baseY, h, mat) {
  towerWall('x', cz + d / 2, cx - w / 2, cx + w / 2, baseY, h, mat, [{ c: cx, w: 3.4, type: 'door' }]);
  towerWall('x', cz - d / 2, cx - w / 2, cx + w / 2, baseY, h, mat, []);
  towerWall('z', cx + w / 2, cz - d / 2, cz + d / 2, baseY, h, mat, []);
  towerWall('z', cx - w / 2, cz - d / 2, cz + d / 2, baseY, h, mat, []);
}

// a straight exterior flight starting at baseY; returns where its top lands
function towerFlight(x, z, dir, baseY, steps, rise, run, width, mat) {
  const dx = dir === 'e' ? 1 : dir === 'w' ? -1 : 0;
  const dz = dir === 's' ? 1 : dir === 'n' ? -1 : 0;
  for (let i = 0; i < steps; i++) {
    const sx = x + dx * (i + 0.5) * run, sz = z + dz * (i + 0.5) * run;
    const bw = dx ? run + 0.04 : width, bd = dz ? run + 0.04 : width;
    block(sx, baseY + i * rise, sz, bw, rise, bd, mat);
  }
  return { x: x + dx * steps * run, z: z + dz * steps * run, y: baseY + steps * rise };
}

// a generous landing platform just outside a wall, bridging a stair's last
// tread to the doorway at that floor — bigger than it needs to be on purpose,
// since the stepHeight tolerance smooths over a little seam but not a gap
function towerLanding(cx, cz, topY, mat) {
  block(cx, topY - 0.25, cz, 3.4, 0.25, 2.2, mat);
}

function towerMats() {
  if (!MAPMAT.tower) {
    const tc = TEX.concrete, tm = TEX.metal;
    MAPMAT.tower = {
      ground: new THREE.MeshStandardMaterial({ map: tintedTex(TEX.asphalt, 20, 20), color: 0x8d94a0, roughness: 0.95 }),
      wall: new THREE.MeshStandardMaterial({ map: tc, color: 0x9ba3ac, roughness: 0.85 }),
      wallDark: new THREE.MeshStandardMaterial({ map: tc, color: 0x565d66, roughness: 0.85 }),
      slab: new THREE.MeshStandardMaterial({ map: tc, color: 0x454b53, roughness: 0.9 }),
      stair: new THREE.MeshStandardMaterial({ map: tm, color: 0x6b7178, roughness: 0.6, metalness: 0.5 }),
      trim: new THREE.MeshStandardMaterial({ map: tm, color: 0xd3742f, roughness: 0.55, metalness: 0.4 }),
      low: new THREE.MeshStandardMaterial({ map: tc, color: 0x6a7079, roughness: 0.9 })
    };
  }
  return MAPMAT.tower;
}

MAPS.tower = {
  id: 'tower', name: 'BLACKOUT TOWER', size: 100, wallH: 9, shadowExt: 76,
  desc: 'A 3-storey tower with exterior stairs to a rooftop nest, surrounded by a low yard.',
  skirt: 0x23262b,
  flags: [[0, 0], [-32, -28], [32, 28]],
  look: { skyTop: 0x1c2a44, horizon: 0xc98a5c, skyBottom: 0x2a2f3a, fog: 0x4a4f5c, fogNear: 60, fogFar: 185,
    hemiSky: 0x5d6b85, hemiGround: 0x2a2620, hemiI: 0.7, sun: 0xffb06a, sunI: 1.5, sunPos: [-48, 18, 40], exposure: 1.0 },
  materials: () => { const m = towerMats(); return { ground: m.ground, wall: m.wallDark }; },
  build(half) {
    const m = towerMats();
    const cx = 0, cz = 0, w = 20, d = 16, fh = 3.8;
    const steps = 12, rise = fh / steps, run = 1.0, stairW = 2.4;

    // ground floor: open plan, door south + north, windows east/west
    towerFloorWalls(cx, cz, w, d, 0, fh, m.wall);
    // level 2 and level 3: same opening pattern, stacked
    towerFloorWalls(cx, cz, w, d, fh, fh, m.wall);
    towerFloorWalls(cx, cz, w, d, fh * 2, fh, m.wall);
    // floor slabs (also the ceiling of the level below)
    block(cx, fh - 0.3, cz, w + 0.6, 0.3, d + 0.6, m.slab);
    block(cx, fh * 2 - 0.3, cz, w + 0.6, 0.3, d + 0.6, m.slab);
    block(cx, fh * 3 - 0.3, cz, w + 1.0, 0.3, d + 1.0, m.slab);
    // trim band at each floor line for visual read, and a rooftop parapet
    for (const y of [fh, fh * 2]) block(cx, y - 0.08, cz, w + 0.7, 0.16, d + 0.7, m.trim, { solid: false });
    towerRoofParapet(cx, cz, w, d, fh * 3, 1.0, m.low);

    // exterior stairs: south (ground->L2), north (L2->L3), south again (L3->roof)
    towerFlight(cx, cz + d / 2 + steps * run, 'n', 0, steps, rise, run, stairW, m.stair);
    towerLanding(cx, cz + d / 2 + 0.9, fh, m.slab);
    towerFlight(cx, cz - d / 2 - steps * run, 's', fh, steps, rise, run, stairW, m.stair);
    towerLanding(cx, cz - d / 2 - 0.9, fh * 2, m.slab);
    towerFlight(cx, cz + d / 2 + steps * run, 'n', fh * 2, steps, rise, run, stairW, m.stair);
    towerLanding(cx, cz + d / 2 + 0.9, fh * 3, m.slab);

    // rooftop cover
    crateStack(cx - 5, cz + 1, 2, 1.5, fh * 3);
    crateStack(cx + 4, cz - 3, 2, 1.4, fh * 3);
    barrier(cx + 2, cz + 4, 3, true, fh * 3);

    // ground-floor interior cover (it's a big open room — give it some)
    crateStack(cx - 4, cz - 2, 2, 1.5);
    crateStack(cx + 5, cz + 2, 2, 1.4);
    barrier(cx - 2, cz + 5, 3, false);

    // a handful of single-storey buildings and cover around the yard
    const hm = { wall: m.wall, roof: m.slab };
    house(-34, -30, 11, 9, 3.2, 'e', hm);
    house(34, 28, 11, 9, 3.2, 'w', hm);
    house(-30, 30, 9, 8, 3.0, 'n', hm);
    house(30, -30, 9, 8, 3.0, 's', hm);

    container(-16, 14, 10, 2.6, 2.6, MAT.metalBlue, 0);
    container(16, -14, 10, 2.6, 2.6, MAT.metalRed, 0);
    container(0, -22, 2.6, 9, 2.6, MAT.metalGrey, 0);
    container(0, 22, 2.6, 9, 2.6, MAT.rust, 0);

    scatterProps([[-12, -4, 2, 1.5], [12, 4, 2, 1.5], [-18, -16, 3, 1.4], [18, 16, 3, 1.4],
      [-8, 20, 2, 1.5], [8, -20, 2, 1.5], [-40, 4, 2, 1.5], [40, -4, 2, 1.5]],
      (x, z, n, sz) => crateStack(x, z, n, sz));
    scatterProps([[-10, 10, 5, false], [10, -10, 5, false], [-14, -10, 5, true], [14, 10, 5, true],
      [0, 14, 6, false], [0, -14, 6, false]],
      (x, z, len, rot) => barrier(x, z, len, rot));

    // perimeter skyline silhouettes beyond the walls, for atmosphere
    const rnd = seededRand(4821);
    const sk = stdMat(0x1b1e24);
    for (let i = 0; i < 20; i++) {
      const a = rnd() * Math.PI * 2, r = 70 + rnd() * 60;
      const bw = 6 + rnd() * 12, bh2 = 10 + rnd() * 30, bd2 = 6 + rnd() * 12;
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh2, bd2), sk);
      b.position.set(Math.cos(a) * r, bh2 / 2, Math.sin(a) * r);
      worldGroup.add(b);
    }
  }
};

const MAP_ORDER = ['yard', 'outpost', 'harbor', 'tower'];
