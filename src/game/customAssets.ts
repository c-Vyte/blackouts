import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Audio2, clamp, lerp, makeShadedBox } from './core';
import { G } from './state';
import { FX } from './weapons';
import { WORLD_SIZE } from './world';

const AXE_GLB_URL = '/models/axe_stylized_psxps1.glb';
const AIR_VEHICLE_GLB_URL = '/models/air_vehicles_rigged.glb';

const sharedLoader = new GLTFLoader();

let axeTemplateMesh: THREE.Mesh | null = null;
let axeLoadPromise: Promise<THREE.Mesh | null> | null = null;

let airVehicleTemplate: THREE.Group | null = null;
let airVehicleLoadPromise: Promise<THREE.Group | null> | null = null;

let maxAniso = 4;

export function setCustomAssetsAnisotropy(aniso: number): void {
  maxAniso = Math.max(1, aniso || 4);
}

function configureLoadedPbrMesh(mesh: THREE.Mesh, envIntensity: number): void {
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  for (let i = 0; i < mats.length; i++) {
    const m = mats[i] as THREE.MeshStandardMaterial | undefined;
    if (!m) continue;
    if (m.map) {
      m.map.colorSpace = THREE.SRGBColorSpace;
      m.map.anisotropy = maxAniso;
      m.map.needsUpdate = true;
    }
    if ('envMapIntensity' in m) {
      m.envMapIntensity = envIntensity;
    }
    m.needsUpdate = true;
  }
}

export function isAxeAssetReady(): boolean {
  return axeTemplateMesh !== null;
}

export function isAirVehicleReady(): boolean {
  return airVehicleTemplate !== null;
}

export function preloadCustomAssets(): Promise<void> {
  if (!axeLoadPromise) {
    axeLoadPromise = new Promise((resolve) => {
      sharedLoader.load(
        AXE_GLB_URL,
        (gltf) => {
          let found: THREE.Mesh | null = null;
          gltf.scene.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (!found && m.isMesh) {
              found = m;
            }
          });
          if (found) {
            configureLoadedPbrMesh(found, 1.35);
            axeTemplateMesh = found;
          }
          resolve(axeTemplateMesh);
        },
        undefined,
        () => {
          axeLoadPromise = null;
          resolve(null);
        }
      );
    });
  }

  if (!airVehicleLoadPromise) {
    airVehicleLoadPromise = new Promise((resolve) => {
      sharedLoader.load(
        AIR_VEHICLE_GLB_URL,
        (gltf) => {
          const root = gltf.scene;
          root.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              configureLoadedPbrMesh(m, 1.4);
            }
          });
          airVehicleTemplate = root;
          resolve(airVehicleTemplate);
        },
        undefined,
        () => {
          airVehicleLoadPromise = null;
          resolve(null);
        }
      );
    });
  }

  return Promise.all([axeLoadPromise, airVehicleLoadPromise]).then(() => undefined);
}

/* ------------------------------------------------------------
   STYLIZED AXE VIEWMODEL & 3RD-PERSON PROP
   ------------------------------------------------------------ */
let fallbackAxeMat: THREE.MeshBasicMaterial | null = null;
let axeSleeveMat: THREE.MeshBasicMaterial | null = null;

function getFallbackAxeMat(): THREE.MeshBasicMaterial {
  if (!fallbackAxeMat) {
    fallbackAxeMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  return fallbackAxeMat;
}

function getAxeArmMat(): THREE.MeshBasicMaterial {
  if (!axeSleeveMat) {
    axeSleeveMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  }
  return axeSleeveMat;
}

function createAxeArmMesh(): THREE.Group {
  const armGroup = new THREE.Group();
  const mat = getAxeArmMat();

  // Tactical cobalt-steel forearm & dark glove gripping the handle at origin (0, 0, 0)
  const sleeve = new THREE.Mesh(makeShadedBox(0.085, -0.14, 0.21, 0.088, 0.082, 0.34, 0x2e7fe0), mat);
  sleeve.rotation.set(-0.46, -0.32, 0);

  const cuff = new THREE.Mesh(makeShadedBox(0.032, -0.048, 0.095, 0.092, 0.084, 0.055, 0x1b2027), mat);
  cuff.rotation.set(-0.34, -0.22, 0);

  const palm = new THREE.Mesh(makeShadedBox(0.008, 0.035, 0.014, 0.068, 0.082, 0.078, 0x252b34), mat);
  const thumb = new THREE.Mesh(makeShadedBox(-0.026, 0.068, -0.01, 0.03, 0.038, 0.056, 0x2c333d), mat);

  armGroup.add(sleeve, cuff, palm, thumb);
  return armGroup;
}

export function createAxeViewModel(includeArm: boolean): THREE.Group {
  const root = new THREE.Group();
  const bladePivot = new THREE.Group();

  if (axeTemplateMesh) {
    const clonedMesh = axeTemplateMesh.clone();
    // Raw mesh has handle along +Z (0..0.511) and blade edge along -Y.
    // Rotation (-PI/2, 0, PI) places grip at (0,0,0), shaft upright (+Y), blade forward (-Z).
    clonedMesh.position.set(0, 0, 0);
    clonedMesh.rotation.set(-Math.PI / 2, 0, Math.PI);
    clonedMesh.scale.setScalar(1.08);
    bladePivot.add(clonedMesh);
    root.userData.isRealAxe = true;
  } else {
    const mat = getFallbackAxeMat();
    const shaft = new THREE.Mesh(makeShadedBox(0, 0.24, 0, 0.04, 0.52, 0.045, 0x5c3e26), mat);
    const head = new THREE.Mesh(makeShadedBox(0, 0.44, -0.06, 0.032, 0.14, 0.16, 0x8f9aa6), mat);
    bladePivot.add(shaft, head);
    root.userData.isRealAxe = false;
  }

  root.add(bladePivot);

  if (includeArm) {
    root.add(createAxeArmMesh());
  }

  return root;
}

export function disposeAxeViewModel(group: THREE.Group | null): void {
  if (!group) return;
  if (group.parent) group.parent.remove(group);
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry !== axeTemplateMesh?.geometry) {
      m.geometry.dispose();
    }
  });
}

/* ------------------------------------------------------------
   RIGGED AIR VEHICLE GUNSHIP (HL2 Hunter Chopper)
   ------------------------------------------------------------ */
type GunshipPhase = 'idle' | 'insert' | 'patrol' | 'strike';

interface GunshipState {
  scene: THREE.Scene | null;
  root: THREE.Group | null;
  rotorNode: THREE.Object3D | null;
  chinNode: THREE.Object3D | null;
  strobeL: THREE.Mesh | null;
  strobeR: THREE.Mesh | null;
  visualAttached: boolean;
  phase: GunshipPhase;
  phaseTimer: number;
  orbitAngle: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  roll: number;
  scale: number;
  insertDir: THREE.Vector3;
  strikeTarget: THREE.Vector3;
  strikeShotsLeft: number;
  strikeBurstCd: number;
}

const GS_FWD = new THREE.Vector3();
const GS_TO = new THREE.Vector3();
const GS_CHIN_POS = new THREE.Vector3();
const GS_IMPACT = new THREE.Vector3();

let strobeGeo: THREE.SphereGeometry | null = null;
let strobeMatBlue: THREE.MeshBasicMaterial | null = null;
let strobeMatRed: THREE.MeshBasicMaterial | null = null;

const gunship: GunshipState = {
  scene: null,
  root: null,
  rotorNode: null,
  chinNode: null,
  strobeL: null,
  strobeR: null,
  visualAttached: false,
  phase: 'idle',
  phaseTimer: 0,
  orbitAngle: 0,
  pos: new THREE.Vector3(0, 30, 0),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  roll: 0,
  scale: 1.25,
  insertDir: new THREE.Vector3(0, 0, -1),
  strikeTarget: new THREE.Vector3(),
  strikeShotsLeft: 0,
  strikeBurstCd: 0,
};

function attachGunshipVisuals(): void {
  if (!gunship.root || gunship.visualAttached || !airVehicleTemplate) return;

  const clone = airVehicleTemplate.clone(true);
  clone.scale.setScalar(gunship.scale);
  gunship.root.add(clone);

  gunship.rotorNode = clone.getObjectByName('Object_30_30') ?? clone.getObjectByName('Object_42') ?? null;
  gunship.chinNode = clone.getObjectByName('Object_14') ?? null;

  if (!strobeGeo) strobeGeo = new THREE.SphereGeometry(0.22, 6, 5);
  if (!strobeMatBlue) strobeMatBlue = new THREE.MeshBasicMaterial({ color: 0x38b4ff });
  if (!strobeMatRed) strobeMatRed = new THREE.MeshBasicMaterial({ color: 0xff4b3e });

  const sL = new THREE.Mesh(strobeGeo, strobeMatBlue);
  sL.position.set(2.08 * gunship.scale, 1.35 * gunship.scale, 0.35 * gunship.scale);
  const sR = new THREE.Mesh(strobeGeo, strobeMatRed);
  sR.position.set(-2.08 * gunship.scale, 1.35 * gunship.scale, 0.35 * gunship.scale);

  gunship.root.add(sL, sR);
  gunship.strobeL = sL;
  gunship.strobeR = sR;
  gunship.visualAttached = true;
}

export function initAirVehicle(scene: THREE.Scene): void {
  disposeAirVehicle();
  gunship.scene = scene;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  gunship.root = root;
  gunship.scale = WORLD_SIZE > 200 ? 1.85 : 1.25;
  scene.add(root);

  if (airVehicleTemplate) {
    attachGunshipVisuals();
  }
}

export function resetAirVehicleForMatch(insertPos: THREE.Vector3, insertYaw: number): void {
  if (!gunship.root) return;
  gunship.scale = WORLD_SIZE > 200 ? 1.85 : 1.25;

  const fwdX = -Math.sin(insertYaw);
  const fwdZ = -Math.cos(insertYaw);
  gunship.insertDir.set(fwdX, 0, fwdZ).normalize();

  const flyHeight = G.mode.br ? Math.max(insertPos.y + 18, 92) : Math.max(insertPos.y + 14, 24);
  gunship.pos.set(
    insertPos.x - fwdX * 28,
    flyHeight,
    insertPos.z - fwdZ * 28
  );
  gunship.vel.set(fwdX * 22, 0, fwdZ * 22);
  gunship.yaw = Math.atan2(fwdX, fwdZ);
  gunship.pitch = 0.14;
  gunship.roll = 0;

  gunship.phase = 'insert';
  gunship.phaseTimer = 6.2;
  gunship.orbitAngle = Math.atan2(gunship.pos.z, gunship.pos.x);
  gunship.strikeShotsLeft = 0;
  gunship.strikeBurstCd = 0;

  gunship.root.position.copy(gunship.pos);
  gunship.root.rotation.set(gunship.pitch, gunship.yaw, gunship.roll, 'YXZ');
  gunship.root.visible = true;
}

export function triggerGunshipStrike(targetPos: THREE.Vector3): void {
  if (!gunship.root) return;
  gunship.strikeTarget.copy(targetPos);
  gunship.phase = 'strike';
  gunship.phaseTimer = 3.2;
  gunship.strikeShotsLeft = 7;
  gunship.strikeBurstCd = 0.04;
}

function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function updateAirVehicle(dt: number): void {
  if (!gunship.root) return;
  if (!gunship.visualAttached && airVehicleTemplate) {
    attachGunshipVisuals();
  }

  // Spin main rotor blades around mast axis (local Z on Object_30_30)
  if (gunship.rotorNode) {
    gunship.rotorNode.rotation.z += dt * 24;
  }

  // Pulse wingtip navigation strobes
  const uavActive = G.uavUntil > G.time;
  if (gunship.strobeL && gunship.strobeR) {
    const strobeFreq = uavActive || gunship.phase === 'strike' ? 14 : 4.2;
    const blink = Math.sin(G.time * strobeFreq) > 0.25;
    gunship.strobeL.visible = blink;
    gunship.strobeR.visible = !blink;
  }

  const patrolRadius = clamp(WORLD_SIZE * 0.44, 28, 170);
  const patrolAlt = (G.mode.br ? 68 : 26) - (uavActive ? 4 : 0);

  let desiredYaw = gunship.yaw;
  let desiredPitch = 0.08;
  let desiredRoll = 0;

  if (gunship.phase === 'insert') {
    gunship.phaseTimer -= dt;
    const cruiseSpd = G.mode.br ? 44 : 21;
    gunship.vel.x = lerp(gunship.vel.x, gunship.insertDir.x * cruiseSpd, clamp(dt * 3, 0, 1));
    gunship.vel.z = lerp(gunship.vel.z, gunship.insertDir.z * cruiseSpd, clamp(dt * 3, 0, 1));
    gunship.vel.y = lerp(gunship.vel.y, (patrolAlt - gunship.pos.y) * 0.45, clamp(dt * 2, 0, 1));
    gunship.pos.addScaledVector(gunship.vel, dt);

    desiredYaw = Math.atan2(gunship.vel.x, gunship.vel.z);
    desiredPitch = 0.16;
    desiredRoll = 0.12;

    if (gunship.phaseTimer <= 0) {
      gunship.phase = 'patrol';
      gunship.orbitAngle = Math.atan2(gunship.pos.z, gunship.pos.x);
    }
  } else if (gunship.phase === 'strike') {
    gunship.phaseTimer -= dt;
    GS_TO.set(
      gunship.strikeTarget.x - gunship.pos.x,
      0,
      gunship.strikeTarget.z - gunship.pos.z
    );
    const distXZ = Math.max(0.01, GS_TO.length());
    GS_TO.multiplyScalar(1 / distXZ);

    const strikeSpd = G.mode.br ? 48 : 26;
    gunship.vel.x = lerp(gunship.vel.x, GS_TO.x * strikeSpd, clamp(dt * 3.4, 0, 1));
    gunship.vel.z = lerp(gunship.vel.z, GS_TO.z * strikeSpd, clamp(dt * 3.4, 0, 1));
    const targetAlt = patrolAlt - 4;
    gunship.vel.y = lerp(gunship.vel.y, (targetAlt - gunship.pos.y) * 2.2, clamp(dt * 3, 0, 1));
    gunship.pos.addScaledVector(gunship.vel, dt);

    desiredYaw = Math.atan2(GS_TO.x, GS_TO.z);
    const turnErr = angleDelta(gunship.yaw, desiredYaw);
    desiredPitch = 0.22;
    desiredRoll = clamp(-turnErr * 0.85, -0.45, 0.45);

    if (gunship.strikeShotsLeft > 0) {
      gunship.strikeBurstCd -= dt;
      if (gunship.strikeBurstCd <= 0) {
        gunship.strikeBurstCd = 0.11;
        gunship.strikeShotsLeft--;

        gunship.root.updateMatrixWorld(true);
        GS_CHIN_POS.set(
          0.15 * gunship.scale,
          -0.85 * gunship.scale,
          4.75 * gunship.scale
        ).applyMatrix4(gunship.root.matrixWorld);

        GS_IMPACT.set(
          gunship.strikeTarget.x + (Math.random() - 0.5) * 4.5,
          gunship.strikeTarget.y + 0.4,
          gunship.strikeTarget.z + (Math.random() - 0.5) * 4.5
        );
        GS_FWD.subVectors(GS_IMPACT, GS_CHIN_POS).normalize();
        FX.muzzleBurst(GS_CHIN_POS, GS_FWD, 1.5);
        FX.tracer(GS_CHIN_POS, GS_IMPACT, 0xffb84d);
        Audio2.shoot('lmg');
      }
    }

    if (gunship.phaseTimer <= 0) {
      gunship.phase = 'patrol';
      gunship.orbitAngle = Math.atan2(gunship.pos.z, gunship.pos.x);
    }
  } else {
    // Smooth banked circular patrol above arena
    const angularSpeed = uavActive ? 0.34 : 0.22;
    gunship.orbitAngle += dt * angularSpeed;
    const tx = Math.cos(gunship.orbitAngle) * patrolRadius;
    const tz = Math.sin(gunship.orbitAngle) * patrolRadius;
    const ty = patrolAlt + Math.sin(G.time * 0.9) * 1.4;

    GS_TO.set(tx - gunship.pos.x, ty - gunship.pos.y, tz - gunship.pos.z);
    const moveSpd = clamp(GS_TO.length() * 1.4, 8, G.mode.br ? 42 : 20);
    if (GS_TO.lengthSq() > 0.01) {
      GS_TO.normalize();
      gunship.vel.x = lerp(gunship.vel.x, GS_TO.x * moveSpd, clamp(dt * 2.5, 0, 1));
      gunship.vel.y = lerp(gunship.vel.y, GS_TO.y * moveSpd, clamp(dt * 2.5, 0, 1));
      gunship.vel.z = lerp(gunship.vel.z, GS_TO.z * moveSpd, clamp(dt * 2.5, 0, 1));
    }
    gunship.pos.addScaledVector(gunship.vel, dt);

    desiredYaw = Math.atan2(gunship.vel.x, gunship.vel.z);
    desiredPitch = 0.1;
    desiredRoll = uavActive ? 0.28 : 0.2;
  }

  const yawDiff = angleDelta(gunship.yaw, desiredYaw);
  gunship.yaw += yawDiff * clamp(dt * 2.6, 0, 1);
  gunship.pitch = lerp(gunship.pitch, desiredPitch, clamp(dt * 3.5, 0, 1));
  gunship.roll = lerp(gunship.roll, desiredRoll, clamp(dt * 3.5, 0, 1));

  gunship.root.position.copy(gunship.pos);
  gunship.root.rotation.set(gunship.pitch, gunship.yaw, gunship.roll, 'YXZ');
}

export function disposeAirVehicle(): void {
  if (gunship.root) {
    if (gunship.root.parent) {
      gunship.root.parent.remove(gunship.root);
    }
    gunship.root = null;
  }
  gunship.rotorNode = null;
  gunship.chinNode = null;
  gunship.strobeL = null;
  gunship.strobeR = null;
  gunship.visualAttached = false;
  gunship.scene = null;
  gunship.phase = 'idle';
}
