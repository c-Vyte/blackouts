
/* ------------------------------------------------------------
   PROCEDURAL TEXTURES
   ------------------------------------------------------------ */
function canvasTex(w, h, draw, repeatX, repeatY) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX || 1, repeatY || 1);
  t.anisotropy = 4;
  return t;
}

function noiseFill(g, w, h, amt, base) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * amt;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n, 0, 255);
  }
  g.putImageData(img, 0, 0);
}

const TEX = {};

function buildTextures() {
  TEX.asphalt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3b3d42'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 34);
    g.strokeStyle = 'rgba(20,20,24,.55)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 4); g.lineTo(w, 4); g.moveTo(4, 0); g.lineTo(4, h); g.stroke();
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(255,255,255,${rand(0.01, 0.05)})`;
      g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(1, 4), 0, 7); g.fill();
    }
  }, 18, 18);

  TEX.concrete = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d7f83'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 26);
    g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 2;
    for (let y = 0; y < h; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let i = 0; i < 12; i++) {
      g.fillStyle = 'rgba(30,30,30,.12)';
      g.beginPath(); g.arc(rand(0, w), rand(0, h), rand(6, 22), 0, 7); g.fill();
    }
  }, 2, 1);

  TEX.metal = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#8f9aa6'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 20);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 4;
    for (let x = 8; x < w; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(120,70,30,.28)';
      g.fillRect(rand(0, w), rand(0, h), rand(4, 18), rand(3, 12));
    }
  }, 3, 1);

  TEX.rust = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#9c5a35'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 38);
    g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 3;
    for (let x = 0; x < w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  }, 2, 1);

  TEX.crate = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#b08a52'; g.fillRect(0, 0, w, h);
    noiseFill(g, w, h, 26);
    g.strokeStyle = 'rgba(60,36,10,.6)'; g.lineWidth = 8;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
  }, 2, 2);

  TEX.grate = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#4c5158'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#767d86'; g.lineWidth = 5;
    for (let i = 0; i < w; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); }
  }, 6, 6);
}

/* ------------------------------------------------------------
   WORLD
   ------------------------------------------------------------ */
const COLLIDERS = [];       // {min:V3, max:V3}
const decorGroup = { g: null };
let WORLD_SIZE = 76;

const MAT = {};

function buildMaterials() {
  MAT.asphalt = new THREE.MeshStandardMaterial({ map: TEX.asphalt, roughness: 0.95, metalness: 0.03, color: 0xbfc2c8 });
  MAT.concrete = new THREE.MeshStandardMaterial({ map: TEX.concrete, roughness: 0.9, metalness: 0.02, color: 0xc9ccd0 });
  MAT.concreteDark = new THREE.MeshStandardMaterial({ map: TEX.concrete, roughness: 0.92, color: 0x8c9096 });
  MAT.metalBlue = new THREE.MeshStandardMaterial({ map: TEX.metal, roughness: 0.62, metalness: 0.45, color: 0x4f7fa8 });
  MAT.metalRed = new THREE.MeshStandardMaterial({ map: TEX.metal, roughness: 0.62, metalness: 0.45, color: 0xa8564c });
  MAT.metalGrey = new THREE.MeshStandardMaterial({ map: TEX.metal, roughness: 0.6, metalness: 0.5, color: 0x9aa2ab });
  MAT.rust = new THREE.MeshStandardMaterial({ map: TEX.rust, roughness: 0.85, metalness: 0.2, color: 0xb87333 });
  MAT.crate = new THREE.MeshStandardMaterial({ map: TEX.crate, roughness: 0.85 });
  MAT.grate = new THREE.MeshStandardMaterial({ map: TEX.grate, roughness: 0.7, metalness: 0.4, color: 0x8b929b });
  MAT.sand = new THREE.MeshStandardMaterial({ color: 0xa89573, roughness: 1 });
  MAT.foliage = new THREE.MeshStandardMaterial({ color: 0x37502f, roughness: 1 });
  MAT.glass = new THREE.MeshStandardMaterial({ color: 0x9fd7e8, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.45 });
}

let worldGroup = null;

function addBox(cx, cy, cz, w, h, d, mat, opts) {
  opts = opts || {};
  const geo = new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx, cy, cz);
  m.castShadow = visible => visible;
  m.castShadow = opts.shadow !== false;
  m.receiveShadow = true;
  worldGroup.add(m);
  if (opts.solid !== false) {
    COLLIDERS.push({
      min: new V3(cx - w / 2, cy - h / 2, cz - d / 2),
      max: new V3(cx + w / 2, cy + h / 2, cz + d / 2)
    });
  }
  return m;
}

// y is BASE of box
function block(cx, baseY, cz, w, h, d, mat, opts) {
  return addBox(cx, baseY + h / 2, cz, w, h, d, mat, opts);
}

function container(cx, cz, w, d, h, mat, baseY) {
  baseY = baseY || 0;
  block(cx, baseY, cz, w, h, d, mat || MAT.metalBlue);
  // ribs
  const ribs = Math.max(2, Math.floor(w / 1.6));
  for (let i = 0; i < ribs; i++) {
    const x = cx - w / 2 + (i + 0.5) * (w / ribs);
    block(x, baseY, cz + d / 2 + 0.03, 0.16, h, 0.06, MAT.metalGrey, { solid: false, shadow: false });
  }
}

function crateStack(cx, cz, n, size, baseY) {
  baseY = baseY || 0;
  let y = baseY;
  for (let i = 0; i < n; i++) {
    const s = size * (1 - i * 0.06);
    const off = (i % 2 ? 0.12 : -0.1);
    block(cx + off, y, cz + off * 0.6, s, s, s, MAT.crate);
    y += s;
  }
  return y;
}

function barrier(cx, cz, len, rot, baseY) {
  const w = rot ? 0.5 : len, d = rot ? len : 0.5;
  baseY = baseY || 0;
  block(cx, baseY, cz, w, 1.1, d, MAT.concreteDark);
  block(cx, baseY + 1.1, cz, w * 0.8, 0.12, d * 0.8, MAT.concrete, { solid: false });
}

function clearWorld(scene) {
  if (worldGroup) {
    scene.remove(worldGroup);
    worldGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    worldGroup = null;
  }
  COLLIDERS.length = 0;
}

function buildWorld(scene, mapId) {
  const map = MAPS[mapId] || MAPS.yard;
  clearWorld(scene);
  WORLD_SIZE = map.size;
  G.map = map;
  worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const S = WORLD_SIZE;
  const half = S / 2;
  const looks = map.materials();

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), looks.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  worldGroup.add(ground);

  // distant ground / skirt
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: map.skirt, roughness: 1 }));
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.y = -0.06;
  worldGroup.add(skirt);

  // perimeter walls
  const wh = map.wallH || 9;
  block(0, 0, -half, S, wh, 2, looks.wall);
  block(0, 0, half, S, wh, 2, looks.wall);
  block(-half, 0, 0, 2, wh, S, looks.wall);
  block(half, 0, 0, 2, wh, S, looks.wall);

  map.build(half, looks);
  applyMapLook(map);
  return ground;
}

function buildYard(half) {
  // ---- central structure (two-story blockhouse) ----
  const bx = 0, bz = 0;
  const bw = 16, bd = 12, bh = 3.2;
  // walls with doorway gaps (south + north)
  block(bx - bw / 2 + 2.5, 0, bz - bd / 2, 5, bh, 0.6, MAT.concrete);      // north wall part
  block(bx + bw / 2 - 2.5, 0, bz - bd / 2, 5, bh, 0.6, MAT.concrete);
  block(bx - bw / 2 + 2.5, 0, bz + bd / 2, 5, bh, 0.6, MAT.concrete);      // south wall part
  block(bx + bw / 2 - 2.5, 0, bz + bd / 2, 5, bh, 0.6, MAT.concrete);
  block(bx - bw / 2, 0, bz, 0.6, bh, bd - 1.2, MAT.concrete);              // west wall
  block(bx + bw / 2, 0, bz, 0.6, bh, bd - 1.2, MAT.concrete);              // east wall
  // roof slab
  block(bx, bh, bz, bw + 1.2, 0.5, bd + 1.2, MAT.concreteDark);
  // rooftop cover
  barrier(bx - 4, bz - 3.6, 5, false, bh + 0.5);
  barrier(bx + 4.6, bz + 3.4, 4.4, true, bh + 0.5);
  // interior pillars
  block(bx - 4, 0, bz, 0.7, bh, 0.7, MAT.concreteDark);
  block(bx + 4, 0, bz, 0.7, bh, 0.7, MAT.concreteDark);
  // stairs up to roof (west side)
  for (let i = 0; i < 7; i++) {
    block(bx - bw / 2 - 1.4, i * 0.46, bz + 3 - i * 1.1, 2.4, 0.46, 1.15, MAT.concreteDark);
  }

  // ---- corner buildings ----
  function shanty(cx, cz, w, d, h, door) {
    block(cx, 0, cz - d / 2, w, h, 0.55, MAT.concreteDark);
    block(cx, 0, cz + d / 2, w, h, 0.55, MAT.concreteDark);
    if (door === 'w') {
      block(cx - w / 2, 0, cz, 0.55, h, d, MAT.concreteDark);
      block(cx + w / 2 - 1.2, 0, cz - d / 2 + 1.4, 0.55, h, 2.8, MAT.concreteDark);
      block(cx + w / 2 - 1.2, 0, cz + d / 2 - 1.4, 0.55, h, 2.8, MAT.concreteDark);
    } else {
      block(cx + w / 2, 0, cz, 0.55, h, d, MAT.concreteDark);
      block(cx - w / 2 + 1.2, 0, cz - d / 2 + 1.4, 0.55, h, 2.8, MAT.concreteDark);
      block(cx - w / 2 + 1.2, 0, cz + d / 2 - 1.4, 0.55, h, 2.8, MAT.concreteDark);
    }
    block(cx, h, cz, w + 0.8, 0.4, d + 0.8, MAT.concreteDark);
  }
  shanty(-26, -24, 12, 10, 3.4, 'e');
  shanty(26, 24, 12, 10, 3.4, 'w');
  shanty(-26, 24, 10, 9, 3.0, 'e');
  shanty(26, -24, 10, 9, 3.0, 'w');

  // ---- shipping containers (cover lanes) ----
  container(-12, -10, 12, 2.6, 2.6, MAT.metalBlue, 0);
  container(12, 10, 12, 2.6, 2.6, MAT.metalRed, 0);
  container(-14, 12, 2.6, 10, 2.6, MAT.metalGrey, 0);
  container(14, -12, 2.6, 10, 2.6, MAT.metalBlue, 0);
  container(-12, -10, 12, 2.6, 2.6, MAT.rust, 2.6); // stacked
  container(12, 10, 12, 2.6, 2.6, MAT.rust, 2.6);
  // rotated long container along mid
  container(0, -20, 14, 2.6, 2.6, MAT.metalRed, 0);
  container(0, 20, 14, 2.6, 2.6, MAT.metalBlue, 0);

  // ---- crates & cover ----
  crateStack(-6, 14, 3, 1.5);
  crateStack(7, -16, 2, 1.5);
  crateStack(-20, 0, 2, 1.6);
  crateStack(21, 2, 3, 1.4);
  crateStack(-3, -16, 2, 1.4);
  crateStack(4, 17, 2, 1.4);
  crateStack(-32, -8, 2, 1.5);
  crateStack(32, 9, 2, 1.5);

  barrier(-8, -6, 6, false);
  barrier(8, 6, 6, false);
  barrier(-6, 8, 5, true);
  barrier(6, -8, 5, true);
  barrier(-18, 16, 7, false);
  barrier(18, -16, 7, false);
  barrier(-18, -18, 7, true);
  barrier(18, 18, 7, true);
  barrier(-30, 12, 6, false);
  barrier(30, -12, 6, false);

  // sandbag emplacements near center corners
  for (const [sx, sz] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) {
    block(sx, 0, sz, 3, 0.8, 0.9, MAT.sand);
    block(sx, 0, sz + 1, 2.2, 1.5, 0.9, MAT.sand);
  }

  // ---- decorative barrels ----
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x2f6b4f, roughness: 0.7, metalness: 0.3 });
  for (let i = 0; i < 26; i++) {
    const x = rand(-half + 5, half - 5), z = rand(-half + 5, half - 5);
    let bad = false;
    for (const c of COLLIDERS) {
      if (x > c.min.x - 1 && x < c.max.x + 1 && z > c.min.z - 1 && z < c.max.z + 1) { bad = true; break; }
    }
    if (bad) continue;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 10), barrelMat);
    b.position.set(x, 0.55, z);
    b.castShadow = true; b.receiveShadow = true;
    worldGroup.add(b);
    COLLIDERS.push({ min: new V3(x - 0.42, 0, z - 0.42), max: new V3(x + 0.42, 1.1, z + 0.42) });
  }

  // ---- distant skyline (non-solid, outside walls) ----
  const skyMat = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 1 });
  for (let i = 0; i < 40; i++) {
    const a = rand(0, Math.PI * 2), r = rand(58, 120);
    const w = rand(8, 20), h = rand(10, 44), d = rand(8, 20);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skyMat);
    m.position.set(Math.cos(a) * r, h / 2, Math.sin(a) * r);
    m.rotation.y = rand(0, 3);
    worldGroup.add(m);
  }

}

/* ------------------------------------------------------------
   COLLISION QUERIES
   ------------------------------------------------------------ */
function boxesOverlapXZ(c, x, z, r) {
  return (x + r > c.min.x && x - r < c.max.x && z + r > c.min.z && z - r < c.max.z);
}

function groundHeightAt(x, z, feetY, radius) {
  let g = 0;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    if (!boxesOverlapXZ(c, x, z, radius * 0.92)) continue;
    if (c.max.y <= feetY + CFG.stepHeight + 0.02 && c.max.y > g) g = c.max.y;
  }
  return g;
}

// closest hit of ray against world AABBs
function traceWorld(origin, dir, maxDist) {
  let best = maxDist, bestN = null, hit = false;
  for (let i = 0; i < COLLIDERS.length; i++) {
    const c = COLLIDERS[i];
    let tmin = 0, tmax = best, nM = null;
    for (let a = 0; a < 3; a++) {
      const o = a === 0 ? origin.x : a === 1 ? origin.y : origin.z;
      const d = a === 0 ? dir.x : a === 1 ? dir.y : dir.z;
      const mn = a === 0 ? c.min.x : a === 1 ? c.min.y : c.min.z;
      const mx = a === 0 ? c.max.x : a === 1 ? c.max.y : c.max.z;
      if (Math.abs(d) < 1e-8) {
        if (o < mn || o > mx) { tmin = Infinity; break; }
      } else {
        let t1 = (mn - o) / d, t2 = (mx - o) / d;
        let sign = -1;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sign = 1; }
        if (t1 > tmin) { tmin = t1; nM = sign; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) { tmin = Infinity; break; }
      }
    }
    if (tmin < best && tmin >= 0 && nM !== null) { best = tmin; hit = true; bestN = nM; }
  }
  return { hit, dist: best, normal: bestN || 0 };
}

// ray vs vertical capsule (axis aligned segment) -> t or Infinity
function rayCapsule(ox, oy, oz, dx, dy, dz, ax, ay0, az, ay1, radius) {
  // approximate: sample-based closest approach along the ray
  // use analytic ray vs. infinite cylinder + caps (vertical cylinder)
  const px = ox - ax, pz = oz - az;
  const a = dx * dx + dz * dz;
  const b = 2 * (px * dx + pz * dz);
  const c = px * px + pz * pz - radius * radius;
  let bestT = Infinity;
  if (a > 1e-8) {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t < 0.05 || t > 400) continue;
        const y = oy + dy * t;
        if (y >= ay0 - radius && y <= ay1 + radius) { bestT = Math.min(bestT, t); }
      }
    }
  }
  // caps (spheres)
  for (const cy of [ay0, ay1]) {
    const ex = ox - ax, ey = oy - cy, ez = oz - az;
    const bb = 2 * (ex * dx + ey * dy + ez * dz);
    const cc = ex * ex + ey * ey + ez * ez - radius * radius;
    const dd = dx * dx + dy * dy + dz * dz;
    const disc = bb * bb - 4 * dd * cc;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-bb - sq) / (2 * dd), (-bb + sq) / (2 * dd)]) {
        if (t > 0.05 && t < 400) bestT = Math.min(bestT, t);
      }
    }
  }
  return bestT;
}

function hasLOS(from, to) {
  const dir = new V3().subVectors(to, from);
  const dist = dir.length();
  if (dist < 0.01) return true;
  dir.normalize();
  const r = traceWorld(from, dir, dist - 0.2);
  return !r.hit;
}
