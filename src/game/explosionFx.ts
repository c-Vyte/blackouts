import * as THREE from 'three';
import { rand, SETTINGS } from './core';
import { triggerGrassExplosion } from './grass';

interface EmberParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  ttl: number;
  active: boolean;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  baseScale: number;
  life: number;
  ttl: number;
  active: boolean;
}

interface ExplosionInstance {
  pos: THREE.Vector3;
  radius: number;
  life: number;
  ttl: number;
  active: boolean;

  // Visual actors
  fireballMesh: THREE.Mesh;
  fireballMat: THREE.MeshBasicMaterial;

  ringMesh: THREE.Mesh;
  ringMat: THREE.MeshBasicMaterial;

  scorchMesh: THREE.Mesh;
  scorchMat: THREE.MeshBasicMaterial;

  light: THREE.PointLight;

  smokePuffs: SmokePuff[];
  embers: EmberParticle[];
  emberPoints: THREE.Points;
  emberGeo: THREE.BufferGeometry;
  emberMat: THREE.PointsMaterial;
}

const POOL_SIZE = 8;
const SMOKE_PER_BOOM = 8;
const EMBERS_PER_BOOM = 18;

let fxGroup: THREE.Group | null = null;
let boomPool: ExplosionInstance[] = [];
let nextPoolIdx = 0;

function createFireballGeometry(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1.0, 16, 12);
}

function createRingGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(0.12, 1.0, 36);
  g.rotateX(-Math.PI * 0.5);
  return g;
}

function createScorchGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1.0, 24);
  g.rotateX(-Math.PI * 0.5);
  return g;
}

function createPuffGeometry(): THREE.BufferGeometry {
  return new THREE.SphereGeometry(1.0, 10, 8);
}

export function initExplosionFX(scene: THREE.Scene): void {
  disposeExplosionFX();

  fxGroup = new THREE.Group();
  fxGroup.name = 'BinbunExplosionFX';
  scene.add(fxGroup);

  const fireballGeo = createFireballGeometry();
  const ringGeo = createRingGeometry();
  const scorchGeo = createScorchGeometry();
  const puffGeo = createPuffGeometry();

  boomPool = [];

  for (let i = 0; i < POOL_SIZE; i++) {
    // 1. Core Fireball
    const fireballMat = new THREE.MeshBasicMaterial({
      color: 0xfff0bb,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const fireballMesh = new THREE.Mesh(fireballGeo, fireballMat);
    fireballMesh.visible = false;
    fxGroup.add(fireballMesh);

    // 2. Shockwave Ground Ring
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffaa22,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.visible = false;
    fxGroup.add(ringMesh);

    // 3. Scorch Ground Decal
    const scorchMat = new THREE.MeshBasicMaterial({
      color: 0x14161a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const scorchMesh = new THREE.Mesh(scorchGeo, scorchMat);
    scorchMesh.visible = false;
    fxGroup.add(scorchMesh);

    // 4. Dynamic Point Light Flash
    const light = new THREE.PointLight(0xff8822, 0, 18, 1.8);
    light.visible = false;
    fxGroup.add(light);

    // 5. Smoke Puff Cluster
    const smokePuffs: SmokePuff[] = [];
    for (let s = 0; s < SMOKE_PER_BOOM; s++) {
      const pMat = new THREE.MeshBasicMaterial({
        color: 0x24262b,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const pMesh = new THREE.Mesh(puffGeo, pMat);
      pMesh.visible = false;
      fxGroup.add(pMesh);
      smokePuffs.push({
        mesh: pMesh,
        vel: new THREE.Vector3(),
        baseScale: 1.0,
        life: 0,
        ttl: 1.0,
        active: false,
      });
    }

    // 6. Flying Embers Particles
    const emberPositions = new Float32Array(EMBERS_PER_BOOM * 3);
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
    const emberMat = new THREE.PointsMaterial({
      color: 0xffbb33,
      size: 0.18,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const emberPoints = new THREE.Points(emberGeo, emberMat);
    emberPoints.visible = false;
    emberPoints.frustumCulled = false;
    fxGroup.add(emberPoints);

    const embers: EmberParticle[] = [];
    for (let e = 0; e < EMBERS_PER_BOOM; e++) {
      embers.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        ttl: 0.8,
        active: false,
      });
    }

    boomPool.push({
      pos: new THREE.Vector3(),
      radius: 6.0,
      life: 0,
      ttl: 6.0, // Scorch stays up to 6s
      active: false,
      fireballMesh,
      fireballMat,
      ringMesh,
      ringMat,
      scorchMesh,
      scorchMat,
      light,
      smokePuffs,
      embers,
      emberPoints,
      emberGeo,
      emberMat,
    });
  }
}

export function spawnExplosionFX(pos: THREE.Vector3, radius: number): void {
  if (boomPool.length === 0) return;

  const inst = boomPool[nextPoolIdx++ % boomPool.length];
  inst.pos.copy(pos);
  inst.radius = radius;
  inst.life = 0;
  inst.ttl = 5.5;
  inst.active = true;

  // 1. Fireball
  inst.fireballMesh.position.copy(pos);
  inst.fireballMesh.scale.setScalar(radius * 0.18);
  inst.fireballMat.color.setHex(SETTINGS.toonStyle ? 0xffea33 : 0xfffae0);
  inst.fireballMat.opacity = 1.0;
  inst.fireballMesh.visible = true;

  // 2. Shockwave Ring on Ground
  inst.ringMesh.position.set(pos.x, 0.04, pos.z);
  inst.ringMesh.scale.setScalar(radius * 0.2);
  inst.ringMat.opacity = 0.95;
  inst.ringMesh.visible = true;

  // 3. Scorch Decal on Ground
  inst.scorchMesh.position.set(pos.x, 0.02, pos.z);
  inst.scorchMesh.scale.setScalar(radius * 0.65);
  inst.scorchMat.opacity = 0.85;
  inst.scorchMesh.visible = true;

  // 4. Dynamic Light Burst
  inst.light.position.set(pos.x, pos.y + 0.8, pos.z);
  inst.light.intensity = 14;
  inst.light.distance = radius * 3.2;
  inst.light.visible = true;

  // 5. Billowy Smoke Puffs
  for (let s = 0; s < inst.smokePuffs.length; s++) {
    const puff = inst.smokePuffs[s];
    const angle = (s / inst.smokePuffs.length) * Math.PI * 2 + rand(-0.3, 0.3);
    const dist = rand(0.2, radius * 0.4);
    puff.mesh.position.set(
      pos.x + Math.cos(angle) * dist,
      pos.y + rand(0.1, 0.6),
      pos.z + Math.sin(angle) * dist
    );
    puff.vel.set(
      Math.cos(angle) * rand(1.8, 4.2),
      rand(2.2, 5.0),
      Math.sin(angle) * rand(1.8, 4.2)
    );
    puff.baseScale = rand(0.65, 1.25) * (radius * 0.32);
    puff.mesh.scale.setScalar(puff.baseScale * 0.3);
    const pMat = puff.mesh.material as THREE.MeshBasicMaterial;
    pMat.color.setHex(Math.random() > 0.4 ? 0x26282e : 0x482a1c); // charcoal with fiery dust
    pMat.opacity = 0.88;
    puff.life = 0;
    puff.ttl = rand(1.2, 2.1);
    puff.active = true;
    puff.mesh.visible = true;
  }

  // 6. Flying Embers Particles
  const posAttr = inst.emberGeo.attributes.position as THREE.BufferAttribute;
  for (let e = 0; e < inst.embers.length; e++) {
    const emb = inst.embers[e];
    emb.pos.copy(pos);
    const theta = rand(0, Math.PI * 2);
    const phi = rand(0.2, Math.PI * 0.45);
    const speed = rand(7.0, 18.0) * (radius / 6.0);
    emb.vel.set(
      Math.cos(theta) * Math.sin(phi) * speed,
      Math.cos(phi) * speed + 2.5,
      Math.sin(theta) * Math.sin(phi) * speed
    );
    emb.life = 0;
    emb.ttl = rand(0.6, 1.4);
    emb.active = true;

    posAttr.setXYZ(e, emb.pos.x, emb.pos.y, emb.pos.z);
  }
  posAttr.needsUpdate = true;
  inst.emberMat.opacity = 1.0;
  inst.emberPoints.visible = true;

  // 7. Trigger Interactive Grass Bending Shockwave!
  triggerGrassExplosion(pos, radius);
}

export function updateExplosionFX(dt: number): void {
  for (let i = 0; i < boomPool.length; i++) {
    const inst = boomPool[i];
    if (!inst.active) continue;

    inst.life += dt;

    // 1. Core Fireball Expansion & Dispersal
    if (inst.fireballMesh.visible) {
      if (inst.life < 0.16) {
        // Fast blast expansion
        const k = inst.life / 0.16;
        const scale = THREE.MathUtils.lerp(inst.radius * 0.18, inst.radius * 0.88, k);
        inst.fireballMesh.scale.setScalar(scale);
        inst.fireballMat.opacity = 1.0;
        inst.fireballMat.color.setHex(SETTINGS.toonStyle ? 0xffbb22 : 0xff7711);
      } else if (inst.life < 0.42) {
        // Dissipate into dark flames
        const k = (inst.life - 0.16) / 0.26;
        const scale = inst.radius * (0.88 + k * 0.3);
        inst.fireballMesh.scale.setScalar(scale);
        inst.fireballMat.opacity = 1.0 - k;
        inst.fireballMat.color.setHex(0x381608);
      } else {
        inst.fireballMesh.visible = false;
      }
    }

    // 2. Shockwave Ring Expansion
    if (inst.ringMesh.visible) {
      if (inst.life < 0.35) {
        const k = inst.life / 0.35;
        const scale = THREE.MathUtils.lerp(inst.radius * 0.2, inst.radius * 1.55, k);
        inst.ringMesh.scale.setScalar(scale);
        inst.ringMat.opacity = (1.0 - k) * 0.95;
      } else {
        inst.ringMesh.visible = false;
      }
    }

    // 3. Dynamic Light Burst Decay
    if (inst.light.visible) {
      if (inst.life < 0.28) {
        const k = 1.0 - inst.life / 0.28;
        inst.light.intensity = 14 * k * k;
      } else {
        inst.light.visible = false;
      }
    }

    // 4. Scorch Mark Slow Fade
    if (inst.scorchMesh.visible) {
      if (inst.life > 3.0) {
        const k = 1.0 - (inst.life - 3.0) / 2.5;
        inst.scorchMat.opacity = Math.max(0, k * 0.85);
        if (inst.scorchMat.opacity <= 0.01) {
          inst.scorchMesh.visible = false;
        }
      }
    }

    // 5. Billowy Smoke Clumps Movement & Fade
    let anySmokeAlive = false;
    for (let s = 0; s < inst.smokePuffs.length; s++) {
      const puff = inst.smokePuffs[s];
      if (!puff.active) continue;
      puff.life += dt;
      if (puff.life >= puff.ttl) {
        puff.active = false;
        puff.mesh.visible = false;
      } else {
        anySmokeAlive = true;
        const progress = puff.life / puff.ttl;
        puff.vel.x *= Math.max(0, 1 - dt * 2.2);
        puff.vel.z *= Math.max(0, 1 - dt * 2.2);
        puff.vel.y += dt * 0.8; // subtle upward buoyancy
        puff.mesh.position.addScaledVector(puff.vel, dt);

        const currentScale = puff.baseScale * (0.4 + progress * 1.6);
        puff.mesh.scale.setScalar(currentScale);

        const pMat = puff.mesh.material as THREE.MeshBasicMaterial;
        pMat.opacity = Math.max(0, (1.0 - progress) * 0.75);
      }
    }

    // 6. Flying Embers
    let anyEmbersAlive = false;
    const posAttr = inst.emberGeo.attributes.position as THREE.BufferAttribute;
    for (let e = 0; e < inst.embers.length; e++) {
      const emb = inst.embers[e];
      if (!emb.active) continue;
      emb.life += dt;
      if (emb.life >= emb.ttl) {
        emb.active = false;
        posAttr.setXYZ(e, -999, -999, -999);
      } else {
        anyEmbersAlive = true;
        emb.vel.y -= 18.0 * dt; // Gravity
        emb.pos.addScaledVector(emb.vel, dt);
        if (emb.pos.y < 0.05) {
          emb.pos.y = 0.05;
          emb.vel.y = -emb.vel.y * 0.35; // Ground bounce
          emb.vel.x *= 0.6;
          emb.vel.z *= 0.6;
        }
        posAttr.setXYZ(e, emb.pos.x, emb.pos.y, emb.pos.z);
      }
    }
    if (anyEmbersAlive) {
      posAttr.needsUpdate = true;
      inst.emberMat.opacity = Math.max(0, 1.0 - inst.life / 1.2);
    } else {
      inst.emberPoints.visible = false;
    }

    // Check complete expiration
    if (inst.life >= inst.ttl && !anySmokeAlive && !anyEmbersAlive) {
      inst.active = false;
      inst.fireballMesh.visible = false;
      inst.ringMesh.visible = false;
      inst.scorchMesh.visible = false;
      inst.light.visible = false;
    }
  }
}

export function isExplosionFxActive(): boolean {
  return boomPool.some((b) => b.active);
}

export function clearExplosionFX(): void {
  for (let i = 0; i < boomPool.length; i++) {
    const inst = boomPool[i];
    inst.active = false;
    inst.fireballMesh.visible = false;
    inst.ringMesh.visible = false;
    inst.scorchMesh.visible = false;
    inst.light.visible = false;
    inst.emberPoints.visible = false;
    for (let s = 0; s < inst.smokePuffs.length; s++) {
      inst.smokePuffs[s].active = false;
      inst.smokePuffs[s].mesh.visible = false;
    }
    for (let e = 0; e < inst.embers.length; e++) {
      inst.embers[e].active = false;
    }
  }
}

export function disposeExplosionFX(): void {
  if (fxGroup && fxGroup.parent) {
    fxGroup.parent.remove(fxGroup);
  }
  boomPool = [];
  fxGroup = null;
}
