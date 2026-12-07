import { useEffect, useRef, useState } from 'react';
import { Audio2, clamp, RETICLE_STYLES, type ReticleStyle, SETTINGS } from '../game/core';
import { applyQuality, applyToonStyle } from '../game/engine';
import { BR_MAP_ORDER, MAP_ORDER, MAPS } from '../game/maps';
import { DIFFICULTY, MODES } from '../game/state';
import {
  ATTACH,
  attachAllowed,
  buildDef,
  MAX_ATTACH,
  PRIMARIES,
  SECONDARIES,
  WEAPONS,
  type WeaponDef,
} from '../game/weapons';
import { ModeEmblem, WeaponSilhouette } from './WeaponArt';

export interface LoadoutConfig {
  mode: string;
  map: string;
  diff: string;
  primary: string;
  secondary: string;
  atts: string[];
}

interface MainMenuProps {
  loadout: LoadoutConfig;
  onChangeLoadout: (next: LoadoutConfig) => void;
  onDeploy: () => void;
  onOpenHowToPlay: () => void;
  focusGroup: number;
  focusIndex: number;
  gamepadActive: boolean;
}

type LobbyTab = 'play' | 'weapons' | 'settings';
type WeaponSlotTab = 'primary' | 'secondary';

function weaponStats(d: WeaponDef) {
  const eff = d.dmg * (d.pellets ? d.pellets * 0.7 : 1);
  const dmg = clamp(Math.pow(eff / 118, 0.6) * 100, 6, 100);
  const rate = clamp((d.rpm * (d.burst ? 0.55 : 1)) / 9.5, 6, 100);
  const rng = clamp(Math.pow(d.range / 200, 0.6) * 100, 8, 100);
  return { dmg: Math.round(dmg), rate: Math.round(rate), rng: Math.round(rng) };
}

function modeSummaryMeta(id: string): string {
  const m = MODES[id];
  if (!m) return '';
  if (m.br) return `${m.bots + 1} Players · Drop In`;
  if (m.gungame) return `${m.bots + 1} Players · 10-Gun Ladder`;
  if (m.survival) return `3 Lives · Wave Survival`;
  if (m.ffa) return `${m.bots + 1} Combatants · ${m.scoreLimit} Kills`;
  return `6v6 · First to ${m.scoreLimit}`;
}

const MODE_IDS = Object.keys(MODES);
const DIFF_IDS = Object.keys(DIFFICULTY);
const ATT_IDS = Object.keys(ATTACH);

function ReticleIcon({ style, color }: { style: ReticleStyle; color: string }) {
  return (
    <svg viewBox="0 0 28 28" className="h-5 w-5 shrink-0" aria-hidden="true">
      {(style === 'cross' || style === 'crossdot') && (
        <>
          <line x1="14" y1="3" x2="14" y2="9" stroke={color} strokeWidth="2" strokeLinecap="square" />
          <line x1="14" y1="19" x2="14" y2="25" stroke={color} strokeWidth="2" strokeLinecap="square" />
          <line x1="3" y1="14" x2="9" y2="14" stroke={color} strokeWidth="2" strokeLinecap="square" />
          <line x1="19" y1="14" x2="25" y2="14" stroke={color} strokeWidth="2" strokeLinecap="square" />
        </>
      )}
      {style === 'circle' && <circle cx="14" cy="14" r="8.5" fill="none" stroke={color} strokeWidth="1.9" />}
      {(style === 'dot' || style === 'crossdot' || style === 'circle') && (
        <circle cx="14" cy="14" r={style === 'dot' ? 2.8 : 1.7} fill={color} />
      )}
      {style === 'chevron' && (
        <>
          <polyline
            points="7,19 14,10 21,19"
            fill="none"
            stroke={color}
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line x1="14" y1="18" x2="14" y2="24" stroke={color} strokeWidth="1.4" opacity="0.7" />
        </>
      )}
    </svg>
  );
}

export function MainMenu({
  loadout,
  onChangeLoadout,
  onDeploy,
  onOpenHowToPlay,
  focusGroup,
  focusIndex,
  gamepadActive,
}: MainMenuProps) {
  const [activeTab, setActiveTab] = useState<LobbyTab>('play');
  const [weaponSlot, setWeaponSlot] = useState<WeaponSlotTab>('primary');

  const [sens, setSens] = useState(SETTINGS.sens);
  const [fov, setFov] = useState(SETTINGS.fov);
  const [volume, setVolume] = useState(SETTINGS.volume);
  const [quality, setQuality] = useState(SETTINGS.quality);
  const [crosshair, setCrosshair] = useState(SETTINGS.crosshair);
  const [hipReticle, setHipReticle] = useState<ReticleStyle>(SETTINGS.hipReticle);
  const [adsReticle, setAdsReticle] = useState<ReticleStyle>(SETTINGS.adsReticle);
  const [invert, setInvert] = useState(SETTINGS.invert);
  const [aimAssist, setAimAssist] = useState(SETTINGS.aimAssist);
  const [weaponDistance, setWeaponDistance] = useState(SETTINGS.weaponDistance);
  const [toonStyle, setToonStyle] = useState(SETTINGS.toonStyle);

  const focusedRef = useRef<HTMLElement | null>(null);
  const modeStripRef = useRef<HTMLDivElement | null>(null);
  const mapStripRef = useRef<HTMLDivElement | null>(null);
  const weaponStripRef = useRef<HTMLDivElement | null>(null);

  const scrollStrip = (el: HTMLDivElement | null, delta: number) => {
    if (el) el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleHorizontalWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.currentTarget.scrollLeft += e.deltaY;
    }
  };

  // Keep gamepad D-pad navigation synced with the active lobby tab & weapon slot
  useEffect(() => {
    if (!gamepadActive) return;
    if (focusGroup >= 3 && focusGroup <= 5) {
      setActiveTab('weapons');
      setWeaponSlot(focusGroup === 5 ? 'secondary' : 'primary');
    } else {
      setActiveTab('play');
    }
  }, [focusGroup, gamepadActive]);

  useEffect(() => {
    if (gamepadActive && focusedRef.current) {
      focusedRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
    }
  }, [focusGroup, focusIndex, gamepadActive, activeTab, weaponSlot]);

  const isBr = loadout.mode === 'br';
  const mapList = isBr ? BR_MAP_ORDER : MAP_ORDER;
  const activeMode = MODES[loadout.mode] || MODES.tdm;
  const activeMap = MAPS[loadout.map] || MAPS[mapList[0]];
  const activeDiff = DIFFICULTY[loadout.diff] || DIFFICULTY.regular;

  const primaryDef = buildDef(loadout.primary, loadout.atts);
  const secondaryDef = WEAPONS[loadout.secondary] || WEAPONS.pistol;

  const inspectedWeaponId = weaponSlot === 'primary' ? loadout.primary : loadout.secondary;
  const inspectedDef = weaponSlot === 'primary' ? primaryDef : secondaryDef;
  const inspectedStats = weaponStats(inspectedDef);

  const setField = <K extends keyof LoadoutConfig>(k: K, v: LoadoutConfig[K]) => {
    if (k === 'mode') {
      const nextMode = v as string;
      const wantBr = nextMode === 'br';
      const curIsBr = !!MAPS[loadout.map]?.br;
      const nextMap = wantBr && !curIsBr ? BR_MAP_ORDER[0] : !wantBr && curIsBr ? MAP_ORDER[0] : loadout.map;
      onChangeLoadout({ ...loadout, mode: nextMode, map: nextMap });
    } else if (k === 'primary') {
      const nextPrimary = v as string;
      const filteredAtts = loadout.atts.filter((a) => attachAllowed(nextPrimary, a));
      onChangeLoadout({ ...loadout, primary: nextPrimary, atts: filteredAtts });
    } else {
      onChangeLoadout({ ...loadout, [k]: v });
    }
  };

  const toggleAttachment = (attId: string) => {
    if (!attachAllowed(loadout.primary, attId)) return;
    const has = loadout.atts.includes(attId);
    if (has) {
      onChangeLoadout({ ...loadout, atts: loadout.atts.filter((a) => a !== attId) });
    } else if (loadout.atts.length < MAX_ATTACH) {
      onChangeLoadout({ ...loadout, atts: [...loadout.atts, attId] });
    }
  };

  const focusClass = (isFocused: boolean) =>
    gamepadActive && isFocused ? 'outline-2 outline-slate-200 outline-offset-2' : '';

  const activeAttNames = loadout.atts.map((id) => ATTACH[id]?.name).filter(Boolean);

  return (
    <div className="fixed inset-0 z-20 flex flex-col overflow-hidden select-none">
      {/* Background tactical artwork */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: `url('/assets/aistudio/image_e7d99f06.png')` }}
      />
      {/* Layered dark silver atmospheric scrim */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#05070b]/96 via-[#080c13]/58 to-[#05080d]/88" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#05070b]/65 via-transparent to-[#05070b]/65" />

      {/* ====================================================================
          TOP NAVIGATION BAR (MW3 Lobby Header Strip)
         ==================================================================== */}
      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-slate-200/12 bg-[#070a10]/72 px-4 py-2.5 backdrop-blur-md sm:px-7">
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-sm font-black tracking-[4px] text-white sm:text-base whitespace-nowrap">
            OPERATION <span className="silver-text-metallic">BLACKOUT</span>
          </span>
        </div>

        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Lobby navigation">
          {(
            [
              { id: 'play', label: 'PLAY' },
              { id: 'weapons', label: 'WEAPONS' },
              { id: 'settings', label: 'SETTINGS' },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`cursor-pointer rounded-sm px-4 py-1.5 text-xs font-extrabold tracking-[2.5px] whitespace-nowrap shrink-0 transition-all duration-150 sm:px-5 ${
                  active
                    ? 'bg-slate-100 text-[#070a10] shadow-[0_0_20px_rgba(226,232,240,0.28)]'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenHowToPlay}
            className="silver-glass-btn-secondary cursor-pointer rounded-sm px-3.5 py-1.5 text-[11px] font-bold tracking-[2px] whitespace-nowrap shrink-0"
          >
            HOW TO PLAY
          </button>
        </div>
      </header>

      {/* ====================================================================
          TAB 1: PLAY LOBBY (MW3 Style — Top Wing Panels + Open Stage + Bottom Dock)
         ==================================================================== */}
      {activeTab === 'play' && (
        <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 py-3 sm:px-7 sm:py-4">
          {/* Upper Wing Row: Left Combat Briefing + Right Active Loadout Summary */}
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            {/* Top-Left Briefing & Bot Level Selector (mirrors MW3 top-left panel) */}
            <section className="silver-glass-panel w-full rounded-md p-3.5 md:w-[320px] lg:w-[350px]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/12 pb-2">
                <h2 className="text-[11px] font-extrabold tracking-[2.5px] text-slate-200">COMBAT BRIEFING</h2>
                <span className="tabular-nums text-[10px] font-semibold tracking-wider text-slate-400">
                  {activeMap.name} · {activeMap.size}m
                </span>
              </div>
              <p className="mt-2 text-[11.5px] leading-snug text-slate-300 line-clamp-2">{activeMode.desc}</p>

              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold tracking-[2px] text-slate-400">
                  <span>BOT DIFFICULTY</span>
                  <span className="tabular-nums text-slate-200">LV {activeDiff.level}</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIFF_IDS.map((id, i) => {
                    const d = DIFFICULTY[id];
                    const selected = loadout.diff === id;
                    const focused = focusGroup === 2 && focusIndex === i;
                    return (
                      <button
                        key={id}
                        type="button"
                        ref={focused ? (el) => { focusedRef.current = el; } : undefined}
                        onClick={() => setField('diff', id)}
                        title={d.desc}
                        className={`cursor-pointer rounded-sm px-1.5 py-1.5 text-center text-[10px] font-extrabold tracking-wider whitespace-nowrap ${
                          selected ? 'silver-glass-card-active text-white' : 'silver-glass-card text-slate-300'
                        } ${focusClass(focused)}`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Top-Right Active Loadout Summary (mirrors MW3 right-side squad/loadout panel) */}
            <section className="silver-glass-panel w-full rounded-md p-3.5 md:w-[320px] lg:w-[350px]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/12 pb-2">
                <h2 className="text-[11px] font-extrabold tracking-[2.5px] text-slate-200">ACTIVE LOADOUT</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('weapons')}
                  className="cursor-pointer text-[10px] font-bold tracking-[1.5px] text-slate-200 hover:text-white underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  EDIT WEAPONS
                </button>
              </div>

              {isBr ? (
                <div className="mt-2.5 space-y-1.5">
                  <div className="text-xs font-bold tracking-wider text-white">BATTLE ROYALE DROP KIT</div>
                  <p className="text-[11px] leading-snug text-slate-300">
                    Parachute drop from 115m with M9 Sidewinder and 1 Frag. Scavenge ground crates and eliminations.
                  </p>
                </div>
              ) : (
                <div className="mt-2.5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setWeaponSlot('primary');
                      setActiveTab('weapons');
                    }}
                    className="silver-glass-card flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-bold tracking-[2px] text-slate-400">PRIMARY</div>
                      <div className="truncate text-xs font-extrabold tracking-wider text-white">{primaryDef.name}</div>
                      <div className="truncate text-[10px] text-slate-300">
                        {activeAttNames.length > 0 ? activeAttNames.join(' · ') : 'No attachments equipped'}
                      </div>
                    </div>
                    <WeaponSilhouette weaponId={loadout.primary} className="h-8 w-20 shrink-0 text-slate-200" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWeaponSlot('secondary');
                      setActiveTab('weapons');
                    }}
                    className="silver-glass-card flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-1.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[9.5px] font-bold tracking-[2px] text-slate-400">SECONDARY</div>
                      <div className="truncate text-xs font-bold tracking-wider text-slate-100">{secondaryDef.name}</div>
                    </div>
                    <WeaponSilhouette weaponId={loadout.secondary} className="h-6 w-16 shrink-0 text-slate-300" />
                  </button>
                </div>
              )}
            </section>
          </div>

          {/* Bottom Dock: Left DEPLOY Card + Right Horizontal Maps & Game Modes Strips */}
          <div className="mt-auto flex flex-col gap-3 pt-3">
            {/* Compact Map Selector Strip above the Playlist Dock */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-3 px-0.5">
                <span className="text-[10.5px] font-extrabold tracking-[2.5px] text-slate-300">
                  {isBr ? 'BATTLE ROYALE ZONES' : 'ARENAS'} ({mapList.length})
                </span>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="hidden truncate text-[11px] text-slate-400 sm:block">{activeMap.desc}</span>
                  <button
                    type="button"
                    onClick={() => scrollStrip(mapStripRef.current, -260)}
                    className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                    aria-label="Scroll arenas left"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollStrip(mapStripRef.current, 260)}
                    className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                    aria-label="Scroll arenas right"
                  >
                    ›
                  </button>
                </div>
              </div>
              <div
                ref={mapStripRef}
                onWheel={handleHorizontalWheel}
                className="flex gap-2 overflow-x-auto pb-1"
              >
                {mapList.map((id, i) => {
                  const mp = MAPS[id];
                  const selected = loadout.map === id;
                  const focused = focusGroup === 1 && focusIndex === i;
                  return (
                    <button
                      key={id}
                      type="button"
                      ref={focused ? (el) => { focusedRef.current = el; } : undefined}
                      onClick={() => setField('map', id)}
                      className={`min-w-[138px] shrink-0 cursor-pointer rounded-sm px-3 py-2 text-left ${
                        selected ? 'silver-glass-card-active' : 'silver-glass-card'
                      } ${focusClass(focused)}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold tracking-wider text-white whitespace-nowrap">
                          {mp.name}
                        </span>
                        <span className="tabular-nums text-[10px] font-semibold text-slate-300">{mp.size}m</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Playlist Dock (Matches MW3 bottom-left PLAY box + horizontal Game Modes row) */}
            <div className="flex flex-col gap-3 md:flex-row md:items-stretch">
              {/* Primary DEPLOY Launch Card (Left Anchor) */}
              <button
                type="button"
                ref={focusGroup >= 6 ? (el) => { focusedRef.current = el; } : undefined}
                onClick={onDeploy}
                className={`silver-glass-btn-primary flex min-h-[116px] w-full shrink-0 cursor-pointer flex-col justify-between rounded-md p-4 text-left active:scale-[0.99] md:w-[228px] ${focusClass(
                  focusGroup >= 6
                )}`}
              >
                <div>
                  <div className="text-[10px] font-black tracking-[2.5px] text-[#0b111b]/75">READY TO DEPLOY</div>
                  <div className="mt-1 text-xl font-black tracking-[2px] text-[#070a10] leading-tight">
                    ▶ DEPLOY
                  </div>
                </div>
                <div className="mt-3 border-t border-[#070a10]/15 pt-2 text-[10.5px] font-bold tracking-wider text-[#070a10]/85">
                  {activeMode.name} · {activeMap.name}
                </div>
              </button>

              {/* Horizontal Game Modes Strip (MW3 LISTAS DE JOGOS) */}
              <div className="min-w-0 flex-1 flex flex-col justify-end">
                <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
                  <span className="text-[10.5px] font-extrabold tracking-[2.5px] text-slate-300">
                    GAME MODES ({MODE_IDS.length})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="hidden text-[10.5px] text-slate-400 sm:inline">Select playlist</span>
                    <button
                      type="button"
                      onClick={() => scrollStrip(modeStripRef.current, -280)}
                      className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                      aria-label="Scroll modes left"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollStrip(modeStripRef.current, 280)}
                      className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                      aria-label="Scroll modes right"
                    >
                      ›
                    </button>
                  </div>
                </div>
                <div
                  ref={modeStripRef}
                  onWheel={handleHorizontalWheel}
                  className="flex gap-2.5 overflow-x-auto pb-1"
                >
                  {MODE_IDS.map((id, i) => {
                    const m = MODES[id];
                    const selected = loadout.mode === id;
                    const focused = focusGroup === 0 && focusIndex === i;
                    return (
                      <button
                        key={id}
                        type="button"
                        ref={focused ? (el) => { focusedRef.current = el; } : undefined}
                        onClick={() => setField('mode', id)}
                        className={`relative flex h-[116px] w-[176px] shrink-0 cursor-pointer flex-col justify-between overflow-hidden rounded-md p-3 text-left ${
                          selected ? 'silver-glass-card-active' : 'silver-glass-card'
                        } ${focusClass(focused)}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[10px] font-bold tracking-[2px] text-slate-400">
                            {m.br ? 'DROP IN' : m.ffa ? 'SOLO' : 'SQUAD'}
                          </span>
                          <ModeEmblem
                            modeId={id}
                            className={`h-7 w-7 shrink-0 ${selected ? 'text-white' : 'text-slate-300/75'}`}
                          />
                        </div>
                        <div>
                          <div className="text-xs font-black tracking-wider text-white leading-tight">{m.name}</div>
                          <div className="mt-1 text-[10px] text-slate-300 whitespace-nowrap truncate">
                            {modeSummaryMeta(id)}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </main>
      )}

      {/* ====================================================================
          TAB 2: WEAPONS LOADOUT (MW3 Gunsmith / Armamento Arrangement)
         ==================================================================== */}
      {activeTab === 'weapons' && (
        <main className="relative z-10 flex min-h-0 flex-1 flex-col justify-between gap-2.5 overflow-y-auto px-4 py-3 sm:px-7 sm:py-4">
          {/* Upper Row: Equipped Slot Cards (Left) + Gunsmith Attachments (Right) */}
          <div className="flex flex-col gap-2.5 md:flex-row md:items-start md:justify-between">
            {/* Slot Switcher */}
            <div className="flex flex-col gap-1.5 md:w-[310px] lg:w-[340px]">
              <div className="text-[10.5px] font-extrabold tracking-[2.5px] text-slate-300">LOADOUT SLOTS</div>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
                <button
                  type="button"
                  onClick={() => setWeaponSlot('primary')}
                  className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-md p-2.5 text-left ${
                    weaponSlot === 'primary' ? 'silver-glass-card-active' : 'silver-glass-card'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-bold tracking-[2px] text-slate-400">
                      PRIMARY · {loadout.atts.length}/{MAX_ATTACH} ATTS
                    </div>
                    <div className="truncate text-sm font-black tracking-wider text-white">{primaryDef.name}</div>
                    <div className="text-[10px] text-slate-400">{primaryDef.cls}</div>
                  </div>
                  <WeaponSilhouette weaponId={loadout.primary} className="h-8 w-16 shrink-0 text-slate-100" />
                </button>

                <button
                  type="button"
                  onClick={() => setWeaponSlot('secondary')}
                  className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-md p-2.5 text-left ${
                    weaponSlot === 'secondary' ? 'silver-glass-card-active' : 'silver-glass-card'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[9.5px] font-bold tracking-[2px] text-slate-400">SECONDARY</div>
                    <div className="truncate text-sm font-black tracking-wider text-white">{secondaryDef.name}</div>
                    <div className="text-[10px] text-slate-400">{secondaryDef.cls}</div>
                  </div>
                  <WeaponSilhouette weaponId={loadout.secondary} className="h-6 w-14 shrink-0 text-slate-200" />
                </button>
              </div>
            </div>

            {/* Gunsmith Attachments Panel (Applies to Primary Weapon) */}
            <section className="silver-glass-panel w-full rounded-md p-3 md:w-[410px] lg:w-[460px]">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/12 pb-1.5">
                <h2 className="text-[11px] font-extrabold tracking-[2.5px] text-slate-200">
                  PRIMARY ATTACHMENTS ({loadout.atts.length}/{MAX_ATTACH})
                </h2>
                <span className="text-[10px] text-slate-400">{WEAPONS[loadout.primary]?.name}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {ATT_IDS.map((id) => {
                  const a = ATTACH[id];
                  const allowed = attachAllowed(loadout.primary, id);
                  const on = loadout.atts.includes(id);
                  const allowedList = ATT_IDS.filter((x) => attachAllowed(loadout.primary, x));
                  const allowedIdx = allowedList.indexOf(id);
                  const focused = allowed && focusGroup === 4 && focusIndex === allowedIdx;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!allowed}
                      ref={focused ? (el) => { focusedRef.current = el; } : undefined}
                      onClick={() => toggleAttachment(id)}
                      className={`rounded-sm p-2 text-left ${
                        !allowed
                          ? 'silver-glass-card cursor-not-allowed opacity-35'
                          : on
                            ? 'silver-glass-card-active cursor-pointer'
                            : 'silver-glass-card cursor-pointer'
                      } ${focusClass(focused)}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold tracking-wider text-white">{a.name}</span>
                        {on && <span className="text-[9px] font-black tracking-wider text-slate-100">EQUIPPED</span>}
                      </div>
                      <p className="mt-0.5 text-[10px] leading-snug text-slate-400">
                        {allowed ? a.desc : 'Incompatible with weapon'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Center Weapon Showcase & Live Ballistic Stats */}
          <section className="silver-glass-panel flex flex-col justify-between gap-3 rounded-lg p-3.5 sm:flex-row sm:items-center sm:p-4">
            <div className="flex flex-1 flex-col items-center justify-center sm:items-start">
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-[2.5px] text-slate-400">
                <span>{weaponSlot === 'primary' ? 'PRIMARY WEAPON' : 'SECONDARY SIDEARM'}</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-200">{inspectedDef.cls}</span>
                {inspectedDef.scope && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-300">MAGNIFIED OPTIC</span>
                  </>
                )}
              </div>
              <h2 className="silver-text-metallic mt-0.5 text-xl font-black tracking-[3px] sm:text-2xl">
                {inspectedDef.name}
              </h2>
              <div className="my-1 flex w-full max-w-[340px] items-center justify-center">
                <WeaponSilhouette
                  weaponId={inspectedWeaponId}
                  className="h-16 w-full text-slate-100 drop-shadow-[0_10px_24px_rgba(226,232,240,0.16)] sm:h-20"
                />
              </div>
              {isBr && (
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
                  <span>Battle Royale drops with M9 Sidewinder; weapons are looted in-match.</span>
                  <button
                    type="button"
                    onClick={() => setField('mode', 'tdm')}
                    className="cursor-pointer font-bold text-white underline underline-offset-4 hover:text-slate-200"
                  >
                    Switch to Team Deathmatch
                  </button>
                </div>
              )}
            </div>

            {/* Live Ballistics Telemetry */}
            <div className="w-full shrink-0 space-y-2 sm:w-[250px]">
              <div className="flex items-center justify-between border-b border-slate-200/12 pb-1 text-[10px] font-bold tracking-[2px] text-slate-300">
                <span>BALLISTICS</span>
                <span className="tabular-nums text-slate-400">
                  MAG {inspectedDef.mag} · RLD {inspectedDef.reload.toFixed(1)}s
                </span>
              </div>
              {[
                { label: 'Damage', val: inspectedStats.dmg },
                { label: 'Fire Rate', val: inspectedStats.rate },
                { label: 'Effective Range', val: inspectedStats.rng },
              ].map((stat) => (
                <div key={stat.label} className="space-y-0.5">
                  <div className="flex justify-between text-[10.5px] text-slate-300">
                    <span>{stat.label}</span>
                    <span className="tabular-nums font-bold text-white">{stat.val}</span>
                  </div>
                  <div className="silver-bar-track h-1.5 w-full overflow-hidden rounded-sm">
                    <div className="silver-bar-fill h-full transition-all duration-200" style={{ width: `${stat.val}%` }} />
                  </div>
                </div>
              ))}
              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={onDeploy}
                  className="silver-glass-btn-primary w-full cursor-pointer rounded-sm py-1.5 text-xs font-black tracking-[2px]"
                >
                  ▶ DEPLOY WITH LOADOUT
                </button>
              </div>
            </div>
          </section>

          {/* Bottom Horizontal Weapon Carousel Strip (MW3 Weapon Rack) */}
          <div className="flex flex-col gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-3">
                <span className="text-[10.5px] font-extrabold tracking-[2.5px] text-slate-300">
                  {weaponSlot === 'primary'
                    ? `SELECT PRIMARY (${PRIMARIES.length})`
                    : `SELECT SECONDARY (${SECONDARIES.length})`}
                </span>
                <div className="flex items-center gap-1 rounded-sm bg-black/40 p-0.5 border border-slate-200/15">
                  <button
                    type="button"
                    onClick={() => setWeaponSlot('primary')}
                    className={`cursor-pointer rounded-sm px-2.5 py-0.5 text-[10px] font-bold tracking-wider whitespace-nowrap ${
                      weaponSlot === 'primary' ? 'bg-slate-200 text-[#070a10]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    PRIMARY
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeaponSlot('secondary')}
                    className={`cursor-pointer rounded-sm px-2.5 py-0.5 text-[10px] font-bold tracking-wider whitespace-nowrap ${
                      weaponSlot === 'secondary' ? 'bg-slate-200 text-[#070a10]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    SECONDARY
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollStrip(weaponStripRef.current, -320)}
                  className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                  aria-label="Scroll weapons left"
                >
                  ‹
                </button>
                <button
                  type="button"
                  onClick={() => scrollStrip(weaponStripRef.current, 320)}
                  className="silver-glass-card cursor-pointer rounded-sm px-2 py-0.5 text-xs font-bold text-slate-200"
                  aria-label="Scroll weapons right"
                >
                  ›
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('play')}
                  className="ml-1 cursor-pointer text-[10.5px] font-bold tracking-wider text-slate-300 hover:text-white whitespace-nowrap"
                >
                  ← BACK TO LOBBY
                </button>
              </div>
            </div>

            <div
              ref={weaponStripRef}
              onWheel={handleHorizontalWheel}
              className="flex gap-2.5 overflow-x-auto pb-1.5"
            >
              {(weaponSlot === 'primary' ? PRIMARIES : SECONDARIES).map((id, i) => {
                const w = WEAPONS[id];
                const selected = weaponSlot === 'primary' ? loadout.primary === id : loadout.secondary === id;
                const focused =
                  weaponSlot === 'primary'
                    ? focusGroup === 3 && focusIndex === i
                    : focusGroup === 5 && focusIndex === i;
                return (
                  <button
                    key={id}
                    type="button"
                    ref={focused ? (el) => { focusedRef.current = el; } : undefined}
                    onClick={() => setField(weaponSlot, id)}
                    className={`flex h-[100px] w-[172px] shrink-0 cursor-pointer flex-col justify-between rounded-md p-2.5 text-left ${
                      selected ? 'silver-glass-card-active' : 'silver-glass-card'
                    } ${focusClass(focused)}`}
                  >
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold tracking-wider text-slate-400">
                      <span className="truncate">{w.cls}</span>
                      <span className="tabular-nums text-slate-300">{w.mag}</span>
                    </div>
                    <div className="flex items-center justify-center py-0.5">
                      <WeaponSilhouette
                        weaponId={id}
                        className={`h-8 w-full ${selected ? 'text-white' : 'text-slate-300/85'}`}
                      />
                    </div>
                    <div className="truncate text-xs font-black tracking-wider text-white">{w.name}</div>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      )}

      {/* ====================================================================
          TAB 3: SETTINGS
         ==================================================================== */}
      {activeTab === 'settings' && (
        <main className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-4 sm:px-7">
          <div className="silver-glass-panel max-h-full w-full max-w-[920px] overflow-y-auto rounded-lg p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200/12 pb-3">
              <div>
                <h2 className="silver-text-metallic text-lg font-black tracking-[3px]">TACTICAL SETTINGS</h2>
                <p className="text-[11px] text-slate-400">Controls, optics, camera distance &amp; render quality</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('play')}
                  className="silver-glass-btn-secondary cursor-pointer rounded-sm px-4 py-2 text-xs font-bold tracking-[2px] whitespace-nowrap"
                >
                  BACK TO LOBBY
                </button>
                <button
                  type="button"
                  onClick={onDeploy}
                  className="silver-glass-btn-primary cursor-pointer rounded-sm px-5 py-2 text-xs font-black tracking-[2px] whitespace-nowrap"
                >
                  ▶ DEPLOY
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>SENSITIVITY</span>
                  <span className="tabular-nums text-white">{sens.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.2}
                  max={3}
                  step={0.05}
                  value={sens}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setSens(v);
                    SETTINGS.sens = v;
                  }}
                  className="w-full accent-slate-200"
                />
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>FIELD OF VIEW</span>
                  <span className="tabular-nums text-white">{fov}°</span>
                </label>
                <input
                  type="range"
                  min={70}
                  max={110}
                  step={1}
                  value={fov}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setFov(v);
                    SETTINGS.fov = v;
                  }}
                  className="w-full accent-slate-200"
                />
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>VOLUME</span>
                  <span className="tabular-nums text-white">{Math.round(volume * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setVolume(v);
                    SETTINGS.volume = v;
                    Audio2.setVolume(v);
                  }}
                  className="w-full accent-slate-200"
                />
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 block text-[11px] tracking-[2px] text-slate-400">RESOLUTION</label>
                <select
                  value={quality}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setQuality(v);
                    SETTINGS.quality = v;
                    applyQuality();
                  }}
                  className="w-full rounded border border-slate-300/20 bg-[#0d121a] p-1.5 text-sm text-slate-100"
                >
                  <option value={0}>Ultra-Fast (Performance)</option>
                  <option value={1}>Native Fast (Balanced)</option>
                  <option value={2}>Sharp (High Quality)</option>
                </select>
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>WEAPON DISTANCE</span>
                  <span className="tabular-nums text-white">{Math.round(weaponDistance * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0.7}
                  max={1.3}
                  step={0.05}
                  value={weaponDistance}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    setWeaponDistance(v);
                    SETTINGS.weaponDistance = v;
                  }}
                  className="w-full accent-slate-200"
                />
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 block text-[11px] tracking-[2px] text-slate-400">CROSSHAIR COLOR</label>
                <select
                  value={crosshair}
                  onChange={(e) => {
                    setCrosshair(e.target.value);
                    SETTINGS.crosshair = e.target.value;
                  }}
                  className="w-full rounded border border-slate-300/20 bg-[#0d121a] p-1.5 text-sm text-slate-100"
                >
                  <option value="#ffffff">White (Default)</option>
                  <option value="#cbd5e1">Silver</option>
                  <option value="#ffd24a">Gold</option>
                  <option value="#ff5a48">Red</option>
                  <option value="#38b4ff">Blue</option>
                </select>
              </div>

              <div className="silver-glass-tile flex flex-col justify-center gap-2 rounded-md p-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={invert}
                    onChange={(e) => {
                      setInvert(e.target.checked);
                      SETTINGS.invert = e.target.checked;
                    }}
                    className="h-4 w-4 accent-slate-200"
                  />
                  Invert Y
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={aimAssist}
                    onChange={(e) => {
                      setAimAssist(e.target.checked);
                      SETTINGS.aimAssist = e.target.checked;
                    }}
                    className="h-4 w-4 accent-slate-200"
                  />
                  Gamepad aim assist
                </label>
                <label className="flex cursor-pointer items-center gap-2 text-xs text-amber-200 font-bold">
                  <input
                    type="checkbox"
                    checked={toonStyle}
                    onChange={(e) => {
                      setToonStyle(e.target.checked);
                      SETTINGS.toonStyle = e.target.checked;
                      applyToonStyle();
                    }}
                    className="h-4 w-4 accent-amber-400"
                  />
                  Toon / Cel-Shaded Style (dark edges & vivid colors)
                </label>
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex items-center justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>HIP-FIRE RETICLE</span>
                  <ReticleIcon style={hipReticle} color={crosshair} />
                </label>
                <select
                  value={hipReticle}
                  onChange={(e) => {
                    const v = e.target.value as ReticleStyle;
                    setHipReticle(v);
                    SETTINGS.hipReticle = v;
                  }}
                  className="w-full rounded border border-slate-300/20 bg-[#0d121a] p-1.5 text-sm text-slate-100"
                >
                  {RETICLE_STYLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} - {r.desc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="silver-glass-tile rounded-md p-3">
                <label className="mb-1.5 flex items-center justify-between text-[11px] tracking-[2px] text-slate-400">
                  <span>ADS RETICLE</span>
                  <ReticleIcon style={adsReticle} color={crosshair} />
                </label>
                <select
                  value={adsReticle}
                  onChange={(e) => {
                    const v = e.target.value as ReticleStyle;
                    setAdsReticle(v);
                    SETTINGS.adsReticle = v;
                  }}
                  className="w-full rounded border border-slate-300/20 bg-[#0d121a] p-1.5 text-sm text-slate-100"
                >
                  {RETICLE_STYLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label} - {r.desc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
