import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { clamp, makeShadedBox, makeShadedCylinder, SETTINGS } from './core';
import type { BotCharacterAnimState, BotEntity } from './state';

const CHARACTER_GLB_URL = encodeURI(
  '/models/Universal Animation Library 2[Standard]/Female Mannequin/Unreal-Godot/Mannequin_F.glb'
);

const UAL1_GLB_URL = encodeURI(
  '/models/Universal Animation Library[Standard]/Unreal-Godot/UAL1_Standard.glb'
);

const UAL2_GLB_URL = encodeURI(
  '/models/Universal Animation Library 2[Standard]/Unreal-Godot/UAL2_Standard.glb'
);

const CHAR_SCALE = 0.96; // 1.829m * 0.96 ≈ 1.756m (matches 1.75m hitbox height)

const UPPER_BONES = new Set([
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'index_01_l',
  'index_02_l',
  'index_03_l',
  'index_04_leaf_l',
  'middle_01_l',
  'middle_02_l',
  'middle_03_l',
  'middle_04_leaf_l',
  'ring_01_l',
  'ring_02_l',
  'ring_03_l',
  'ring_04_leaf_l',
  'pinky_01_l',
  'pinky_02_l',
  'pinky_03_l',
  'pinky_04_leaf_l',
  'thumb_01_l',
  'thumb_02_l',
  'thumb_03_l',
  'thumb_04_leaf_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'index_01_r',
  'index_02_r',
  'index_03_r',
  'index_04_leaf_r',
  'middle_01_r',
  'middle_02_r',
  'middle_03_r',
  'middle_04_leaf_r',
  'ring_01_r',
  'ring_02_r',
  'ring_03_r',
  'ring_04_leaf_r',
  'pinky_01_r',
  'pinky_02_r',
  'pinky_03_r',
  'pinky_04_leaf_r',
  'thumb_01_r',
  'thumb_02_r',
  'thumb_03_r',
  'thumb_04_leaf_r',
]);

// Aligns rifle (+Z barrel, +Y top rail) with hand_r (+Y extended fingers, +Z palm-up, -X right)
const RIFLE_HAND_QUAT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 1, 0)
  )
);

interface CharacterLibraryAssets {
  template: THREE.Group;
  clips: Record<string, THREE.AnimationClip>;
}

let cachedAssets: CharacterLibraryAssets | null = null;
let loadPromise: Promise<CharacterLibraryAssets | null> | null = null;

interface TeamMaterialPair {
  main: THREE.MeshStandardMaterial;
  joints: THREE.MeshStandardMaterial;
}

let enemyMats: TeamMaterialPair | null = null;
let allyMats: TeamMaterialPair | null = null;

const worldWeaponGeoCache: Record<string, THREE.BufferGeometry> = {};

export function getWorldWeaponGeo(weaponId: string): THREE.BufferGeometry {
  if (worldWeaponGeoCache[weaponId]) return worldWeaponGeoCache[weaponId];
  const gear = 0x2d333d;
  const accent = 0x56606e;
  const wood = 0x6f4a2b;
  const supp = 0x1a1d22;

  const parts: THREE.BufferGeometry[] = [];
  if (weaponId === 'pistol' || weaponId === 'tacpistol' || weaponId === 'revolver') {
    parts.push(
      makeShadedBox(0, 0.01, 0.08, 0.055, 0.075, 0.28, gear),
      makeShadedBox(0, -0.07, -0.02, 0.042, 0.12, 0.065, accent),
      makeShadedCylinder(0, 0.02, 0.23, 0.015, 0.015, 0.1, 6, weaponId === 'tacpistol' ? supp : accent, Math.PI / 2)
    );
  } else if (weaponId === 'sniper' || weaponId === 'vks' || weaponId === 'dmr' || weaponId === 'tabuk' || weaponId === 'sks') {
    const bodyCol = weaponId === 'tabuk' || weaponId === 'sks' ? wood : gear;
    parts.push(
      makeShadedBox(0, 0, 0.08, 0.075, 0.1, 0.88, bodyCol),
      makeShadedBox(0, -0.1, -0.02, 0.048, 0.14, 0.09, accent),
      makeShadedCylinder(0, 0.08, 0.05, 0.026, 0.026, 0.28, 6, supp, Math.PI / 2),
      makeShadedCylinder(0, 0.015, 0.62, 0.022, 0.022, 0.3, 6, weaponId === 'vks' ? supp : gear, Math.PI / 2)
    );
  } else if (weaponId === 'smg' || weaponId === 'pp2000' || weaponId === 'honeybadger') {
    parts.push(
      makeShadedBox(0, 0, 0.06, 0.072, 0.095, 0.48, weaponId === 'honeybadger' ? 0x998e75 : gear),
      makeShadedBox(0, -0.11, 0.08, 0.042, 0.16, 0.065, accent),
      makeShadedCylinder(0, 0.01, 0.36, 0.024, 0.024, 0.18, 6, weaponId === 'honeybadger' ? supp : accent, Math.PI / 2)
    );
  } else if (weaponId === 'lmg') {
    parts.push(
      makeShadedBox(0, 0, 0.08, 0.095, 0.12, 0.84, gear),
      makeShadedBox(0, -0.11, 0.08, 0.13, 0.14, 0.14, 0x3b4938),
      makeShadedCylinder(0, 0.015, 0.54, 0.026, 0.026, 0.24, 6, accent, Math.PI / 2)
    );
  } else if (weaponId === 'shotgun') {
    parts.push(
      makeShadedBox(0, 0, 0.08, 0.08, 0.1, 0.74, gear),
      makeShadedBox(0, -0.03, 0.34, 0.065, 0.065, 0.22, accent),
      makeShadedCylinder(0, 0.025, 0.52, 0.022, 0.022, 0.22, 6, accent, Math.PI / 2)
    );
  } else {
    const bodyCol = weaponId === 'zastava' ? wood : weaponId === 'aug' ? 0x4b5042 : gear;
    parts.push(
      makeShadedBox(0, 0, 0.06, 0.08, 0.1, 0.72, bodyCol),
      makeShadedBox(0, -0.1, -0.02, 0.05, 0.14, 0.09, accent),
      makeShadedCylinder(0, 0.01, 0.42, 0.024, 0.024, 0.16, 6, gear, Math.PI / 2)
    );
  }

  const nonIndexed = parts.map((g) => {
    if (g.index) {
      const n = g.toNonIndexed();
      g.dispose();
      return n;
    }
    return g;
  });
  const merged = mergeGeometries(nonIndexed, false);
  for (const g of nonIndexed) g.dispose();
  worldWeaponGeoCache[weaponId] = merged;
  return merged;
}

function createTacticalMaterial(
  baseColor: number,
  emissiveColor: number,
  emissiveIntensity: number,
  rimColor: number,
  rimStrength: number,
  roughness: number,
  metalness: number,
  cacheKey: string
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness,
    metalness,
    emissive: emissiveColor,
    emissiveIntensity,
  });

  if (rimStrength > 0) {
    const rimVec = new THREE.Color(rimColor);
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCharRimColor = { value: rimVec };
      shader.uniforms.uCharRimStrength = { value: rimStrength };
      shader.uniforms.uToonStyle = { value: SETTINGS.toonStyle ? 1.0 : 0.0 };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <emissivemap_pars_fragment>',
          `#include <emissivemap_pars_fragment>
uniform vec3 uCharRimColor;
uniform float uCharRimStrength;
uniform float uToonStyle;`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
float charRimNdotV = max( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0 );
if (uToonStyle > 0.5) {
  float inkEdge = smoothstep(0.24, 0.44, charRimNdotV);
  gl_FragColor.rgb = mix(vec3(0.04, 0.04, 0.06), gl_FragColor.rgb * 1.35, inkEdge);
} else {
  totalEmissiveRadiance += uCharRimColor * ( pow( 1.0 - charRimNdotV, 2.2 ) * uCharRimStrength );
}`
        );
      (mat as any).userData.shader = shader;
    };
  }
  return mat;
}

export function updateCharacterMaterialsToon(toon: boolean): void {
  const v = toon ? 1.0 : 0.0;
  if (enemyMats) {
    const sm = (enemyMats.main as any).userData?.shader;
    if (sm?.uniforms?.uToonStyle) sm.uniforms.uToonStyle.value = v;
    const sj = (enemyMats.joints as any).userData?.shader;
    if (sj?.uniforms?.uToonStyle) sj.uniforms.uToonStyle.value = v;
  }
  if (allyMats) {
    const sm = (allyMats.main as any).userData?.shader;
    if (sm?.uniforms?.uToonStyle) sm.uniforms.uToonStyle.value = v;
    const sj = (allyMats.joints as any).userData?.shader;
    if (sj?.uniforms?.uToonStyle) sj.uniforms.uToonStyle.value = v;
  }
}

function getTeamMaterials(isHostile: boolean): TeamMaterialPair {
  if (isHostile) {
    if (!enemyMats) {
      enemyMats = {
        main: createTacticalMaterial(0xc83c30, 0x380b07, 0.34, 0xff463a, 0.42, 0.48, 0.24, 'ual_enemy_main'),
        joints: createTacticalMaterial(0x282d36, 0x160605, 0.18, 0xff463a, 0.16, 0.72, 0.16, 'ual_enemy_joints'),
      };
    }
    return enemyMats;
  }
  if (!allyMats) {
    allyMats = {
      main: createTacticalMaterial(0x2e7fe0, 0x092140, 0.34, 0x38b4ff, 0.36, 0.48, 0.24, 'ual_ally_main'),
      joints: createTacticalMaterial(0x252b34, 0x071222, 0.18, 0x38b4ff, 0.14, 0.72, 0.16, 'ual_ally_joints'),
    };
  }
  return allyMats;
}

function filterClipTracks(
  source: THREE.AnimationClip,
  newName: string,
  keepUpper: boolean
): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (let i = 0; i < source.tracks.length; i++) {
    const t = source.tracks[i];
    const dotIdx = t.name.indexOf('.');
    const boneName = dotIdx >= 0 ? t.name.slice(0, dotIdx) : t.name;
    const isUpper = UPPER_BONES.has(boneName);
    if (keepUpper === isUpper) {
      tracks.push(t);
    }
  }
  const clip = new THREE.AnimationClip(newName, source.duration, tracks);
  clip.optimize();
  return clip;
}

function buildClipLibrary(animations: THREE.AnimationClip[]): Record<string, THREE.AnimationClip> {
  const find = (name: string): THREE.AnimationClip | null =>
    THREE.AnimationClip.findByName(animations, name);

  const clips: Record<string, THREE.AnimationClip> = {};

  // Primary locomotive clips from UAL1
  const idle = find('Idle_Loop');
  const walk = find('Walk_Loop');
  const jog = find('Jog_Fwd_Loop');
  const crouchIdle = find('Crouch_Idle_Loop');
  const crouchFwd = find('Crouch_Fwd_Loop');
  const sprint = find('Sprint_Loop');
  const jumpStart = find('Jump_Start') || find('NinjaJump_Start');
  const jumpLoop = find('Jump_Loop') || find('NinjaJump_Idle_Loop');
  const jumpLand = find('Jump_Land') || find('NinjaJump_Land');
  const death = find('Death01');
  const roll = find('Roll');

  // Specialized tactical actions from UAL2
  const slideLoop = find('Slide_Loop');
  const slideStart = find('Slide_Start');
  const climb = find('ClimbUp_1m');
  const melee = find('Melee_Hook');
  const throwNade = find('OverhandThrow');
  const knockback = find('Hit_Knockback');

  // Tactical upper body firearm clips from UAL1
  const pistolReady = find('Pistol_Idle_Loop');
  const pistolAim = find('Pistol_Aim_Neutral');
  const pistolAimUp = find('Pistol_Aim_Up');
  const pistolAimDown = find('Pistol_Aim_Down');
  const pistolReload = find('Pistol_Reload');
  const pistolShoot = find('Pistol_Shoot');
  const hitChest = find('Hit_Chest');
  const hitHead = find('Hit_Head');

  // Filtered lower body tracks
  if (idle) clips.lower_idle = filterClipTracks(idle, 'lower_idle', false);
  if (walk) clips.lower_walk = filterClipTracks(walk, 'lower_walk', false);
  if (jog) clips.lower_jog = filterClipTracks(jog, 'lower_jog', false);
  if (crouchIdle) clips.lower_crouch_idle = filterClipTracks(crouchIdle, 'lower_crouch_idle', false);
  if (crouchFwd) clips.lower_crouch_fwd = filterClipTracks(crouchFwd, 'lower_crouch_fwd', false);

  // Filtered upper body tracks
  if (pistolReady) clips.upper_ready = filterClipTracks(pistolReady, 'upper_ready', true);
  if (pistolAim) clips.upper_aim = filterClipTracks(pistolAim, 'upper_aim', true);
  if (pistolAimUp) clips.upper_aim_up = filterClipTracks(pistolAimUp, 'upper_aim_up', true);
  if (pistolAimDown) clips.upper_aim_down = filterClipTracks(pistolAimDown, 'upper_aim_down', true);
  if (pistolReload) clips.upper_reload = filterClipTracks(pistolReload, 'upper_reload', true);
  if (pistolShoot) clips.upper_shoot = filterClipTracks(pistolShoot, 'upper_shoot', true);
  if (hitChest) clips.upper_hit_chest = filterClipTracks(hitChest, 'upper_hit_chest', true);
  if (hitHead) clips.upper_hit_head = filterClipTracks(hitHead, 'upper_hit_head', true);

  if (melee) clips.upper_melee = filterClipTracks(melee, 'upper_melee', true);
  if (throwNade) clips.upper_throw = filterClipTracks(throwNade, 'upper_throw', true);

  // Full-body animations
  if (sprint) {
    const c = sprint.clone();
    c.name = 'full_sprint';
    c.optimize();
    clips.full_sprint = c;
    clips.lower_sprint = filterClipTracks(sprint, 'lower_sprint', false);
  }
  if (jumpStart) {
    const c = jumpStart.clone();
    c.name = 'full_jump_start';
    c.optimize();
    clips.full_jump_start = c;
  }
  if (jumpLoop) {
    const c = jumpLoop.clone();
    c.name = 'full_jump_loop';
    c.optimize();
    clips.full_jump_loop = c;
  }
  if (jumpLand) {
    const c = jumpLand.clone();
    c.name = 'full_jump_land';
    c.optimize();
    clips.full_jump_land = c;
  }
  if (death) {
    const c = death.clone();
    c.name = 'full_death';
    c.optimize();
    clips.full_death = c;
  }
  if (climb) {
    const c = climb.clone();
    c.name = 'full_climb';
    c.optimize();
    clips.full_climb = c;
  }
  if (slideLoop) {
    const c = slideLoop.clone();
    c.name = 'full_slide';
    c.optimize();
    clips.full_slide = c;
  }
  if (slideStart) {
    const c = slideStart.clone();
    c.name = 'full_slide_start';
    c.optimize();
    clips.full_slide_start = c;
  }
  if (roll) {
    const c = roll.clone();
    c.name = 'full_roll';
    c.optimize();
    clips.full_roll = c;
  }
  if (knockback) {
    const c = knockback.clone();
    c.name = 'full_knockback';
    c.optimize();
    clips.full_knockback = c;
  }

  return clips;
}

export function isCharacterLibraryReady(): boolean {
  return cachedAssets !== null;
}

export function preloadCharacterLibrary(): Promise<CharacterLibraryAssets | null> {
  if (cachedAssets) return Promise.resolve(cachedAssets);
  if (loadPromise) return loadPromise;

  const loader = new GLTFLoader();

  const loadGltf = (url: string) =>
    new Promise<{ scene?: THREE.Group; animations?: THREE.AnimationClip[] } | null>((resolve) => {
      loader.load(
        url,
        (gltf) => resolve(gltf),
        undefined,
        (err) => {
          console.warn('Failed loading GLTF:', url, err);
          resolve(null);
        }
      );
    });

  loadPromise = (async () => {
    try {
      const [charGltf, ual1Gltf, ual2Gltf] = await Promise.all([
        loadGltf(CHARACTER_GLB_URL),
        loadGltf(UAL1_GLB_URL),
        loadGltf(UAL2_GLB_URL),
      ]);

      if (!charGltf || !charGltf.scene) {
        console.error('Failed to load character model template:', CHARACTER_GLB_URL);
        return null;
      }

      const template = charGltf.scene;
      template.traverse((obj: THREE.Object3D) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.geometry) {
          if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
          if (mesh.geometry.boundingSphere) {
            mesh.geometry.boundingSphere.radius = Math.max(mesh.geometry.boundingSphere.radius, 2.5);
          }
        }
      });

      const allAnimations: THREE.AnimationClip[] = [
        ...(charGltf.animations || []),
        ...(ual1Gltf?.animations || []),
        ...(ual2Gltf?.animations || []),
      ];

      const clips = buildClipLibrary(allAnimations);
      cachedAssets = { template, clips };
      return cachedAssets;
    } catch (err) {
      console.error('Character library preload error:', err);
      return null;
    }
  })();

  return loadPromise;
}

function applyTeamMaterials(root: THREE.Object3D, isHostile: boolean): void {
  const pair = getTeamMaterials(isHostile);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map((m) =>
        m.name.toLowerCase().includes('joint') ? pair.joints : pair.main
      );
    } else if (mesh.material) {
      mesh.material = mesh.material.name.toLowerCase().includes('joint') ? pair.joints : pair.main;
    } else {
      mesh.material = pair.main;
    }
  });
}

export function createCharacterVisual(
  isHostile: boolean,
  rifle: THREE.Group,
  hideUpperForFirstPerson = false
): BotCharacterAnimState | null {
  if (!cachedAssets) return null;

  const clone = SkeletonUtils.clone(cachedAssets.template) as THREE.Group;
  applyTeamMaterials(clone, isHostile);

  const modelRoot = new THREE.Group();
  modelRoot.scale.setScalar(CHAR_SCALE);
  modelRoot.add(clone);

  const handBone = clone.getObjectByName('hand_r') ?? null;
  let rifleSocket: THREE.Group | null = null;
  if (handBone) {
    rifleSocket = new THREE.Group();
    rifleSocket.position.set(0, 0.085, 0.05);
    rifleSocket.quaternion.copy(RIFLE_HAND_QUAT);
    rifle.position.set(0, 0, 0);
    rifle.rotation.set(0, 0, 0);
    rifleSocket.add(rifle);
    handBone.add(rifleSocket);
  }

  const headBone = clone.getObjectByName('Head') ?? null;
  const neckBone = clone.getObjectByName('neck_01') ?? null;
  const clavL = clone.getObjectByName('clavicle_l') ?? null;
  const clavR = clone.getObjectByName('clavicle_r') ?? null;

  const mixer = new THREE.AnimationMixer(clone);
  const actions: Record<string, THREE.AnimationAction> = {};
  const clipKeys = Object.keys(cachedAssets.clips);
  for (let i = 0; i < clipKeys.length; i++) {
    const key = clipKeys[i];
    const action = mixer.clipAction(cachedAssets.clips[key]);
    if (key === 'full_death' || key === 'full_climb') {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else if (
      key === 'upper_shoot' ||
      key === 'upper_hit_chest' ||
      key === 'upper_hit_head' ||
      key === 'upper_melee' ||
      key === 'upper_throw' ||
      key === 'full_jump_land' ||
      key === 'full_roll' ||
      key === 'full_knockback'
    ) {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;
    }
    actions[key] = action;
  }

  const baseKey = actions.lower_idle ? 'lower_idle' : clipKeys[0] || '';
  const upperKey = actions.upper_ready ? 'upper_ready' : '';
  if (baseKey && actions[baseKey]) {
    const a = actions[baseKey];
    a.enabled = true;
    a.setEffectiveWeight(1);
    a.time = Math.random() * a.getClip().duration;
    a.play();
  }
  if (upperKey && actions[upperKey]) {
    const u = actions[upperKey];
    u.enabled = true;
    u.setEffectiveWeight(1);
    u.time = Math.random() * u.getClip().duration;
    u.play();
  }
  mixer.update(0);

  const state: BotCharacterAnimState = {
    modelRoot,
    mixer,
    actions,
    baseKey,
    upperKey,
    upperActive: Boolean(upperKey),
    shotFlashUntil: -99,
    hitFlashUntil: -99,
    hitHead: false,
    headBone,
    neckBone,
    clavL,
    clavR,
    rifleSocket,
    firstPersonMasked: false,
  };
  applyFirstPersonMask(state, hideUpperForFirstPerson);
  return state;
}

export function createBotCharacterVisual(
  isHostile: boolean,
  rifle: THREE.Group
): BotCharacterAnimState | null {
  return createCharacterVisual(isHostile, rifle, false);
}

function applyFirstPersonMask(ca: BotCharacterAnimState, hideUpper: boolean): void {
  if (hideUpper) {
    if (ca.headBone) ca.headBone.scale.setScalar(0.0001);
    if (ca.neckBone) ca.neckBone.scale.setScalar(0.0001);
    if (ca.clavL) ca.clavL.scale.setScalar(0.0001);
    if (ca.clavR) ca.clavR.scale.setScalar(0.0001);
    if (ca.rifleSocket) ca.rifleSocket.visible = false;
    ca.firstPersonMasked = true;
  } else if (ca.firstPersonMasked) {
    if (ca.headBone) ca.headBone.scale.setScalar(1);
    if (ca.neckBone) ca.neckBone.scale.setScalar(1);
    if (ca.clavL) ca.clavL.scale.setScalar(1);
    if (ca.clavR) ca.clavR.scale.setScalar(1);
    if (ca.rifleSocket) ca.rifleSocket.visible = true;
    ca.firstPersonMasked = false;
  } else if (ca.rifleSocket && !ca.rifleSocket.visible) {
    ca.rifleSocket.visible = true;
  }
}

function transitionAction(
  actions: Record<string, THREE.AnimationAction>,
  fromKey: string,
  toKey: string,
  fadeDur: number,
  timeScale: number,
  restartIfSame = false
): string {
  const next = actions[toKey];
  if (!next) return fromKey;

  if (fromKey === toKey) {
    next.setEffectiveTimeScale(timeScale);
    if (restartIfSame) {
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
    }
    return toKey;
  }

  const prev = fromKey ? actions[fromKey] : undefined;
  next.enabled = true;
  next.reset();
  next.setEffectiveTimeScale(timeScale);
  next.setEffectiveWeight(1);
  next.play();

  if (prev && prev !== next) {
    prev.crossFadeTo(next, fadeDur, false);
  } else {
    next.fadeIn(fadeDur);
  }
  return toKey;
}

export function resetCharacterAnim(ca: BotCharacterAnimState, hideUpperForFirstPerson = false): void {
  ca.mixer.stopAllAction();
  ca.shotFlashUntil = -99;
  ca.hitFlashUntil = -99;
  ca.hitHead = false;

  const base = ca.actions.lower_idle;
  if (base) {
    base.reset();
    base.enabled = true;
    base.setEffectiveTimeScale(1);
    base.setEffectiveWeight(1);
    base.time = Math.random() * base.getClip().duration;
    base.play();
    ca.baseKey = 'lower_idle';
  } else {
    ca.baseKey = '';
  }

  const upper = ca.actions.upper_ready;
  if (upper) {
    upper.reset();
    upper.enabled = true;
    upper.setEffectiveTimeScale(1);
    upper.setEffectiveWeight(1);
    upper.play();
    ca.upperKey = 'upper_ready';
    ca.upperActive = true;
  } else {
    ca.upperKey = '';
    ca.upperActive = false;
  }

  ca.mixer.update(0);
  applyFirstPersonMask(ca, hideUpperForFirstPerson);
}

export function resetBotCharacterAnim(charAnim: BotCharacterAnimState): void {
  resetCharacterAnim(charAnim, false);
}

export function triggerCharacterShotAnim(
  ca: BotCharacterAnimState | null | undefined,
  reloading: boolean,
  now: number
): void {
  if (!ca) return;
  ca.shotFlashUntil = now + 0.24;
  if (ca.upperActive && ca.actions.upper_shoot && !reloading) {
    ca.upperKey = transitionAction(ca.actions, ca.upperKey, 'upper_shoot', 0.05, 1.35, true);
  }
}

export function triggerCharacterHitAnim(
  ca: BotCharacterAnimState | null | undefined,
  isHead: boolean,
  now: number
): void {
  if (!ca) return;
  ca.hitFlashUntil = now + 0.24;
  ca.hitHead = isHead;
}

export function triggerBotShotAnim(bot: BotEntity, now: number): void {
  triggerCharacterShotAnim(bot.rig.charAnim, bot.reloading, now);
}

export function triggerBotHitAnim(bot: BotEntity, isHead: boolean, now: number): void {
  triggerCharacterHitAnim(bot.rig.charAnim, isHead, now);
}

export interface CharacterMotionInput {
  alive: boolean;
  velX: number;
  velZ: number;
  grounded: boolean;
  climbing: boolean;
  sprinting: boolean;
  crouching: boolean;
  sliding: boolean;
  reloading: boolean;
  reloadDur: number;
  aiming: boolean;
  melee?: boolean;
  throwing?: boolean;
  visible: boolean;
  hideUpperForFirstPerson: boolean;
}

export function driveCharacterAnim(
  ca: BotCharacterAnimState,
  input: CharacterMotionInput,
  dt: number,
  now: number
): void {
  if (!input.alive) {
    if (ca.upperActive && ca.upperKey && ca.actions[ca.upperKey]) {
      ca.actions[ca.upperKey].fadeOut(0.1);
      ca.upperActive = false;
    }
    ca.baseKey = transitionAction(ca.actions, ca.baseKey, 'full_death', 0.1, 1.25);
    if (input.visible) {
      ca.mixer.update(dt);
    }
    applyFirstPersonMask(ca, false);
    return;
  }

  const hsp = Math.hypot(input.velX, input.velZ);

  let desiredBase = 'lower_idle';
  let baseSpeed = 1.0;

  if (input.climbing) {
    desiredBase = ca.actions.full_climb ? 'full_climb' : 'full_jump_start';
    baseSpeed = 1.25;
  } else if (!input.grounded) {
    desiredBase = 'full_jump_loop';
    baseSpeed = 1.0;
  } else if (input.sliding && ca.actions.full_slide) {
    desiredBase = 'full_slide';
    baseSpeed = clamp(hsp / 3.4, 0.85, 1.5);
  } else if (input.sprinting) {
    if ((input.reloading || now < ca.shotFlashUntil) && ca.actions.lower_sprint) {
      desiredBase = 'lower_sprint';
    } else {
      desiredBase = 'full_sprint';
    }
    baseSpeed = clamp(hsp / 5.4, 0.85, 1.38);
  } else if (input.crouching) {
    if (hsp > 0.35) {
      desiredBase = 'lower_crouch_fwd';
      baseSpeed = clamp(hsp / 2.8, 0.75, 1.35);
    } else {
      desiredBase = 'lower_crouch_idle';
      baseSpeed = 1.0;
    }
  } else if (hsp > 3.2) {
    desiredBase = 'lower_jog';
    baseSpeed = clamp(hsp / 4.4, 0.8, 1.35);
  } else if (hsp > 0.35) {
    desiredBase = 'lower_walk';
    baseSpeed = clamp(hsp / 2.2, 0.75, 1.4);
  }

  ca.baseKey = transitionAction(ca.actions, ca.baseKey, desiredBase, 0.16, baseSpeed);

  const allowUpper = desiredBase.startsWith('lower_');
  if (allowUpper) {
    let desiredUpper = 'upper_ready';
    let upperSpeed = 1.0;

    if (input.melee && ca.actions.upper_melee) {
      desiredUpper = 'upper_melee';
      upperSpeed = 1.4;
    } else if (input.throwing && ca.actions.upper_throw) {
      desiredUpper = 'upper_throw';
      upperSpeed = 1.3;
    } else if (input.reloading) {
      desiredUpper = 'upper_reload';
      const clipDur = ca.actions.upper_reload?.getClip().duration || 1.667;
      upperSpeed = clamp(clipDur / Math.max(0.5, input.reloadDur || 1.4), 0.7, 1.6);
    } else if (now < ca.hitFlashUntil) {
      desiredUpper = ca.hitHead ? 'upper_hit_head' : 'upper_hit_chest';
      upperSpeed = 1.15;
    } else if (now < ca.shotFlashUntil) {
      desiredUpper = 'upper_shoot';
      upperSpeed = 1.35;
    } else if (input.aiming) {
      desiredUpper = 'upper_aim';
      upperSpeed = 1.0;
    }

    if (!ca.upperActive) {
      const nextUpper = ca.actions[desiredUpper];
      if (nextUpper) {
        nextUpper.enabled = true;
        nextUpper.reset();
        nextUpper.setEffectiveTimeScale(upperSpeed);
        nextUpper.setEffectiveWeight(1);
        nextUpper.fadeIn(0.14);
        nextUpper.play();
        ca.upperKey = desiredUpper;
        ca.upperActive = true;
      }
    } else {
      ca.upperKey = transitionAction(ca.actions, ca.upperKey, desiredUpper, 0.12, upperSpeed);
    }
  } else if (ca.upperActive) {
    const prevUpper = ca.upperKey ? ca.actions[ca.upperKey] : undefined;
    if (prevUpper) prevUpper.fadeOut(0.14);
    ca.upperActive = false;
  }

  if (input.visible) {
    ca.mixer.update(dt);
  }
  applyFirstPersonMask(ca, input.hideUpperForFirstPerson);
}

const BOT_ANIM_SCRATCH: CharacterMotionInput = {
  alive: true,
  velX: 0,
  velZ: 0,
  grounded: true,
  climbing: false,
  sprinting: false,
  crouching: false,
  sliding: false,
  reloading: false,
  reloadDur: 1.4,
  aiming: false,
  visible: true,
  hideUpperForFirstPerson: false,
};

export function updateBotCharacterAnim(bot: BotEntity, dt: number, now: number): boolean {
  const ca = bot.rig.charAnim;
  if (!ca) return false;

  BOT_ANIM_SCRATCH.alive = bot.alive;
  BOT_ANIM_SCRATCH.velX = bot.vel.x;
  BOT_ANIM_SCRATCH.velZ = bot.vel.z;
  BOT_ANIM_SCRATCH.grounded = bot.grounded;
  BOT_ANIM_SCRATCH.climbing = bot.climbing;
  BOT_ANIM_SCRATCH.sprinting = bot.sprinting;
  BOT_ANIM_SCRATCH.crouching = bot.crouching;
  BOT_ANIM_SCRATCH.sliding = bot.sliding;
  BOT_ANIM_SCRATCH.reloading = bot.reloading;
  BOT_ANIM_SCRATCH.reloadDur = bot.reloadDur || 1.4;
  BOT_ANIM_SCRATCH.aiming = Boolean(bot.target && bot.target.alive);
  BOT_ANIM_SCRATCH.visible = bot.mesh.visible;
  BOT_ANIM_SCRATCH.hideUpperForFirstPerson = false;

  driveCharacterAnim(ca, BOT_ANIM_SCRATCH, dt, now);
  return true;
}

export function disposeCharacterVisual(ca: BotCharacterAnimState | null | undefined): void {
  if (!ca) return;
  ca.mixer.stopAllAction();
  if (ca.modelRoot.children[0]) {
    ca.mixer.uncacheRoot(ca.modelRoot.children[0]);
  }
  if (ca.modelRoot.parent) {
    ca.modelRoot.parent.remove(ca.modelRoot);
  }
}

export function disposeBotCharacterVisual(bot: BotEntity): void {
  disposeCharacterVisual(bot.rig.charAnim);
  bot.rig.charAnim = null;
}
