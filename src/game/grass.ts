import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, rand, SETTINGS } from './core';
import type { Collider } from './world';

const GRASS_TEXTURE_PATHS = [
  '/models/SourceCode/assets/BinbunGrass/src/texture/basic/grass_basic_01.png',
  '/models/SourceCode/assets/BinbunGrass/src/texture/basic/grass_basic_02.png',
  '/models/SourceCode/assets/BinbunGrass/src/texture/basic/grass_basic_03.png',
  '/models/SourceCode/assets/BinbunGrass/src/texture/basic/grass_basic_04.png',
];

interface GrassExplosion {
  pos: THREE.Vector3;
  radius: number;
  progress: number;
  duration: number;
  active: boolean;
}

const MAX_EXPLOSIONS = 4;
const MAX_CHARACTERS = 24;

let grassMeshes: THREE.InstancedMesh[] = [];
let grassTextures: THREE.Texture[] = [];
let sharedGeometry: THREE.BufferGeometry | null = null;

const activeExplosions: GrassExplosion[] = Array.from({ length: MAX_EXPLOSIONS }, () => ({
  pos: new THREE.Vector3(-999, -999, -999),
  radius: 6.0,
  progress: -1,
  duration: 1.6,
  active: false,
}));

const charPositionsArray: THREE.Vector3[] = Array.from(
  { length: MAX_CHARACTERS },
  () => new THREE.Vector3(-999, -999, -999)
);

const explosionVec4Array: THREE.Vector4[] = Array.from(
  { length: MAX_EXPLOSIONS },
  () => new THREE.Vector4(-999, -999, -999, -1)
);

const explosionRadiusArray: number[] = new Array(MAX_EXPLOSIONS).fill(6.0);

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function createCrossedGrassGeometry(): THREE.BufferGeometry {
  const w = 0.78;
  const h = 0.85;

  const p1 = new THREE.PlaneGeometry(w, h);
  p1.translate(0, h * 0.5, 0);

  const p2 = p1.clone();
  p2.rotateY(Math.PI * 0.333);

  const p3 = p1.clone();
  p3.rotateY(Math.PI * 0.667);

  const merged = mergeGeometries([p1, p2, p3], false);
  p1.dispose();
  p2.dispose();
  p3.dispose();
  return merged;
}

function loadGrassTextures(): THREE.Texture[] {
  if (grassTextures.length > 0) return grassTextures;
  const loader = new THREE.TextureLoader();
  grassTextures = GRASS_TEXTURE_PATHS.map((path) => {
    const tex = loader.load(path);
    // Linear color space because BinbunGrass textures are grayscale alpha/shape masks
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  });
  return grassTextures;
}

function createGrassMaterial(alphaTexture: THREE.Texture, idx: number): THREE.MeshBasicMaterial {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    alphaMap: alphaTexture,
    alphaTest: 0.2,
    side: THREE.DoubleSide,
    fog: true,
  });

  mat.customProgramCacheKey = () => `binbun_interactive_grass_${idx}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    shader.uniforms.uCharPositions = { value: charPositionsArray };
    shader.uniforms.uExplosions = { value: explosionVec4Array };
    shader.uniforms.uExplosionRadius = { value: explosionRadiusArray };
    shader.uniforms.uToonStyle = { value: SETTINGS.toonStyle ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uTime;
uniform vec3 uCharPositions[${MAX_CHARACTERS}];
uniform vec4 uExplosions[${MAX_EXPLOSIONS}];
uniform float uExplosionRadius[${MAX_EXPLOSIONS}];
varying float vGrassHeight;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>

vec4 worldRoot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
float heightWeight = clamp(position.y / 0.85, 0.0, 1.0);
vGrassHeight = heightWeight;

// 1. Ambient natural wind sway
float windNoise = sin(uTime * 2.5 + worldRoot.x * 0.35 + worldRoot.z * 0.42);
float gustNoise = cos(uTime * 1.25 + worldRoot.x * 0.16 - worldRoot.z * 0.24);
float windSway = (windNoise * 0.09 + gustNoise * 0.05) * heightWeight * heightWeight;
transformed.x += windSway;
transformed.z += windSway * 0.72;

// 2. Character interaction (player + bots push and bend grass away)
for (int i = 0; i < ${MAX_CHARACTERS}; i++) {
  vec3 cp = uCharPositions[i];
  if (cp.y > -80.0) {
    vec2 diff = worldRoot.xz - cp.xz;
    float dist = length(diff);
    if (dist < 1.45 && dist > 0.005) {
      float pushForce = (1.0 - dist / 1.45) * heightWeight;
      vec2 dir = diff / dist;
      transformed.x += dir.x * pushForce * 0.78;
      transformed.z += dir.y * pushForce * 0.78;
      transformed.y -= pushForce * 0.32;
    }
  }
}

// 3. Explosion interaction (shockwave pulse flattens grass radially, then rebounds)
for (int j = 0; j < ${MAX_EXPLOSIONS}; j++) {
  vec4 expData = uExplosions[j];
  float rad = uExplosionRadius[j];
  if (expData.w >= 0.0 && expData.w <= 1.0) {
    vec2 expDiff = worldRoot.xz - expData.xz;
    float dist = length(expDiff);
    if (dist < rad && dist > 0.005) {
      float shockFront = rad * expData.w * 1.25;
      float waveDist = abs(dist - shockFront);
      float shockWave = exp(-waveDist * 1.05) * (1.0 - expData.w);
      float blastFlatten = (1.0 - dist / rad) * (1.0 - expData.w * 0.75);
      float totalBlast = (shockWave * 1.65 + blastFlatten * 1.15) * heightWeight;
      vec2 blastDir = expDiff / dist;
      transformed.x += blastDir.x * totalBlast * 1.3;
      transformed.z += blastDir.y * totalBlast * 1.3;
      transformed.y -= totalBlast * 0.52;
    }
  }
}`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uToonStyle;
varying float vGrassHeight;

vec3 grassToonHsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 grassToonRgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= mix(0.56, 1.14, vGrassHeight);`
      )
      .replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
if (uToonStyle > 0.5) {
  vec3 hsv = grassToonHsv(diffuseColor.rgb);
  hsv.y = min(1.0, hsv.y * 1.38 + 0.14);
  hsv.z = floor(hsv.z * 3.5 + 0.5) / 3.5 * 1.18;
  vec3 vivid = grassToonRgb(hsv);
  float edgeInk = smoothstep(0.20, 0.34, diffuseColor.a);
  diffuseColor.rgb = mix(vec3(0.05, 0.07, 0.05), vivid, edgeInk);
}`
      );

    (mat as unknown as { userData: { shader?: unknown } }).userData.shader = shader;
  };

  return mat;
}

function isInsideColliders(x: number, z: number, colliders: Collider[]): boolean {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.minY <= 0.6 && x >= c.minX - 0.55 && x <= c.maxX + 0.55 && z >= c.minZ - 0.55 && z <= c.maxZ + 0.55) {
      return true;
    }
  }
  return false;
}

function getMapGrassConfig(mapId: string): { palette: number[]; densityScale: number } {
  if (mapId === 'arctic' || mapId === 'frostpeak') {
    return {
      palette: [0x6e8c7f, 0x7d9e90, 0x5c7a6e, 0x8aa89c, 0x628073],
      densityScale: 0.45,
    };
  }
  if (mapId === 'outpost' || mapId === 'scorchbasin') {
    return {
      palette: [0x9e8c45, 0x8c7d3c, 0xb39d52, 0x7a7335, 0xa89248],
      densityScale: 0.72,
    };
  }
  if (mapId === 'ruins' || mapId === 'ironvalley') {
    return {
      palette: [0x4c9432, 0x3e7d26, 0x5ca33e, 0x45852b, 0x6ab349],
      densityScale: 1.15,
    };
  }
  // Urban / industrial arenas (yard, harbor, tower, killhouse, blacksite, metro)
  return {
    palette: [0x4d8236, 0x41702d, 0x5a9140, 0x487833, 0x639947],
    densityScale: 0.65,
  };
}

export function initGrass(
  scene: THREE.Scene,
  mapSize: number,
  colliders: Collider[],
  mapId = 'yard'
): void {
  disposeGrass();

  loadGrassTextures();
  if (!sharedGeometry) {
    sharedGeometry = createCrossedGrassGeometry();
  }

  const { palette, densityScale } = getMapGrassConfig(mapId);
  const totalTufts = clamp(Math.round(mapSize * 18 * densityScale), 700, 3400);
  const texturesCount = grassTextures.length;
  const tuftsPerMesh = Math.ceil(totalTufts / texturesCount);
  const half = mapSize * 0.46;

  for (let t = 0; t < texturesCount; t++) {
    const mat = createGrassMaterial(grassTextures[t], t);
    const mesh = new THREE.InstancedMesh(sharedGeometry, mat, tuftsPerMesh);
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;

    let validCount = 0;
    let attempts = 0;
    const maxAttempts = tuftsPerMesh * 5;

    while (validCount < tuftsPerMesh && attempts < maxAttempts) {
      attempts++;
      const gx = rand(-half, half);
      const gz = rand(-half, half);

      if (isInsideColliders(gx, gz, colliders)) continue;

      const scale = rand(0.78, 1.26);
      const rotY = rand(0, Math.PI * 2);

      _dummy.position.set(gx, 0.01, gz);
      _dummy.rotation.set(0, rotY, 0);
      _dummy.scale.set(scale, scale * rand(0.88, 1.16), scale);
      _dummy.updateMatrix();

      mesh.setMatrixAt(validCount, _dummy.matrix);

      const colorHex = palette[(validCount + t) % palette.length];
      _color.setHex(colorHex);
      mesh.setColorAt(validCount, _color);

      validCount++;
    }

    mesh.count = validCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();

    scene.add(mesh);
    grassMeshes.push(mesh);
  }
}

export function updateGrass(
  dt: number,
  time: number,
  playerPos: THREE.Vector3 | null,
  botPositions: THREE.Vector3[]
): void {
  if (grassMeshes.length === 0) return;

  // 1. Update character positions for grass bending
  let charIdx = 0;
  if (playerPos) {
    charPositionsArray[charIdx++].copy(playerPos);
  } else {
    charPositionsArray[charIdx++].set(-999, -999, -999);
  }

  for (let i = 0; i < botPositions.length && charIdx < MAX_CHARACTERS; i++) {
    charPositionsArray[charIdx++].copy(botPositions[i]);
  }
  while (charIdx < MAX_CHARACTERS) {
    charPositionsArray[charIdx++].set(-999, -999, -999);
  }

  // 2. Advance active explosion blast waves
  for (let j = 0; j < MAX_EXPLOSIONS; j++) {
    const exp = activeExplosions[j];
    if (exp.active) {
      exp.progress += dt / exp.duration;
      if (exp.progress >= 1.0) {
        exp.active = false;
        exp.progress = -1;
      }
      explosionVec4Array[j].set(exp.pos.x, exp.pos.y, exp.pos.z, exp.progress);
      explosionRadiusArray[j] = exp.radius;
    } else {
      explosionVec4Array[j].set(-999, -999, -999, -1);
    }
  }

  // 3. Push uniforms to all grass materials
  const toonVal = SETTINGS.toonStyle ? 1.0 : 0.0;
  for (let m = 0; m < grassMeshes.length; m++) {
    const shader = (grassMeshes[m].material as unknown as { userData?: { shader?: { uniforms?: Record<string, { value: unknown }> } } }).userData?.shader;
    if (shader && shader.uniforms) {
      if (shader.uniforms.uTime) shader.uniforms.uTime.value = time;
      if (shader.uniforms.uToonStyle) shader.uniforms.uToonStyle.value = toonVal;
    }
  }
}

export function triggerGrassExplosion(pos: THREE.Vector3, radius: number): void {
  let slot = activeExplosions.find((e) => !e.active);
  if (!slot) {
    let maxP = -1;
    slot = activeExplosions[0];
    for (let i = 0; i < activeExplosions.length; i++) {
      if (activeExplosions[i].progress > maxP) {
        maxP = activeExplosions[i].progress;
        slot = activeExplosions[i];
      }
    }
  }

  slot.pos.copy(pos);
  slot.radius = Math.max(radius * 1.4, 4.8);
  slot.progress = 0.0;
  slot.duration = 1.85;
  slot.active = true;
}

export function updateGrassToonStyle(toon: boolean): void {
  const v = toon ? 1.0 : 0.0;
  for (let m = 0; m < grassMeshes.length; m++) {
    const shader = (grassMeshes[m].material as unknown as { userData?: { shader?: { uniforms?: Record<string, { value: unknown }> } } }).userData?.shader;
    if (shader?.uniforms?.uToonStyle) {
      shader.uniforms.uToonStyle.value = v;
    }
  }
}

export function isGrassActive(): boolean {
  return grassMeshes.length > 0;
}

export function disposeGrass(): void {
  for (let i = 0; i < grassMeshes.length; i++) {
    const mesh = grassMeshes[i];
    if (mesh.parent) mesh.parent.remove(mesh);
    if (mesh.material instanceof THREE.Material) mesh.material.dispose();
  }
  grassMeshes = [];
}
