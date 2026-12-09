import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Audio2, CFG, clamp, lerp, rand, SETTINGS, TEAM, TEAM_COLOR, updateUnlitVertexMatToon } from './core';
import { preloadCharacterLibrary, updateCharacterMaterialsToon } from './characterLibrary';
import { updateGrass, updateGrassToonStyle } from './grass';
import {
  disposeAirVehicle,
  initAirVehicle,
  preloadCustomAssets,
  resetAirVehicleForMatch,
  setCustomAssetsAnisotropy,
  updateAirVehicle,
} from './customAssets';
import {
  buildNav,
  cleanupBotVisuals,
  clearAmmoPickups,
  createBot,
  initAmmoPickups,
  resolveCharacterContacts,
  setEntityHooks,
  updateAmmoPickups,
  updateBot,
} from './entities';
import { clearInputState, lockPointer, PAD, pollGamepad, setInputHooks, setupInput } from './input';
import { botCollectLoot, clearBrLoot, findBotWeaponUpgrade, initBrLoot, spawnBrDeathLoot, updateBrLoot } from './loot';
import { MAPS } from './maps';
import { GUN_LADDER, gunGameLeader, modeEnd, modeStart, modeUpdate, projectFlagScreenPos, registerKill } from './modes';
import {
  cleanupPlayerBody,
  collectAmmoPickup,
  collectArmorPickup,
  curSlot,
  currentSpread,
  damagePlayer,
  equipBrAttachmentPickup,
  equipBrWeaponPickup,
  onPlayerKill,
  player,
  respawnPlayer,
  setPlayerKillHook,
  setupLoadout,
  spawnProjectile,
  updatePlayer,
  updateProjectiles,
} from './player';
import { DIFFICULTY, G, type KillfeedItem, MODES, noopBridge, resetGunshots } from './state';
import { ATTACH, FX, preloadWeaponModels, setWeaponMaxAnisotropy, WEAPONS } from './weapons';
import { buildWorld, getMinimapLayout } from './world';

export type ScreenMode = 'menu' | 'playing' | 'paused' | 'ended';

export interface EndMatchSummary {
  won: boolean;
  reason: string;
  kills: number;
  deaths: number;
  kd: string;
  headshots: number;
  accuracy: number;
  damage: number;
  bestStreak: number;
}

export interface CenterMessageState {
  text: string;
  sub: string;
}

export interface DeathOverlayState {
  killer: string;
  secs: number;
}

export interface EngineUiCallbacks {
  onScreenChange: (screen: ScreenMode) => void;
  onEndMatch: (summary: EndMatchSummary) => void;
  onCenterMsg: (msg: CenterMessageState | null) => void;
  onStreakMsg: (msg: string | null) => void;
  onDeathState: (state: DeathOverlayState | null) => void;
  onKillfeed: (items: KillfeedItem[]) => void;
  onStreakCount: (streak: number) => void;
  onModeChanged: (modeId: string) => void;
  onMenuNavX: (dir: number) => void;
  onMenuNavY: (dir: number) => void;
  onMenuActivate: () => void;
  onMenuDeploy: () => void;
}

export interface HudDomRefs {
  crossWrap: HTMLDivElement | null;
  crossLines: (HTMLDivElement | null)[];
  crossDot: HTMLDivElement | null;
  crossCircle: HTMLDivElement | null;
  crossChevron: SVGSVGElement | null;
  crossChevronStroke: SVGPolylineElement | null;
  crossChevronStem: SVGLineElement | null;
  scopeCrossGroup: SVGGElement | null;
  scopeFineHairGroup: SVGGElement | null;
  scopeDot: SVGCircleElement | null;
  scopeCircleGroup: SVGGElement | null;
  scopeCircleRing: SVGCircleElement | null;
  scopeCircleTicks: SVGGElement | null;
  scopeCircleDot: SVGCircleElement | null;
  scopeChevronGroup: SVGGElement | null;
  scopeChevronPath: SVGPolylineElement | null;
  hitWrap: HTMLDivElement | null;
  hitLines: (HTMLDivElement | null)[];
  hurtEl: HTMLDivElement | null;
  dirArrows: (HTMLDivElement | null)[];
  healthNum: HTMLDivElement | null;
  healthFill: HTMLDivElement | null;
  ammoMag: HTMLSpanElement | null;
  ammoRes: HTMLSpanElement | null;
  weaponName: HTMLDivElement | null;
  weaponClass: HTMLDivElement | null;
  reloadWrap: HTMLDivElement | null;
  reloadBar: HTMLDivElement | null;
  grenadesEl: HTMLElement | null;
  scoreBlue: HTMLDivElement | null;
  scoreRed: HTMLDivElement | null;
  timerEl: HTMLDivElement | null;
  modeNameEl: HTMLDivElement | null;
  shieldEl: HTMLDivElement | null;
  slideEl: HTMLDivElement | null;
  parachuteEl: HTMLDivElement | null;
  dropAltitudeEl: HTMLDivElement | null;
  scopeEl: HTMLDivElement | null;
  scopeCircleEl: HTMLDivElement | null;
  uavEl: HTMLDivElement | null;
  padBadgeEl: HTMLDivElement | null;
  respawnTimerEl: HTMLDivElement | null;
  radarCanvas: HTMLCanvasElement | null;
  domChips: (HTMLDivElement | null)[];
  flagLabels: (HTMLDivElement | null)[];
  gunGameBarEl: HTMLDivElement | null;
  armorWrap: HTMLDivElement | null;
  armorNum: HTMLDivElement | null;
  armorFill: HTMLDivElement | null;
  attChipsEl: HTMLDivElement | null;
  brAliveEl: HTMLDivElement | null;
  brZoneEl: HTMLDivElement | null;
  brKillsEl: HTMLDivElement | null;
  stormWarnEl: HTMLDivElement | null;
  lootPromptEl: HTMLDivElement | null;
  lootTitleEl: HTMLDivElement | null;
  lootSubEl: HTMLDivElement | null;
  lootBadgeEl: HTMLSpanElement | null;
  dragEdges: (HTMLDivElement | null)[];
}

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let envTexture: THREE.Texture | null = null;
let isSoftwareGL = false;
let rafId = 0;
let lastTimestamp = 0;
let teardownInput: (() => void) | null = null;
let resizeHandler: (() => void) | null = null;
let contextLostHandler: ((e: Event) => void) | null = null;
let contextRestoredHandler: (() => void) | null = null;

let hudRefs: HudDomRefs | null = null;
let radarCtx: CanvasRenderingContext2D | null = null;
let radarConeGrad: CanvasGradient | null = null;
let radarConeGradSize = 0;

let uiCb: EngineUiCallbacks | null = null;

// Transient imperative HUD timers (0 React re-renders during combat)
let hitT = 0;
let hitHead = false;
let hitKill = false;
let hurtT = 0;
const grassBotPositions: THREE.Vector3[] = [];
const dirTimers = [0, 0, 0, 0];
let dirIdx = 0;
let centerMsgT = 0;
let streakMsgT = 0;
let radarPingT = 0;
let ggT = 0;

let lastAmmoKey = '';
let lastHealth = -1;
let lastGrenades = -1;
let lastScoreKey = '';
let lastTimerStr = '';
let lastShield = false;
let lastSlide = false;
let lastDeploying = false;
let lastDropAlt = -1;
let lastScopeOn = false;
let lastUavSec = -1;
let lastPadConnected = false;
let lastStreak = -1;
let lastReloadShown = false;
let lastReloadPct = -1;
let lastRespawnTxt = '';
let lastArmor = -1;
let lastAttsKey = '';
let lastBrAlive = -1;
let lastBrZone = '';
let lastBrKills = -1;
let lastStormOut = false;
let lastLootKey = '';
let lastScopeReticleKey = '';

export function attachHudRefs(refs: HudDomRefs): void {
  hudRefs = refs;
  radarCtx = refs.radarCanvas ? refs.radarCanvas.getContext('2d') : null;
  radarConeGrad = null;
  radarConeGradSize = 0;
  resetHudCaches();
}

function resetHudCaches(): void {
  lastAmmoKey = '';
  lastHealth = -1;
  lastGrenades = -1;
  lastScoreKey = '';
  lastTimerStr = '';
  lastShield = false;
  lastSlide = false;
  lastDeploying = false;
  lastDropAlt = -1;
  lastScopeOn = false;
  lastUavSec = -1;
  lastPadConnected = false;
  lastStreak = -1;
  lastReloadShown = false;
  lastReloadPct = -1;
  lastRespawnTxt = '';
  lastArmor = -1;
  lastAttsKey = '';
  lastBrAlive = -1;
  lastBrZone = '';
  lastBrKills = -1;
  lastStormOut = false;
  lastLootKey = '';
  lastScopeReticleKey = '';
}

function detectSoftwareWebGL(canvas: HTMLCanvasElement): boolean {
  try {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (!dbg) return false;
    const rendererStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|Mesa/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function applyQuality(): void {
  if (!renderer) return;
  const dpr = window.devicePixelRatio || 1;
  const q = SETTINGS.quality;
  let targetPr = 1.0;
  if (q <= 0) targetPr = Math.min(dpr, 0.75);
  else if (q === 1) targetPr = Math.min(dpr, 1.0);
  else targetPr = isSoftwareGL ? 1.0 : Math.min(dpr, 1.5);
  renderer.setPixelRatio(targetPr);
}

export function applyToonStyle(): void {
  updateCharacterMaterialsToon(SETTINGS.toonStyle);
  updateUnlitVertexMatToon(SETTINGS.toonStyle);
  updateGrassToonStyle(SETTINGS.toonStyle);
}

function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function syncAmmoAndHealthImperative(): void {
  if (!hudRefs) return;
  const s = curSlot();
  if (s) {
    const key = `${s.mag}/${s.reserve}/${s.id}`;
    if (key !== lastAmmoKey) {
      lastAmmoKey = key;
      if (hudRefs.ammoMag) {
        hudRefs.ammoMag.textContent = String(s.mag);
        const low = s.mag <= Math.ceil(s.def.mag * 0.3);
        const empty = s.mag === 0;
        hudRefs.ammoMag.style.color = empty ? '#ff5a48' : low ? '#ffb03a' : '#ffffff';
      }
      if (hudRefs.ammoRes) hudRefs.ammoRes.textContent = String(s.reserve);
      if (hudRefs.weaponName) hudRefs.weaponName.textContent = s.def.name;
      if (hudRefs.weaponClass) hudRefs.weaponClass.textContent = s.def.cls;
    }
    const atts = s.def.atts || [];
    const attsKey = atts.join(',') + '|' + s.id;
    if (attsKey !== lastAttsKey) {
      lastAttsKey = attsKey;
      if (hudRefs.attChipsEl) {
        if (atts.length) {
          hudRefs.attChipsEl.style.display = 'block';
          hudRefs.attChipsEl.textContent = atts.map((a) => ATTACH[a]?.name || a).join(' · ');
        } else {
          hudRefs.attChipsEl.style.display = 'none';
          hudRefs.attChipsEl.textContent = '';
        }
      }
    }
    const reloading = s.reloading;
    if (reloading !== lastReloadShown) {
      lastReloadShown = reloading;
      if (hudRefs.reloadWrap) hudRefs.reloadWrap.style.display = reloading ? 'block' : 'none';
    }
    if (reloading && hudRefs.reloadBar) {
      const pct = Math.round(player.lastReloadPct);
      if (pct !== lastReloadPct) {
        lastReloadPct = pct;
        hudRefs.reloadBar.style.width = `${pct}%`;
      }
    }
  }

  const hp = Math.ceil(player.hp);
  if (hp !== lastHealth) {
    lastHealth = hp;
    if (hudRefs.healthNum) {
      hudRefs.healthNum.textContent = String(hp);
      hudRefs.healthNum.style.color = hp <= 25 ? '#ff6b5c' : '#f1f5f9';
    }
    if (hudRefs.healthFill) {
      hudRefs.healthFill.style.width = `${clamp(hp, 0, 100)}%`;
      hudRefs.healthFill.style.background =
        hp > 50
          ? 'linear-gradient(90deg, #94a3b8 0%, #e2e8f0 60%, #ffffff 100%)'
          : hp > 25
            ? '#94a3b8'
            : '#ff5a48';
    }
  }

  const armor = Math.ceil(player.armor || 0);
  if (armor !== lastArmor) {
    lastArmor = armor;
    if (hudRefs.armorWrap) {
      hudRefs.armorWrap.style.display = G.mode.br || armor > 0 ? 'block' : 'none';
    }
    if (hudRefs.armorNum) hudRefs.armorNum.textContent = String(armor);
    if (hudRefs.armorFill) hudRefs.armorFill.style.width = `${clamp(armor, 0, 100)}%`;
  }

  if (player.grenades !== lastGrenades) {
    lastGrenades = player.grenades;
    if (hudRefs.grenadesEl) hudRefs.grenadesEl.textContent = String(player.grenades);
  }
}

function updateCrosshairImperative(): void {
  if (!hudRefs) return;
  const ads = player.ads || 0;
  const usingAdsStyle = ads > 0.35;
  const activeStyle = usingAdsStyle ? SETTINGS.adsReticle : SETTINGS.hipReticle;
  const color = SETTINGS.crosshair;

  const spreadPx = 6 + currentSpread() * 420 * (1 - ads * 0.6);
  const gap = clamp(spreadPx, usingAdsStyle ? 3 : 4, 46);

  const showLines = activeStyle === 'cross' || activeStyle === 'crossdot';
  const showDot = activeStyle === 'dot' || activeStyle === 'crossdot' || activeStyle === 'circle';
  const showCircle = activeStyle === 'circle';
  const showChevron = activeStyle === 'chevron';

  const lines = hudRefs.crossLines;
  for (let i = 0; i < 4; i++) {
    const l = lines[i];
    if (!l) continue;
    l.style.display = showLines ? 'block' : 'none';
    if (showLines) l.style.backgroundColor = color;
  }
  if (showLines) {
    if (lines[0]) lines[0].style.transform = `translate(-50%,-50%) translateY(-${gap}px)`;
    if (lines[1]) lines[1].style.transform = `translate(-50%,-50%) translateY(${gap}px)`;
    if (lines[2]) lines[2].style.transform = `translate(-50%,-50%) translateX(-${gap}px)`;
    if (lines[3]) lines[3].style.transform = `translate(-50%,-50%) translateX(${gap}px)`;
  }

  if (hudRefs.crossDot) {
    hudRefs.crossDot.style.display = showDot ? 'block' : 'none';
    if (showDot) {
      const sz = activeStyle === 'dot' ? (usingAdsStyle ? '5px' : '4.5px') : '3px';
      hudRefs.crossDot.style.width = sz;
      hudRefs.crossDot.style.height = sz;
      hudRefs.crossDot.style.backgroundColor = color;
    }
  }

  if (hudRefs.crossCircle) {
    hudRefs.crossCircle.style.display = showCircle ? 'block' : 'none';
    if (showCircle) {
      const diam = `${Math.round(clamp(gap * 2.1, usingAdsStyle ? 16 : 20, 72))}px`;
      hudRefs.crossCircle.style.width = diam;
      hudRefs.crossCircle.style.height = diam;
      hudRefs.crossCircle.style.borderColor = color;
    }
  }

  if (hudRefs.crossChevron) {
    hudRefs.crossChevron.style.display = showChevron ? 'block' : 'none';
    if (showChevron) {
      const s = usingAdsStyle ? 0.88 : 1.05;
      hudRefs.crossChevron.style.transform = `translate(-50%,-50%) scale(${s})`;
      if (hudRefs.crossChevronStroke) hudRefs.crossChevronStroke.setAttribute('stroke', color);
      if (hudRefs.crossChevronStem) hudRefs.crossChevronStem.setAttribute('stroke', color);
    }
  }

  if (hudRefs.crossWrap) {
    const baseOp = (player.scope || 0) > 0.05 ? 0 : usingAdsStyle ? 0.92 : 1;
    hudRefs.crossWrap.style.opacity = (baseOp * (1 - (player.inspectBlend || 0) * 0.85)).toFixed(2);
    const dragFactor = 1 - ads * 0.8;
    const rx = clamp(player.lookSwayX * 260 * dragFactor, -18, 18);
    const ry = clamp(-player.lookSwayY * 220 * dragFactor, -14, 14);
    hudRefs.crossWrap.style.transform = `translate(${rx.toFixed(1)}px, ${ry.toFixed(1)}px)`;
  }

  // Sync scoped sniper/DMR optic reticle with user's selected ADS reticle style & color
  const scopeKey = `${SETTINGS.adsReticle}|${color}`;
  if (scopeKey !== lastScopeReticleKey) {
    lastScopeReticleKey = scopeKey;
    const adsStyle = SETTINGS.adsReticle;
    const isCross = adsStyle === 'cross' || adsStyle === 'crossdot';
    const isDotOnly = adsStyle === 'dot';
    const isCircle = adsStyle === 'circle';
    const isChevron = adsStyle === 'chevron';

    if (hudRefs.scopeCrossGroup) {
      hudRefs.scopeCrossGroup.style.display = isCross ? '' : 'none';
    }
    if (hudRefs.scopeFineHairGroup) {
      hudRefs.scopeFineHairGroup.style.display = isCross || isDotOnly ? '' : 'none';
      hudRefs.scopeFineHairGroup.setAttribute('opacity', isDotOnly ? '0.35' : '1');
    }
    if (hudRefs.scopeCircleGroup) {
      hudRefs.scopeCircleGroup.style.display = isCircle ? '' : 'none';
      if (hudRefs.scopeCircleRing) hudRefs.scopeCircleRing.setAttribute('stroke', color);
      if (hudRefs.scopeCircleDot) hudRefs.scopeCircleDot.setAttribute('fill', color);
    }
    if (hudRefs.scopeChevronGroup) {
      hudRefs.scopeChevronGroup.style.display = isChevron ? '' : 'none';
      if (hudRefs.scopeChevronPath) hudRefs.scopeChevronPath.setAttribute('stroke', color);
    }
    if (hudRefs.scopeDot) {
      const showScopeDot = isCross || isDotOnly;
      hudRefs.scopeDot.style.display = showScopeDot ? '' : 'none';
      if (showScopeDot) {
        hudRefs.scopeDot.setAttribute('r', isDotOnly ? '4.2' : adsStyle === 'crossdot' ? '2.8' : '1.8');
        hudRefs.scopeDot.setAttribute('fill', adsStyle === 'cross' ? '#0a0d10' : color);
      }
    }
  }

  if (hudRefs.hitWrap) {
    hudRefs.hitWrap.style.opacity = hitT > 0 ? Math.min(1, hitT * 1.4).toFixed(2) : '0';
    if (hitT > 0) {
      const pop = 0.9 + hitT * 0.38;
      hudRefs.hitWrap.style.transform = `translate(-50%, -50%) scale(${pop.toFixed(3)})`;
      const hc = hitKill ? '#ff4444' : hitHead ? '#fbbf24' : '#ffffff';
      for (let i = 0; i < 4; i++) {
        const hl = hudRefs.hitLines[i];
        if (hl) hl.style.backgroundColor = hc;
      }
    }
  }
}

function drawRadar(): void {
  if (!radarCtx || !hudRefs?.radarCanvas) return;
  const W = hudRefs.radarCanvas.width;
  const H = hudRefs.radarCanvas.height;
  const cx = W * 0.5;
  const cy = H * 0.5;
  const R = W * 0.5 - 4;

  if (!radarConeGrad || radarConeGradSize !== W) {
    radarConeGradSize = W;
    radarConeGrad = radarCtx.createRadialGradient(cx, cy, 2, cx, cy, R * 0.78);
    radarConeGrad.addColorStop(0, 'rgba(241, 245, 249, 0.24)');
    radarConeGrad.addColorStop(1, 'rgba(241, 245, 249, 0)');
  }

  radarCtx.clearRect(0, 0, W, H);

  const range = G.mode.br ? 160 : 42;
  const invRange = (R - 5) / range;
  const cosY = Math.cos(player.yaw);
  const sinY = Math.sin(player.yaw);

  radarCtx.save();
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, R, 0, Math.PI * 2);
  radarCtx.clip();

  // Transparent tactical scrim so map walls and blips stay clear over bright terrain
  radarCtx.fillStyle = 'rgba(7, 10, 16, 0.34)';
  radarCtx.fillRect(0, 0, W, H);

  // Pre-baked architectural map layout rotated & centered around player in real time
  const layout = getMinimapLayout();
  if (layout) {
    const half = layout.worldSize * 0.5;
    const scale = invRange / layout.pxPerMeter;
    radarCtx.save();
    radarCtx.translate(cx, cy);
    radarCtx.rotate(player.yaw);
    radarCtx.scale(scale, scale);
    radarCtx.translate(-(player.pos.x + half) * layout.pxPerMeter, -(player.pos.z + half) * layout.pxPerMeter);
    radarCtx.drawImage(layout.canvas, 0, 0);
    radarCtx.restore();
  }

  // Subtle range ring & orientation hairlines
  radarCtx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
  radarCtx.lineWidth = 1;
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, R * 0.52, 0, Math.PI * 2);
  radarCtx.moveTo(cx - R, cy);
  radarCtx.lineTo(cx + R, cy);
  radarCtx.moveTo(cx, cy - R);
  radarCtx.lineTo(cx, cy + R);
  radarCtx.stroke();

  // Player orientation FOV vision cone (pointing forward/up)
  const halfFovRad = clamp((SETTINGS.fov * 0.5 * Math.PI) / 180, 0.45, 0.96);
  radarCtx.fillStyle = radarConeGrad;
  radarCtx.beginPath();
  radarCtx.moveTo(cx, cy);
  radarCtx.arc(cx, cy, R * 0.78, -Math.PI * 0.5 - halfFovRad, -Math.PI * 0.5 + halfFovRad);
  radarCtx.closePath();
  radarCtx.fill();

  // Battle Royale storm circle & next safe zone
  if (G.mode.br && G.zone.active) {
    const z = G.zone;
    if (z.nextR > 0.5) {
      const ndx = z.nextX - player.pos.x;
      const ndz = z.nextZ - player.pos.z;
      const nx = cx + (ndx * cosY - ndz * sinY) * invRange;
      const ny = cy - (-ndx * sinY - ndz * cosY) * invRange;
      radarCtx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      radarCtx.lineWidth = 1.3;
      radarCtx.setLineDash([4, 3]);
      radarCtx.beginPath();
      radarCtx.arc(nx, ny, Math.max(2, z.nextR * invRange), 0, Math.PI * 2);
      radarCtx.stroke();
      radarCtx.setLineDash([]);
    }

    const cdx = z.curX - player.pos.x;
    const cdz = z.curZ - player.pos.z;
    const zx = cx + (cdx * cosY - cdz * sinY) * invRange;
    const zy = cy - (-cdx * sinY - cdz * cosY) * invRange;
    radarCtx.strokeStyle = '#38b4ff';
    radarCtx.lineWidth = 2;
    radarCtx.beginPath();
    radarCtx.arc(zx, zy, Math.max(2, z.curR * invRange), 0, Math.PI * 2);
    radarCtx.stroke();
  }

  // Domination flags (A, B, C)
  if (G.mode.id === 'dom' && G.flags.length) {
    radarCtx.font = 'bold 8px sans-serif';
    radarCtx.textAlign = 'center';
    radarCtx.textBaseline = 'middle';
    for (let i = 0; i < G.flags.length; i++) {
      const f = G.flags[i];
      const fdx = f.x - player.pos.x;
      const fdz = f.z - player.pos.z;
      const fx = cx + (fdx * cosY - fdz * sinY) * invRange;
      const fy = cy - (-fdx * sinY - fdz * cosY) * invRange;
      radarCtx.fillStyle = f.owner === TEAM.BLUE ? '#38b4ff' : f.owner === TEAM.RED ? '#ff5a48' : '#cbd5e1';
      radarCtx.beginPath();
      radarCtx.moveTo(fx, fy - 6);
      radarCtx.lineTo(fx + 6, fy);
      radarCtx.lineTo(fx, fy + 6);
      radarCtx.lineTo(fx - 6, fy);
      radarCtx.closePath();
      radarCtx.fill();
      radarCtx.fillStyle = '#070a10';
      radarCtx.fillText(f.name, fx, fy + 0.5);
    }
  }

  // Real-time enemy & teammate positions
  const uav = G.uavUntil > G.time;
  for (let i = 0; i < G.targets.length; i++) {
    const e = G.targets[i];
    if (e === player || !e.alive) continue;
    const dx = e.pos.x - player.pos.x;
    const dz = e.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz);
    const enemy = G.mode.ffa ? true : e.team !== player.team;
    const pinged = uav || G.radarPing.includes(e) || (typeof e.lastShotAt === 'number' && G.time - e.lastShotAt < 2.0);

    const localRight = dx * cosY - dz * sinY;
    const localFwd = -dx * sinY - dz * cosY;

    if (d <= range) {
      const px = cx + localRight * invRange;
      const py = cy - localFwd * invRange;

      if (enemy) {
        if (pinged) {
          radarCtx.strokeStyle = 'rgba(255, 118, 98, 0.58)';
          radarCtx.lineWidth = 1.4;
          radarCtx.beginPath();
          radarCtx.arc(px, py, 6, 0, Math.PI * 2);
          radarCtx.stroke();
        }
        radarCtx.fillStyle = 'rgba(7, 10, 16, 0.85)';
        radarCtx.beginPath();
        radarCtx.arc(px, py, 4.4, 0, Math.PI * 2);
        radarCtx.fill();

        radarCtx.fillStyle = '#ff5242';
        radarCtx.beginPath();
        radarCtx.arc(px, py, 3.2, 0, Math.PI * 2);
        radarCtx.fill();
      } else {
        const relYaw = e.yaw - player.yaw;
        const dirX = -Math.sin(relYaw);
        const dirY = -Math.cos(relYaw);
        radarCtx.strokeStyle = 'rgba(125, 211, 252, 0.85)';
        radarCtx.lineWidth = 1.6;
        radarCtx.beginPath();
        radarCtx.moveTo(px, py);
        radarCtx.lineTo(px + dirX * 5.5, py + dirY * 5.5);
        radarCtx.stroke();

        radarCtx.fillStyle = '#38b4ff';
        radarCtx.beginPath();
        radarCtx.arc(px, py, 2.7, 0, Math.PI * 2);
        radarCtx.fill();
      }
    } else if (enemy && pinged && d > 1e-4) {
      // Out-of-range threat directional edge blip
      const edgeR = R - 4;
      const px = cx + (localRight / d) * edgeR;
      const py = cy - (localFwd / d) * edgeR;
      radarCtx.fillStyle = 'rgba(255, 90, 72, 0.85)';
      radarCtx.beginPath();
      radarCtx.arc(px, py, 2.5, 0, Math.PI * 2);
      radarCtx.fill();
    }
  }

  radarCtx.restore();

  // Outer silver compass bezel
  radarCtx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
  radarCtx.lineWidth = 1.25;
  radarCtx.beginPath();
  radarCtx.arc(cx, cy, R, 0, Math.PI * 2);
  radarCtx.stroke();

  // Dynamic North indicator along outer rim
  const northX = cx + sinY * (R - 7);
  const northY = cy - cosY * (R - 7);
  radarCtx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  radarCtx.font = 'bold 8px sans-serif';
  radarCtx.textAlign = 'center';
  radarCtx.textBaseline = 'middle';
  radarCtx.fillText('N', northX, northY);

  // Center Player Orientation Chevron (pointing straight up/forward)
  radarCtx.fillStyle = '#ffffff';
  radarCtx.strokeStyle = '#070a10';
  radarCtx.lineWidth = 1.4;
  radarCtx.beginPath();
  radarCtx.moveTo(cx, cy - 6.5);
  radarCtx.lineTo(cx - 4.5, cy + 5);
  radarCtx.lineTo(cx, cy + 2.5);
  radarCtx.lineTo(cx + 4.5, cy + 5);
  radarCtx.closePath();
  radarCtx.stroke();
  radarCtx.fill();
}

function updateGunGameBar(): void {
  if (!hudRefs?.gunGameBarEl) return;
  const lv = player.level || 0;
  const next = GUN_LADDER[lv + 1] ? WEAPONS[GUN_LADDER[lv + 1]].name : 'FINAL KILL';
  const lead = gunGameLeader();
  hudRefs.gunGameBarEl.textContent =
    `LEVEL ${lv + 1}/${GUN_LADDER.length} · NEXT: ${next}` +
    (lead ? ` · LEADER ${lead.name} ${(lead.level || 0) + 1}` : '');
}

function updateDominationHud(): void {
  if (!hudRefs || !camera || G.mode.id !== 'dom') return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < G.flags.length; i++) {
    const f = G.flags[i];
    const showTeam = f.capTeam >= 0 ? f.capTeam : f.owner;
    const hex = showTeam >= 0 ? '#' + TEAM_COLOR[showTeam].toString(16).padStart(6, '0') : '#0b1216';
    const chip = hudRefs.domChips[i];
    if (chip) {
      if (f.capTeam >= 0) {
        const pct = Math.round(f.prog * 100);
        chip.style.background = `linear-gradient(0deg, ${hex} ${pct}%, rgba(11,18,22,0.85) ${pct}%)`;
      } else {
        chip.style.background = hex;
      }
    }
    const label = hudRefs.flagLabels[i];
    if (label) {
      const proj = projectFlagScreenPos(f, camera, w, h);
      if (proj.visible) {
        label.style.display = 'flex';
        label.style.transform = `translate3d(${Math.round(proj.x)}px, ${Math.round(proj.y)}px, 0) translate(-50%, -50%)`;
        label.style.borderColor = showTeam >= 0 ? hex : '#ffffff';
      } else {
        label.style.display = 'none';
      }
    }
  }
}

function updateHudImperative(dt: number): void {
  if (!hudRefs) return;

  if (hitT > 0) hitT = Math.max(0, hitT - dt * 3.8);
  if (hurtT > 0) hurtT = Math.max(0, hurtT - dt * 2.0);
  if (hudRefs.hurtEl) hudRefs.hurtEl.style.opacity = (hurtT * 0.7).toFixed(2);

  for (let i = 0; i < 4; i++) {
    if (dirTimers[i] <= 0) continue;
    dirTimers[i] -= dt * 1.5;
    const el = hudRefs.dirArrows[i];
    if (!el) continue;
    if (dirTimers[i] <= 0) {
      dirTimers[i] = 0;
      el.style.display = 'none';
    } else {
      el.style.opacity = Math.min(1, dirTimers[i] * 2).toFixed(2);
    }
  }

  if (centerMsgT > 0) {
    centerMsgT -= dt;
    if (centerMsgT <= 0) uiCb?.onCenterMsg(null);
  }
  if (streakMsgT > 0) {
    streakMsgT -= dt;
    if (streakMsgT <= 0) uiCb?.onStreakMsg(null);
  }

  // Prune killfeed silently and notify React only when item count changes
  let feedChanged = false;
  for (let i = G.killfeed.length - 1; i >= 0; i--) {
    G.killfeed[i].t -= dt;
    if (G.killfeed[i].t <= 0) {
      G.killfeed.splice(i, 1);
      feedChanged = true;
    }
  }
  if (feedChanged) uiCb?.onKillfeed(G.killfeed.slice(-5));

  // Respawn timer text
  if (!player.alive && G.running && hudRefs.respawnTimerEl) {
    const txt = Math.max(0, player.respawnAt - G.time).toFixed(1);
    if (txt !== lastRespawnTxt) {
      lastRespawnTxt = txt;
      hudRefs.respawnTimerEl.textContent = txt;
    }
  }

  // Timer + Scores
  const t = Math.max(0, G.matchTime);
  const tstr = fmtTime(t);
  if (tstr !== lastTimerStr) {
    lastTimerStr = tstr;
    if (hudRefs.timerEl) hudRefs.timerEl.textContent = tstr;
  }
  const scKey = G.mode.gungame
    ? `gg:${player.level || 0}:${gunGameLeader()?.level || 0}`
    : `${G.scores[0]}|${G.scores[1]}`;
  if (scKey !== lastScoreKey) {
    lastScoreKey = scKey;
    if (G.mode.gungame) {
      if (hudRefs.scoreBlue) hudRefs.scoreBlue.textContent = String((player.level || 0) + 1);
      const ld = gunGameLeader();
      if (hudRefs.scoreRed) hudRefs.scoreRed.textContent = String(ld ? (ld.level || 0) + 1 : 1);
    } else {
      if (hudRefs.scoreBlue) hudRefs.scoreBlue.textContent = String(G.scores[0]);
      if (hudRefs.scoreRed) hudRefs.scoreRed.textContent = String(G.scores[1]);
    }
  }

  updateCrosshairImperative();
  syncAmmoAndHealthImperative();

  // Scope overlay
  const scopeOn = (player.scope || 0) > 0.05;
  if (scopeOn !== lastScopeOn) {
    lastScopeOn = scopeOn;
    if (hudRefs.scopeEl) hudRefs.scopeEl.style.display = scopeOn ? 'flex' : 'none';
  }

  // Camera / mouse-drag peripheral silver motion shimmer
  if (hudRefs.dragEdges && hudRefs.dragEdges.length === 4) {
    const scopeAtten = scopeOn ? 0.15 : 1 - (player.ads || 0) * 0.45;
    const vx = player.lookVelX;
    const vy = player.lookVelY;
    const whipBoost = 0.35 + player.lookWhip * 0.65;
    const leftOp = clamp((-vx - 0.8) * 0.16 * whipBoost * scopeAtten, 0, 0.75);
    const rightOp = clamp((vx - 0.8) * 0.16 * whipBoost * scopeAtten, 0, 0.75);
    const topOp = clamp((vy - 0.7) * 0.15 * whipBoost * scopeAtten, 0, 0.65);
    const botOp = clamp((-vy - 0.7) * 0.15 * whipBoost * scopeAtten, 0, 0.65);
    if (hudRefs.dragEdges[0]) hudRefs.dragEdges[0].style.opacity = leftOp.toFixed(2);
    if (hudRefs.dragEdges[1]) hudRefs.dragEdges[1].style.opacity = rightOp.toFixed(2);
    if (hudRefs.dragEdges[2]) hudRefs.dragEdges[2].style.opacity = topOp.toFixed(2);
    if (hudRefs.dragEdges[3]) hudRefs.dragEdges[3].style.opacity = botOp.toFixed(2);
  }

  // UAV countdown
  const uavSec = G.uavUntil > G.time ? Math.ceil(G.uavUntil - G.time) : 0;
  if (uavSec !== lastUavSec) {
    lastUavSec = uavSec;
    if (hudRefs.uavEl) {
      if (uavSec > 0) {
        hudRefs.uavEl.style.display = 'block';
        hudRefs.uavEl.textContent = `UAV ACTIVE — ${uavSec}s`;
      } else {
        hudRefs.uavEl.style.display = 'none';
      }
    }
  }

  // Status tags
  const shieldOn = player.spawnProtect > G.time;
  if (shieldOn !== lastShield) {
    lastShield = shieldOn;
    if (hudRefs.shieldEl) hudRefs.shieldEl.style.display = shieldOn ? 'block' : 'none';
  }

  const slideOn = player.sliding;
  if (slideOn !== lastSlide) {
    lastSlide = slideOn;
    if (hudRefs.slideEl) hudRefs.slideEl.style.display = slideOn ? 'block' : 'none';
  }

  if (player.deploying !== lastDeploying) {
    lastDeploying = player.deploying;
    if (hudRefs.parachuteEl) hudRefs.parachuteEl.style.display = player.deploying ? 'block' : 'none';
  }
  if (player.deploying && hudRefs.dropAltitudeEl) {
    const alt = Math.max(0, Math.ceil(player.pos.y));
    if (alt !== lastDropAlt) {
      lastDropAlt = alt;
      hudRefs.dropAltitudeEl.textContent = `${alt} M`;
    }
  }

  if (PAD.connected !== lastPadConnected) {
    lastPadConnected = PAD.connected;
    if (hudRefs.padBadgeEl) hudRefs.padBadgeEl.style.display = PAD.connected ? 'block' : 'none';
  }

  if (player.streak !== lastStreak) {
    lastStreak = player.streak;
    uiCb?.onStreakCount(player.streak);
  }

  // Battle Royale HUD indicators (Alive, Zone Timer, Storm Warning, Ground Loot Prompt)
  if (G.mode.br && G.zone.active) {
    const z = G.zone;
    if (z.aliveCount !== lastBrAlive) {
      lastBrAlive = z.aliveCount;
      if (hudRefs.brAliveEl) hudRefs.brAliveEl.textContent = String(z.aliveCount);
    }
    if (player.kills !== lastBrKills) {
      lastBrKills = player.kills;
      if (hudRefs.brKillsEl) hudRefs.brKillsEl.textContent = String(player.kills);
    }
    const zoneStr = z.shrinking
      ? `ZONE ${z.phase} CLOSING · ${Math.max(0, Math.ceil(z.timer))}s`
      : `ZONE ${z.phase} · ${fmtTime(Math.max(0, z.timer))}`;
    if (zoneStr !== lastBrZone) {
      lastBrZone = zoneStr;
      if (hudRefs.brZoneEl) hudRefs.brZoneEl.textContent = zoneStr;
    }
    const outOfZone =
      player.alive &&
      !player.deploying &&
      Math.hypot(player.pos.x - z.curX, player.pos.z - z.curZ) > z.curR;
    if (outOfZone !== lastStormOut) {
      lastStormOut = outOfZone;
      if (hudRefs.stormWarnEl) hudRefs.stormWarnEl.style.display = outOfZone ? 'block' : 'none';
    }
  } else {
    if (lastStormOut) {
      lastStormOut = false;
      if (hudRefs.stormWarnEl) hudRefs.stormWarnEl.style.display = 'none';
    }
  }

  const lp = G.lootPrompt;
  const lootKey = lp ? `${lp.kind}|${lp.title}|${lp.sub}` : '';
  if (lootKey !== lastLootKey) {
    lastLootKey = lootKey;
    if (hudRefs.lootPromptEl) {
      if (lp) {
        hudRefs.lootPromptEl.style.display = 'flex';
        hudRefs.lootPromptEl.style.borderColor = lp.accent;
        if (hudRefs.lootTitleEl) hudRefs.lootTitleEl.textContent = lp.title;
        if (hudRefs.lootSubEl) hudRefs.lootSubEl.textContent = lp.sub;
        if (hudRefs.lootBadgeEl) {
          hudRefs.lootBadgeEl.textContent = PAD.connected ? 'D-PAD ↓' : 'E';
          hudRefs.lootBadgeEl.style.backgroundColor = lp.accent;
        }
      } else {
        hudRefs.lootPromptEl.style.display = 'none';
      }
    }
  }

  updateDominationHud();
}

function endMatch(playerWon: boolean, reason: string): void {
  G.running = false;
  G.paused = false;
  clearInputState();
  if (document.pointerLockElement) document.exitPointerLock();

  const acc = player.shots ? Math.round((player.hits / player.shots) * 100) : 0;
  const kd = player.deaths ? (player.kills / player.deaths).toFixed(2) : player.kills.toFixed(2);

  uiCb?.onEndMatch({
    won: playerWon,
    reason,
    kills: player.kills,
    deaths: player.deaths,
    kd,
    headshots: player.headshots,
    accuracy: acc,
    damage: Math.round(player.damageDealt),
    bestStreak: player.bestStreak || 0,
  });
  uiCb?.onScreenChange('ended');

  if (playerWon) Audio2.win();
  else Audio2.lose();
}

function stepLoop(now: number): void {
  rafId = requestAnimationFrame(stepLoop);
  const rawDt = lastTimestamp ? (now - lastTimestamp) / 1000 : 0.016;
  lastTimestamp = now;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));

  pollGamepad(dt);

  if (!G.running || G.paused) {
    // Keep CPU/GPU near 0% when in menus or paused — zero idle WebGL rendering!
    return;
  }

  G.time += dt;
  G.matchTime -= dt;

  // Match win/loss conditions
  if (G.mode.br) {
    if (G.matchTime <= 0) {
      endMatch(player.alive, 'Time expired — Battle Royale concluded');
      return;
    }
  } else if (G.mode.survival) {
    if (!player.alive && player.deaths >= 3) {
      endMatch(false, 'You were eliminated — 3 lives lost');
      return;
    }
  } else if (G.mode.gungame) {
    if (G.matchTime <= 0) {
      const lead = gunGameLeader();
      endMatch(
        (player.level || 0) >= (lead ? lead.level || 0 : 0),
        `Time expired — you reached level ${(player.level || 0) + 1}`
      );
      return;
    }
  } else {
    const limit = G.mode.scoreLimit;
    if (G.scores[TEAM.BLUE] >= limit || G.scores[TEAM.RED] >= limit) {
      endMatch(
        G.scores[TEAM.BLUE] > G.scores[TEAM.RED],
        `Score limit reached — ${G.scores[TEAM.BLUE]} : ${G.scores[TEAM.RED]}`
      );
      return;
    } else if (G.matchTime <= 0) {
      endMatch(
        G.scores[TEAM.BLUE] > G.scores[TEAM.RED],
        `Time expired — ${G.scores[TEAM.BLUE]} : ${G.scores[TEAM.RED]}`
      );
      return;
    }
  }

  updatePlayer(dt);
  for (let i = 0; i < G.bots.length; i++) updateBot(G.bots[i], dt);
  resolveCharacterContacts();
  modeUpdate(dt);

  if (G.mode.gungame) {
    ggT -= dt;
    if (ggT <= 0) {
      ggT = 0.5;
      updateGunGameBar();
    }
  }

  updateProjectiles(dt);
  if (G.mode.br) {
    const slot = curSlot();
    updateBrLoot(
      dt,
      player.pos,
      player.alive,
      collectAmmoPickup,
      collectArmorPickup,
      slot?.id,
      slot?.def.atts
    );
  } else {
    updateAmmoPickups(dt, player.pos, player.alive, collectAmmoPickup);
  }
  updateAirVehicle(dt);
  FX.update(dt);

  grassBotPositions.length = 0;
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i];
    if (b.alive) grassBotPositions.push(b.pos);
  }
  updateGrass(dt, G.time, player.alive ? player.pos : null, grassBotPositions);

  radarPingT -= dt;
  if (radarPingT <= 0) {
    radarPingT = 0.35;
    G.radarPing.length = 0;
    const uavActive = G.uavUntil > G.time;
    for (let i = 0; i < G.bots.length; i++) {
      const b = G.bots[i];
      if (!b.alive) continue;
      if (!G.mode.ffa && b.team === player.team) continue;
      if (uavActive || G.time - b.lastShotAt < 2.0) {
        G.radarPing.push(b);
      }
    }
  }

  if (player.streak > (player.bestStreak || 0)) player.bestStreak = player.streak;

  updateHudImperative(dt);
  drawRadar();

  if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

export function initEngine(canvas: HTMLCanvasElement, callbacks: EngineUiCallbacks): void {
  uiCb = callbacks;
  isSoftwareGL = detectSoftwareWebGL(canvas);

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.shadowMap.enabled = false;
  applyQuality();
  renderer.setSize(window.innerWidth, window.innerHeight);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(SETTINGS.fov, window.innerWidth / window.innerHeight, 0.05, 1400);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  // Studio environment reflections & balanced warm/cool lighting for PBR weapon models
  // (MeshBasicMaterial world & bots ignore scene lighting and remain crisp unlit)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  envTexture = pmremGenerator.fromScene(roomEnv, 0.04).texture;
  scene.environment = envTexture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  setWeaponMaxAnisotropy(maxAniso);
  setCustomAssetsAnisotropy(maxAniso);

  const hemiLight = new THREE.HemisphereLight(0xe4eefc, 0x4b453d, 1.35);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
  keyLight.position.set(1.5, 2.5, 1.2);
  keyLight.target.position.set(0, -0.1, -0.5);
  camera.add(keyLight);
  camera.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xaed0ff, 1.05);
  rimLight.position.set(-1.8, 1.2, -1.6);
  rimLight.target.position.set(0, -0.1, -0.5);
  camera.add(rimLight);
  camera.add(rimLight.target);

  G.scene = scene;
  G.camera = camera;
  player.camera = camera;
  G.player = player;
  G.targets = [player];

  // Wire combat + mode hooks cleanly
  setEntityHooks({
    onPlayerKill,
    onRegisterKill: registerKill,
    onBotThrowNade: (pos, vel, owner) => spawnProjectile(pos, vel, 'frag', owner),
    onDamagePlayer: damagePlayer,
    onBrDeathLoot: (x, y, z, weaponId, atts) => spawnBrDeathLoot(x, y, z, weaponId, atts),
    onBotTryLoot: (pos, curId) => {
      const up = findBotWeaponUpgrade(pos, curId);
      return up ? botCollectLoot(up.slot, curId) : null;
    },
  });
  setPlayerKillHook(registerKill);

  G.hud = {
    onShowHitmarker: (head, kill) => {
      hitT = 1;
      hitHead = head;
      hitKill = kill;
    },
    onHurtFlash: () => {
      hurtT = 1;
    },
    onDamageDirection: (attackerPos) => {
      if (!hudRefs) return;
      const el = hudRefs.dirArrows[dirIdx % 4];
      const slot = dirIdx % 4;
      dirIdx++;
      if (!el) return;
      const ang = Math.atan2(attackerPos.x - player.pos.x, attackerPos.z - player.pos.z);
      let rel = ang - player.yaw;
      rel = ((rel + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      el.style.display = 'block';
      el.style.transform = `translate(-50%,-50%) rotate(${-rel}rad) translateY(-120px)`;
      el.style.opacity = '1';
      dirTimers[slot] = 1;
    },
    onCenterMessage: (text, sub, dur = 2.0) => {
      centerMsgT = dur;
      uiCb?.onCenterMsg({ text, sub });
    },
    onStreakMessage: (text) => {
      streakMsgT = 2.4;
      uiCb?.onStreakMsg(text);
    },
    onShowDeath: (killer, secs) => {
      lastRespawnTxt = secs.toFixed(1);
      uiCb?.onDeathState({ killer, secs });
    },
    onHideDeath: () => {
      uiCb?.onDeathState(null);
    },
    onEndMatch: (won, reason) => endMatch(won, reason),
    onPauseChanged: () => {},
    onFeedChanged: () => {
      uiCb?.onKillfeed(G.killfeed.slice(-5));
    },
    onModeHudChanged: () => {
      uiCb?.onModeChanged(G.mode.id);
      if (G.mode.gungame) updateGunGameBar();
    },
  };

  setInputHooks({
    togglePause,
    onMenuMoveX: (d) => uiCb?.onMenuNavX(d),
    onMenuMoveY: (d) => uiCb?.onMenuNavY(d),
    onMenuActivate: () => uiCb?.onMenuActivate(),
    onMenuDeploy: () => uiCb?.onMenuDeploy(),
  });

  teardownInput = setupInput(canvas);

  resizeHandler = () => {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (hudRefs?.scopeCircleEl && lastScopeOn) {
      const sz = `${Math.round(Math.min(window.innerWidth, window.innerHeight) * 0.85)}px`;
      hudRefs.scopeCircleEl.style.width = sz;
      hudRefs.scopeCircleEl.style.height = sz;
    }
    if (!G.running || G.paused) {
      renderer.render(scene!, camera);
    }
  };
  window.addEventListener('resize', resizeHandler);

  contextLostHandler = (e: Event) => {
    e.preventDefault();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };
  contextRestoredHandler = () => {
    applyQuality();
    if (!rafId) {
      lastTimestamp = performance.now();
      rafId = requestAnimationFrame(stepLoop);
    }
  };
  canvas.addEventListener('webglcontextlost', contextLostHandler);
  canvas.addEventListener('webglcontextrestored', contextRestoredHandler);

  // Instant world + nav build (no artificial multi-frame loading bar)
  G.map = MAPS.yard;
  buildWorld(scene, MAPS.yard);
  FX.init(scene);
  void preloadWeaponModels();
  void preloadCharacterLibrary();
  void preloadCustomAssets();
  buildNav();
  renderer.render(scene, camera);

  lastTimestamp = performance.now();
  rafId = requestAnimationFrame(stepLoop);
}

export function destroyEngine(): void {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (teardownInput) {
    teardownInput();
    teardownInput = null;
  }
  if (resizeHandler) {
    window.removeEventListener('resize', resizeHandler);
    resizeHandler = null;
  }
  if (renderer?.domElement) {
    if (contextLostHandler) renderer.domElement.removeEventListener('webglcontextlost', contextLostHandler);
    if (contextRestoredHandler) renderer.domElement.removeEventListener('webglcontextrestored', contextRestoredHandler);
  }
  modeEnd();
  disposeAirVehicle();
  cleanupPlayerBody();
  for (const b of G.bots) {
    cleanupBotVisuals(b);
  }
  G.bots = [];
  G.targets = [player];
  if (envTexture) {
    envTexture.dispose();
    envTexture = null;
  }
  if (renderer) {
    renderer.dispose();
    renderer = null;
  }
  scene = null;
  camera = null;
  G.scene = null;
  G.camera = null;
  G.hud = noopBridge;
}

export function setMatchBotLevel(diffId: string): void {
  const next = DIFFICULTY[diffId] || DIFFICULTY.regular;
  G.diff = next;
  G.loadout.diff = next.id;
  for (let i = 0; i < G.bots.length; i++) {
    const b = G.bots[i];
    const isAlly = !G.mode.ffa && b.team === TEAM.BLUE;
    b.skill = isAlly ? lerp(next.skillMin, next.skillMax, rand(0.45, 1.0)) : rand(next.skillMin, next.skillMax);
  }
}

export function startMatch(
  modeId: string,
  primary: string,
  secondary: string,
  opts: { patt?: string[]; map?: string; diff?: string } = {}
): void {
  if (!scene || !camera) return;
  Audio2.init();
  Audio2.resume();

  const mode = MODES[modeId] || MODES.tdm;
  const mapId = opts.map && MAPS[opts.map] ? opts.map : 'yard';
  const diffId = opts.diff && DIFFICULTY[opts.diff] ? opts.diff : 'regular';

  G.loadout = {
    mode: mode.id,
    primary,
    secondary,
    patt: (opts.patt || []).slice(),
    map: mapId,
    diff: diffId,
  };
  G.diff = DIFFICULTY[diffId];
  G.mode = mode;

  if (!G.map || G.map.id !== mapId) {
    G.map = MAPS[mapId];
    buildWorld(scene, MAPS[mapId]);
    buildNav();
  }

  G.running = true;
  G.paused = false;
  G.matchTime = mode.time;
  G.scores = [0, 0];
  G.killfeed = [];
  G.uavUntil = 0;
  G.time = 0;
  G.radarPing = [];
  G.intel = [null, null];
  G.noise = null;
  resetGunshots();
  for (const pr of G.projectiles) {
    if (FX.group) FX.group.remove(pr.mesh);
  }
  G.projectiles.length = 0;

  for (const b of G.bots) {
    cleanupBotVisuals(b);
  }
  G.bots = [];
  G.targets = [player];
  FX.clear();

  const extra = mode.br ? 0 : G.map && G.map.size >= 120 ? 4 : G.map && G.map.size >= 95 ? 2 : 0;
  const botCount = mode.bots + extra;
  for (let i = 0; i < botCount; i++) {
    const team = mode.br ? TEAM.RED : mode.ffa ? i % 2 : i % 2 === 1 ? TEAM.BLUE : TEAM.RED;
    const isAlly = !mode.ffa && team === TEAM.BLUE;
    const skill = isAlly
      ? lerp(G.diff.skillMin, G.diff.skillMax, rand(0.45, 1.0))
      : rand(G.diff.skillMin, G.diff.skillMax);
    const bot = createBot(team, skill);
    bot.team = team;
    G.bots.push(bot);
    G.targets.push(bot);
    scene.add(bot.mesh);
  }

  player.team = TEAM.BLUE;
  player.kills = 0;
  player.deaths = 0;
  player.headshots = 0;
  player.streak = 0;
  player.bestStreak = 0;
  player.shots = 0;
  player.hits = 0;
  player.damageDealt = 0;
  player.hp = CFG.hpMax;
  player.armor = 0;
  player.alive = true;
  player.grenades = mode.br ? 1 : 2;
  G.lootPrompt = null;

  clearInputState();
  setupLoadout(mode.br ? 'pistol' : primary, mode.br ? 'pistol' : secondary, mode.br ? [] : opts.patt);
  modeStart();
  clearAmmoPickups();
  clearBrLoot();
  if (mode.br) initBrLoot(scene);
  else initAmmoPickups(scene);
  respawnPlayer(true);
  initAirVehicle(scene);
  resetAirVehicleForMatch(player.pos, player.yaw);

  resetHudCaches();
  hitT = 0;
  hurtT = 0;
  dirTimers.fill(0);
  radarPingT = 0;
  ggT = 0;

  uiCb?.onKillfeed([]);
  uiCb?.onStreakCount(0);
  uiCb?.onDeathState(null);
  uiCb?.onModeChanged(mode.id);
  uiCb?.onScreenChange('playing');

  if (hudRefs?.modeNameEl) hudRefs.modeNameEl.textContent = mode.name;
  if (hudRefs?.timerEl) hudRefs.timerEl.textContent = fmtTime(G.matchTime);
  if (hudRefs?.armorWrap) hudRefs.armorWrap.style.display = mode.br ? 'block' : 'none';
  if (hudRefs?.lootPromptEl) hudRefs.lootPromptEl.style.display = 'none';
  if (hudRefs?.stormWarnEl) hudRefs.stormWarnEl.style.display = 'none';
  if (G.mode.gungame) updateGunGameBar();
  syncAmmoAndHealthImperative();
  drawRadar();

  const sub =
    mode.br
      ? 'Loot weapons, attachments, ammo & armor'
      : mode.id === 'dom'
        ? 'Capture and hold the flags'
        : mode.gungame
          ? 'Kill to upgrade your weapon'
          : mode.ffa
            ? 'Every man for himself'
            : `First to ${mode.scoreLimit} kills`;
  G.hud.onCenterMessage(mode.br ? 'DROP IN' : mode.name, sub, mode.br ? 2.8 : 2.4);
  Audio2.spawn();

  if (renderer) renderer.render(scene, camera);
  lockPointer();
}

export function togglePause(force?: boolean): void {
  if (!G.running) return;
  const next = force === undefined ? !G.paused : force;
  if (next === G.paused) return;
  G.paused = next;
  if (G.paused) {
    clearInputState();
    if (document.pointerLockElement) document.exitPointerLock();
    uiCb?.onScreenChange('paused');
  } else {
    uiCb?.onScreenChange('playing');
    lockPointer();
  }
}

export function quitToMenu(): void {
  G.running = false;
  G.paused = false;
  clearInputState();
  if (document.pointerLockElement) document.exitPointerLock();

  disposeAirVehicle();
  cleanupPlayerBody();
  for (const b of G.bots) {
    cleanupBotVisuals(b);
  }
  G.bots = [];
  G.targets = [player];
  for (const pr of G.projectiles) {
    if (FX.group) FX.group.remove(pr.mesh);
  }
  G.projectiles.length = 0;
  FX.clear();
  clearAmmoPickups();
  clearBrLoot();
  G.killfeed = [];
  G.scores = [0, 0];
  modeEnd();

  uiCb?.onDeathState(null);
  uiCb?.onCenterMsg(null);
  uiCb?.onStreakMsg(null);
  uiCb?.onKillfeed([]);
  uiCb?.onScreenChange('menu');
}
