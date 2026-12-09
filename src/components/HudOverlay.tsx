import { useEffect, useRef } from 'react';
import { attachHudRefs, type CenterMessageState, type DeathOverlayState } from '../game/engine';
import type { KillfeedItem } from '../game/state';
import { TEAM } from '../game/core';
import { Minimap } from './Minimap';

interface HudOverlayProps {
  visible: boolean;
  modeId: string;
  killfeed: KillfeedItem[];
  centerMsg: CenterMessageState | null;
  streakMsg: string | null;
  deathState: DeathOverlayState | null;
  streakCount: number;
}

const STREAK_DEFS = [
  { need: 3, label: 'UAV', desc: '3 kills' },
  { need: 5, label: 'PREDATOR', desc: '5 kills' },
  { need: 7, label: 'NUKE', desc: '7 kills' },
];

export function HudOverlay({
  visible,
  modeId,
  killfeed,
  centerMsg,
  streakMsg,
  deathState,
  streakCount,
}: HudOverlayProps) {
  const crossWrapRef = useRef<HTMLDivElement | null>(null);
  const crossLine0 = useRef<HTMLDivElement | null>(null);
  const crossLine1 = useRef<HTMLDivElement | null>(null);
  const crossLine2 = useRef<HTMLDivElement | null>(null);
  const crossLine3 = useRef<HTMLDivElement | null>(null);
  const crossDotRef = useRef<HTMLDivElement | null>(null);
  const crossCircleRef = useRef<HTMLDivElement | null>(null);
  const crossChevronRef = useRef<SVGSVGElement | null>(null);
  const crossChevronStrokeRef = useRef<SVGPolylineElement | null>(null);
  const crossChevronStemRef = useRef<SVGLineElement | null>(null);

  const scopeCrossGroupRef = useRef<SVGGElement | null>(null);
  const scopeFineHairGroupRef = useRef<SVGGElement | null>(null);
  const scopeDotRef = useRef<SVGCircleElement | null>(null);
  const scopeCircleGroupRef = useRef<SVGGElement | null>(null);
  const scopeCircleRingRef = useRef<SVGCircleElement | null>(null);
  const scopeCircleTicksRef = useRef<SVGGElement | null>(null);
  const scopeCircleDotRef = useRef<SVGCircleElement | null>(null);
  const scopeChevronGroupRef = useRef<SVGGElement | null>(null);
  const scopeChevronPathRef = useRef<SVGPolylineElement | null>(null);

  const hitWrapRef = useRef<HTMLDivElement | null>(null);
  const hitLine0 = useRef<HTMLDivElement | null>(null);
  const hitLine1 = useRef<HTMLDivElement | null>(null);
  const hitLine2 = useRef<HTMLDivElement | null>(null);
  const hitLine3 = useRef<HTMLDivElement | null>(null);

  const hurtRef = useRef<HTMLDivElement | null>(null);
  const dirArrow0 = useRef<HTMLDivElement | null>(null);
  const dirArrow1 = useRef<HTMLDivElement | null>(null);
  const dirArrow2 = useRef<HTMLDivElement | null>(null);
  const dirArrow3 = useRef<HTMLDivElement | null>(null);

  const healthNumRef = useRef<HTMLDivElement | null>(null);
  const healthFillRef = useRef<HTMLDivElement | null>(null);
  const ammoMagRef = useRef<HTMLSpanElement | null>(null);
  const ammoResRef = useRef<HTMLSpanElement | null>(null);
  const weaponNameRef = useRef<HTMLDivElement | null>(null);
  const weaponClassRef = useRef<HTMLDivElement | null>(null);
  const reloadWrapRef = useRef<HTMLDivElement | null>(null);
  const reloadBarRef = useRef<HTMLDivElement | null>(null);
  const grenadesRef = useRef<HTMLElement | null>(null);

  const scoreBlueRef = useRef<HTMLDivElement | null>(null);
  const scoreRedRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<HTMLDivElement | null>(null);
  const modeNameRef = useRef<HTMLDivElement | null>(null);

  const shieldRef = useRef<HTMLDivElement | null>(null);
  const slideRef = useRef<HTMLDivElement | null>(null);
  const parachuteRef = useRef<HTMLDivElement | null>(null);
  const dropAltRef = useRef<HTMLDivElement | null>(null);
  const scopeRef = useRef<HTMLDivElement | null>(null);
  const scopeCircleRef = useRef<HTMLDivElement | null>(null);
  const uavRef = useRef<HTMLDivElement | null>(null);
  const padBadgeRef = useRef<HTMLDivElement | null>(null);
  const respawnTimerRef = useRef<HTMLDivElement | null>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const domChip0 = useRef<HTMLDivElement | null>(null);
  const domChip1 = useRef<HTMLDivElement | null>(null);
  const domChip2 = useRef<HTMLDivElement | null>(null);
  const flagLabel0 = useRef<HTMLDivElement | null>(null);
  const flagLabel1 = useRef<HTMLDivElement | null>(null);
  const flagLabel2 = useRef<HTMLDivElement | null>(null);
  const gunGameBarRef = useRef<HTMLDivElement | null>(null);
  const armorWrapRef = useRef<HTMLDivElement | null>(null);
  const armorNumRef = useRef<HTMLDivElement | null>(null);
  const armorFillRef = useRef<HTMLDivElement | null>(null);
  const attChipsRef = useRef<HTMLDivElement | null>(null);
  const brAliveRef = useRef<HTMLDivElement | null>(null);
  const brZoneRef = useRef<HTMLDivElement | null>(null);
  const brKillsRef = useRef<HTMLDivElement | null>(null);
  const stormWarnRef = useRef<HTMLDivElement | null>(null);
  const lootPromptRef = useRef<HTMLDivElement | null>(null);
  const lootTitleRef = useRef<HTMLDivElement | null>(null);
  const lootSubRef = useRef<HTMLDivElement | null>(null);
  const lootBadgeRef = useRef<HTMLSpanElement | null>(null);

  const dragLeftRef = useRef<HTMLDivElement | null>(null);
  const dragRightRef = useRef<HTMLDivElement | null>(null);
  const dragTopRef = useRef<HTMLDivElement | null>(null);
  const dragBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    attachHudRefs({
      crossWrap: crossWrapRef.current,
      crossLines: [crossLine0.current, crossLine1.current, crossLine2.current, crossLine3.current],
      crossDot: crossDotRef.current,
      crossCircle: crossCircleRef.current,
      crossChevron: crossChevronRef.current,
      crossChevronStroke: crossChevronStrokeRef.current,
      crossChevronStem: crossChevronStemRef.current,
      scopeCrossGroup: scopeCrossGroupRef.current,
      scopeFineHairGroup: scopeFineHairGroupRef.current,
      scopeDot: scopeDotRef.current,
      scopeCircleGroup: scopeCircleGroupRef.current,
      scopeCircleRing: scopeCircleRingRef.current,
      scopeCircleTicks: scopeCircleTicksRef.current,
      scopeCircleDot: scopeCircleDotRef.current,
      scopeChevronGroup: scopeChevronGroupRef.current,
      scopeChevronPath: scopeChevronPathRef.current,
      hitWrap: hitWrapRef.current,
      hitLines: [hitLine0.current, hitLine1.current, hitLine2.current, hitLine3.current],
      hurtEl: hurtRef.current,
      dirArrows: [dirArrow0.current, dirArrow1.current, dirArrow2.current, dirArrow3.current],
      healthNum: healthNumRef.current,
      healthFill: healthFillRef.current,
      ammoMag: ammoMagRef.current,
      ammoRes: ammoResRef.current,
      weaponName: weaponNameRef.current,
      weaponClass: weaponClassRef.current,
      reloadWrap: reloadWrapRef.current,
      reloadBar: reloadBarRef.current,
      grenadesEl: grenadesRef.current,
      scoreBlue: scoreBlueRef.current,
      scoreRed: scoreRedRef.current,
      timerEl: timerRef.current,
      modeNameEl: modeNameRef.current,
      shieldEl: shieldRef.current,
      slideEl: slideRef.current,
      parachuteEl: parachuteRef.current,
      dropAltitudeEl: dropAltRef.current,
      scopeEl: scopeRef.current,
      scopeCircleEl: scopeCircleRef.current,
      uavEl: uavRef.current,
      padBadgeEl: padBadgeRef.current,
      respawnTimerEl: respawnTimerRef.current,
      radarCanvas: radarCanvasRef.current,
      domChips: [domChip0.current, domChip1.current, domChip2.current],
      flagLabels: [flagLabel0.current, flagLabel1.current, flagLabel2.current],
      gunGameBarEl: gunGameBarRef.current,
      armorWrap: armorWrapRef.current,
      armorNum: armorNumRef.current,
      armorFill: armorFillRef.current,
      attChipsEl: attChipsRef.current,
      brAliveEl: brAliveRef.current,
      brZoneEl: brZoneRef.current,
      brKillsEl: brKillsRef.current,
      stormWarnEl: stormWarnRef.current,
      lootPromptEl: lootPromptRef.current,
      lootTitleEl: lootTitleRef.current,
      lootSubEl: lootSubRef.current,
      lootBadgeEl: lootBadgeRef.current,
      dragEdges: [dragLeftRef.current, dragRightRef.current, dragTopRef.current, dragBottomRef.current],
    });
  }, []);

  return (
    <div className={`pointer-events-none fixed inset-0 z-10 select-none ${visible ? 'block' : 'hidden'}`}>
      {/* Camera / Mouse-Drag Peripheral Silver Motion Streaks */}
      <div
        ref={dragLeftRef}
        className="pointer-events-none absolute inset-y-0 left-0 w-28 opacity-0"
        style={{ background: 'linear-gradient(90deg, rgba(226,232,240,0.22) 0%, transparent 100%)' }}
      />
      <div
        ref={dragRightRef}
        className="pointer-events-none absolute inset-y-0 right-0 w-28 opacity-0"
        style={{ background: 'linear-gradient(270deg, rgba(226,232,240,0.22) 0%, transparent 100%)' }}
      />
      <div
        ref={dragTopRef}
        className="pointer-events-none absolute inset-x-0 top-0 h-20 opacity-0"
        style={{ background: 'linear-gradient(180deg, rgba(226,232,240,0.18) 0%, transparent 100%)' }}
      />
      <div
        ref={dragBottomRef}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-20 opacity-0"
        style={{ background: 'linear-gradient(0deg, rgba(226,232,240,0.18) 0%, transparent 100%)' }}
      />

      {/* Hurt Vignette */}
      <div
        ref={hurtRef}
        className="absolute inset-0 opacity-0"
        style={{ background: 'radial-gradient(ellipse at center, transparent 48%, rgba(200,20,10,0.58) 100%)' }}
      />

      {/* Damage Direction Arrows */}
      <div className="absolute top-1/2 left-1/2 h-0 w-0">
        {[dirArrow0, dirArrow1, dirArrow2, dirArrow3].map((ref, i) => (
          <div
            key={i}
            ref={ref}
            className="absolute top-0 left-0 hidden h-0 w-0 border-x-[14px] border-b-[22px] border-x-transparent border-b-[#ff3c28]"
          />
        ))}
      </div>

      {/* Reticle (Hip-fire & Unscoped ADS styles: cross, dot, circle, crossdot, chevron) */}
      <div ref={crossWrapRef} className="absolute top-1/2 left-1/2 h-0 w-0">
        <div ref={crossLine0} className="absolute h-[9px] w-[2px] bg-white" />
        <div ref={crossLine1} className="absolute h-[9px] w-[2px] bg-white" />
        <div ref={crossLine2} className="absolute h-[2px] w-[9px] bg-white" />
        <div ref={crossLine3} className="absolute h-[2px] w-[9px] bg-white" />
        <div
          ref={crossDotRef}
          className="absolute top-0 left-0 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
        />
        <div
          ref={crossCircleRef}
          className="absolute top-0 left-0 hidden h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
        />
        <svg
          ref={crossChevronRef}
          viewBox="0 0 28 28"
          className="absolute top-0 left-0 hidden h-[28px] w-[28px] -translate-x-1/2 -translate-y-1/2 overflow-visible"
        >
          <polyline
            ref={crossChevronStrokeRef}
            points="6,19 14,10 22,19"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            ref={crossChevronStemRef}
            x1="14"
            y1="18"
            x2="14"
            y2="24"
            stroke="#ffffff"
            strokeWidth="1.4"
            opacity="0.72"
          />
        </svg>
      </div>

      {/* Hitmarker */}
      <div
        ref={hitWrapRef}
        className="pointer-events-none fixed top-1/2 left-1/2 z-40 h-0 w-0 opacity-0 drop-shadow-[0_0_4px_rgba(0,0,0,0.95)]"
      >
        <div ref={hitLine0} className="absolute -top-[14px] -left-[10px] h-[11px] w-[2.5px] -rotate-45 rounded-full bg-white" />
        <div ref={hitLine1} className="absolute -top-[14px] left-[7.5px] h-[11px] w-[2.5px] rotate-45 rounded-full bg-white" />
        <div ref={hitLine2} className="absolute top-[3px] -left-[10px] h-[11px] w-[2.5px] rotate-45 rounded-full bg-white" />
        <div ref={hitLine3} className="absolute top-[3px] left-[7.5px] h-[11px] w-[2.5px] -rotate-45 rounded-full bg-white" />
      </div>

      {/* Fast Parachute Insertion Banner (zero sway animation) */}
      <div ref={parachuteRef} className="absolute inset-0 hidden">
        <div
          ref={dropAltRef}
          className="silver-hud-glass tabular-nums absolute top-1/2 right-6 -translate-y-1/2 rounded px-2.5 py-1.5 text-xs font-extrabold tracking-[2px] text-slate-100"
        >
          14 M
        </div>
        <div className="silver-hud-glass absolute bottom-[16%] left-1/2 -translate-x-1/2 rounded px-4 py-2 text-center">
          <div className="text-xs font-extrabold tracking-[4px] text-slate-100">DROP INSERTION</div>
          <div className="mt-1 text-[10px] tracking-[2px] text-slate-300">WASD STEER · MOUSE LOOK</div>
        </div>
      </div>

      {/* Transparent Real-Time Minimap & Status */}
      <Minimap canvasRef={radarCanvasRef} uavRef={uavRef} modeId={modeId} />
      <div
        ref={padBadgeRef}
        className="silver-hud-glass absolute top-4 right-6 hidden rounded px-2 py-1 text-[11px] tracking-wider text-slate-200"
      >
        CONTROLLER
      </div>

      {/* Top Scoreboard (MP vs Battle Royale) */}
      <div
        className={`silver-hud-glass absolute top-4 left-1/2 -translate-x-1/2 items-center gap-3.5 rounded-md px-4 py-2 ${
          modeId === 'br' ? 'hidden' : 'flex'
        }`}
      >
        <div ref={scoreBlueRef} className="tabular-nums min-w-[32px] text-right text-2xl font-extrabold text-[#6fd3ff]">
          0
        </div>
        <div className="text-center">
          <div ref={timerRef} className="tabular-nums text-sm font-bold tracking-wider text-slate-100">
            8:00
          </div>
          <div ref={modeNameRef} className="text-[10px] tracking-[2px] text-slate-400">
            TEAM DEATHMATCH
          </div>
        </div>
        <div ref={scoreRedRef} className="tabular-nums min-w-[32px] text-left text-2xl font-extrabold text-[#ff8a7a]">
          0
        </div>
      </div>

      {/* Battle Royale Status Pill */}
      <div
        className={`silver-hud-glass absolute top-4 left-1/2 -translate-x-1/2 items-center gap-5 rounded-md px-5 py-2 ${
          modeId === 'br' ? 'flex' : 'hidden'
        }`}
      >
        <div className="text-center">
          <div ref={brAliveRef} className="tabular-nums text-2xl leading-none font-black text-[#6fd3ff]">
            20
          </div>
          <div className="mt-0.5 text-[9px] font-bold tracking-[2px] text-slate-400">ALIVE</div>
        </div>
        <div className="h-7 w-px bg-slate-200/15" />
        <div className="text-center">
          <div ref={brZoneRef} className="tabular-nums text-xs font-extrabold tracking-[2px] text-slate-100">
            ZONE 1 · 0:24
          </div>
          <div className="mt-0.5 text-[9px] tracking-[2px] text-slate-300">BATTLE ROYALE</div>
        </div>
        <div className="h-7 w-px bg-slate-200/15" />
        <div className="text-center">
          <div ref={brKillsRef} className="tabular-nums text-2xl leading-none font-black text-slate-100">
            0
          </div>
          <div className="mt-0.5 text-[9px] font-bold tracking-[2px] text-slate-400">KILLS</div>
        </div>
      </div>

      {/* Outside Storm Warning */}
      <div
        ref={stormWarnRef}
        className="absolute top-[82px] left-1/2 hidden -translate-x-1/2 rounded border border-[#ff5a48]/70 bg-[#2a0707]/90 px-4 py-1 text-xs font-extrabold tracking-[3px] text-[#ff8a7a]"
      >
        OUTSIDE SAFE ZONE — GET INSIDE THE CIRCLE
      </div>

      {/* Domination Flag Chips */}
      <div
        className={`absolute top-[74px] left-1/2 -translate-x-1/2 gap-2.5 ${
          modeId === 'dom' ? 'flex' : 'hidden'
        }`}
      >
        {['A', 'B', 'C'].map((letter, idx) => (
          <div
            key={letter}
            ref={idx === 0 ? domChip0 : idx === 1 ? domChip1 : domChip2}
            className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white/60 bg-[#0b1216]/85 text-xs font-extrabold text-white"
          >
            {letter}
          </div>
        ))}
      </div>

      {/* Domination Projected 3D Flag Markers */}
      {[flagLabel0, flagLabel1, flagLabel2].map((ref, idx) => (
        <div
          key={idx}
          ref={ref}
          className={`absolute top-0 left-0 hidden h-[34px] w-[34px] items-center justify-center rounded-full border-2 border-white bg-[#060a0c]/80 text-base font-extrabold text-white ${
            modeId === 'dom' ? '' : '!hidden'
          }`}
        >
          {'ABC'[idx]}
        </div>
      ))}

      {/* Gun Game Level Bar */}
      <div
        ref={gunGameBarRef}
        className={`silver-hud-glass absolute top-[74px] left-1/2 -translate-x-1/2 rounded px-3 py-1 text-[11px] font-bold tracking-wider text-slate-200 ${
          modeId === 'gungame' ? 'block' : 'hidden'
        }`}
      />

      {/* Killfeed */}
      <div className="absolute top-[78px] right-6 flex flex-col items-end gap-1">
        {killfeed.map((k, idx) => (
          <div
            key={`${k.killer}-${k.victim}-${idx}`}
            className="silver-hud-glass rounded border-r-[3px] border-r-slate-200/45 px-2.5 py-1 text-xs font-semibold"
          >
            <span className={k.killerTeam === TEAM.BLUE ? 'text-[#6fd3ff]' : 'text-[#ff8a7a]'}>{k.killer}</span>
            <span className="mx-1.5 text-[11px] text-slate-200">
              {k.weapon}
              {k.head ? ' [HS]' : ''}
            </span>
            <span className={k.victimTeam === TEAM.BLUE ? 'text-[#6fd3ff]' : 'text-[#ff8a7a]'}>{k.victim}</span>
          </div>
        ))}
      </div>

      {/* Center Message & Streak Banner */}
      {centerMsg && (
        <div className="absolute top-[38%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="silver-text-metallic text-3xl font-extrabold tracking-[4px]">{centerMsg.text}</div>
          {centerMsg.sub && <div className="mt-1 text-sm tracking-[2px] text-slate-200">{centerMsg.sub}</div>}
        </div>
      )}
      {streakMsg && (
        <div className="absolute top-[55%] left-1/2 -translate-x-1/2 text-base font-bold tracking-[2px] text-slate-100">
          {streakMsg}
        </div>
      )}

      {/* Killstreak Panel */}
      {streakCount > 0 && (
        <div className="absolute bottom-[148px] left-7">
          <div className="mb-1 text-[10px] tracking-[3px] text-slate-400">KILLSTREAKS</div>
          <div className="flex gap-1.5">
            {STREAK_DEFS.map((d) => {
              const got = streakCount >= d.need;
              return (
                <div
                  key={d.label}
                  className={`min-w-[74px] rounded px-2 py-1 text-center ${
                    got ? 'silver-hud-glass-active' : 'silver-hud-glass'
                  }`}
                >
                  <div className={`text-[11px] font-bold tracking-wider ${got ? 'text-white' : 'text-slate-300'}`}>
                    {d.label}
                  </div>
                  <div className={`text-[9px] tracking-wider ${got ? 'text-slate-200' : 'text-slate-400'}`}>
                    {got ? 'READY' : d.desc}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Frag Count */}
      <div className="silver-hud-glass absolute bottom-[108px] left-7 rounded px-2.5 py-1 text-xs text-slate-300">
        FRAG <b ref={grenadesRef} className="tabular-nums text-base text-slate-100">2</b>{' '}
        <span className="text-[11px] text-slate-400">[G]</span>
      </div>

      {/* Armor + Health */}
      <div className="silver-hud-glass absolute bottom-6 left-7 rounded-md px-3.5 py-2.5">
        <div ref={armorWrapRef} className="mb-2.5 hidden">
          <div className="mb-0.5 flex items-baseline justify-between text-[10px] tracking-[2px] text-[#7ed2ff]">
            <span>ARMOR</span>
            <span ref={armorNumRef} className="tabular-nums text-xs font-extrabold text-[#bde8ff]">
              0
            </span>
          </div>
          <div className="silver-bar-track h-1.5 w-[200px] overflow-hidden rounded sm:w-[220px]">
            <div ref={armorFillRef} className="h-full w-0 bg-[#38b4ff]" />
          </div>
        </div>
        <div className="mb-1 text-[11px] tracking-[3px] text-slate-400">HEALTH</div>
        <div ref={healthNumRef} className="tabular-nums text-4xl leading-none font-extrabold text-slate-100 sm:text-5xl">
          100
        </div>
        <div className="silver-bar-track mt-2 h-2 w-[200px] overflow-hidden rounded sm:w-[220px]">
          <div ref={healthFillRef} className="silver-bar-fill h-full w-full" />
        </div>
      </div>

      {/* Ground Loot Pickup Prompt (Weapons & Attachments) */}
      <div
        ref={lootPromptRef}
        className="silver-hud-glass absolute bottom-[132px] left-1/2 hidden -translate-x-1/2 items-center gap-3 rounded-md border-2 px-4 py-2"
      >
        <span
          ref={lootBadgeRef}
          className="rounded px-2 py-0.5 text-xs font-black tracking-wider text-[#051015]"
        >
          E
        </span>
        <div>
          <div ref={lootTitleRef} className="text-sm font-extrabold tracking-wider text-white">
            WEAPON
          </div>
          <div ref={lootSubRef} className="text-[11px] tracking-wide text-slate-300">
            DETAILS
          </div>
        </div>
      </div>

      {/* Ammo */}
      <div className="silver-hud-glass absolute right-7 bottom-6 rounded-md px-3.5 py-2.5 text-right">
        <div
          ref={attChipsRef}
          className="mb-1 hidden text-[10px] font-bold tracking-[2px] text-slate-200"
        />
        <div ref={weaponClassRef} className="text-[11px] tracking-[3px] text-slate-400">
          ASSAULT RIFLE
        </div>
        <div ref={weaponNameRef} className="mt-0.5 mb-1 text-sm font-bold tracking-wider text-slate-100">
          VK-4 VANGUARD
        </div>
        <div>
          <span ref={ammoMagRef} className="tabular-nums text-4xl leading-none font-extrabold text-white sm:text-5xl">
            30
          </span>
          <span ref={ammoResRef} className="tabular-nums ml-2 text-xl text-slate-400">
            180
          </span>
        </div>
        <div ref={reloadWrapRef} className="silver-bar-track mt-2 ml-auto hidden h-1.5 w-[180px] overflow-hidden rounded">
          <div ref={reloadBarRef} className="silver-bar-fill h-full w-0" />
        </div>
      </div>

      {/* Status Badges */}
      <div
        ref={shieldRef}
        className="silver-hud-glass absolute bottom-[118px] left-1/2 hidden -translate-x-1/2 rounded px-3 py-1 text-xs font-bold tracking-[3px] text-slate-100"
      >
        SPAWN PROTECTION
      </div>
      <div
        ref={slideRef}
        className="absolute bottom-[22%] left-1/2 hidden -translate-x-1/2 text-xs font-extrabold tracking-[4px] text-slate-200"
      >
        SLIDE
      </div>

      {/* Death Screen */}
      {deathState && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#140507]/75">
          <h2 className="text-4xl font-black tracking-[8px] text-[#ff6b5c]">KIA</h2>
          <p className="mt-2.5 text-sm tracking-wider text-slate-200">
            Eliminated by <b className="text-white">{deathState.killer}</b>
          </p>
          <div ref={respawnTimerRef} className="tabular-nums mt-3 text-3xl font-extrabold text-white">
            {deathState.secs.toFixed(1)}
          </div>
          <p className="mt-1 text-xs tracking-[2px] text-slate-400">REDEPLOYING…</p>
        </div>
      )}

      {/* Tactical Scope Overlay: isolates the magnified picture strictly INSIDE the scope aperture */}
      <div
        ref={scopeRef}
        className="pointer-events-none fixed inset-0 z-30 hidden items-center justify-center overflow-hidden"
      >
        <div
          ref={scopeCircleRef}
          className="relative flex h-[85vmin] w-[85vmin] max-h-[890px] max-w-[890px] items-center justify-center rounded-full"
        >
          {/* Metallic circular scope tube housing with full peripheral blackout shroud and deep ocular shadow */}
          <div
            className="relative h-full w-full overflow-hidden rounded-full border-[14px] border-[#10141a] sm:border-[18px]"
            style={{
              boxShadow:
                '0 0 0 9999px rgba(3, 5, 8, 0.985), 0 0 0 4px #07090b, inset 0 0 0 4px #222832, inset 0 0 65px 22px rgba(0,0,0,0.88)',
            }}
          >
            {/* Dynamic Tactical Optic Reticle (Cross, Dot, Circle, Cross+Dot, Chevron) */}
            <svg viewBox="0 0 400 400" className="h-full w-full">
              {/* Fine full-span horizon/elevation hairlines */}
              <g ref={scopeFineHairGroupRef}>
                <line x1="200" y1="0" x2="200" y2="400" stroke="#0a0d10" strokeWidth="1.35" />
                <line x1="0" y1="200" x2="400" y2="200" stroke="#0a0d10" strokeWidth="1.35" />
              </g>

              {/* Standard mil-dot & stadia posts (Cross / Cross+Dot) */}
              <g ref={scopeCrossGroupRef}>
                <line x1="200" y1="0" x2="200" y2="54" stroke="#080a0c" strokeWidth="4.5" />
                <line x1="200" y1="346" x2="200" y2="400" stroke="#080a0c" strokeWidth="4.5" />
                <line x1="0" y1="200" x2="54" y2="200" stroke="#080a0c" strokeWidth="4.5" />
                <line x1="346" y1="200" x2="400" y2="200" stroke="#080a0c" strokeWidth="4.5" />
                {[80, 110, 140, 170, 230, 260, 290, 320].map((x) => (
                  <line key={`hx-${x}`} x1={x} y1="196" x2={x} y2="204" stroke="#0a0d10" strokeWidth="1.6" />
                ))}
                {[80, 110, 140, 170, 230, 260, 290, 320].map((y) => (
                  <line key={`vy-${y}`} x1="196" y1={y} x2="204" y2={y} stroke="#0a0d10" strokeWidth="1.6" />
                ))}
                {[155, 185, 215, 245].map((x) => (
                  <line key={`mx-${x}`} x1={x} y1="198" x2={x} y2="202" stroke="#0a0d10" strokeWidth="1.2" />
                ))}
                {[155, 185, 215, 245].map((y) => (
                  <line key={`my-${y}`} x1="198" y1={y} x2="202" y2={y} stroke="#0a0d10" strokeWidth="1.2" />
                ))}
              </g>

              {/* Illuminated circle-dot optic */}
              <g ref={scopeCircleGroupRef} style={{ display: 'none' }}>
                <g ref={scopeCircleTicksRef} stroke="#0a0d10" strokeWidth="2.4">
                  <line x1="200" y1="146" x2="200" y2="168" />
                  <line x1="200" y1="232" x2="200" y2="254" />
                  <line x1="146" y1="200" x2="168" y2="200" />
                  <line x1="232" y1="200" x2="254" y2="200" />
                </g>
                <circle ref={scopeCircleRingRef} cx="200" cy="200" r="24" fill="none" stroke="#ffffff" strokeWidth="2.4" />
                <circle ref={scopeCircleDotRef} cx="200" cy="200" r="2.6" fill="#ffffff" />
              </g>

              {/* Tactical ACOG Chevron + BDC ladder */}
              <g ref={scopeChevronGroupRef} style={{ display: 'none' }}>
                <line x1="200" y1="222" x2="200" y2="356" stroke="#0a0d10" strokeWidth="1.6" />
                {[242, 268, 296, 326].map((y, idx) => (
                  <line
                    key={`bdc-${y}`}
                    x1={200 - (14 - idx * 2)}
                    y1={y}
                    x2={200 + (14 - idx * 2)}
                    y2={y}
                    stroke="#0a0d10"
                    strokeWidth="1.6"
                  />
                ))}
                <line x1="56" y1="200" x2="168" y2="200" stroke="#0a0d10" strokeWidth="1.4" />
                <line x1="232" y1="200" x2="344" y2="200" stroke="#0a0d10" strokeWidth="1.4" />
                <polyline
                  ref={scopeChevronPathRef}
                  points="186,214 200,198 214,214"
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>

              {/* Center aiming point (tinted in Cross+Dot / Dot, subtle black in Cross) */}
              <circle ref={scopeDotRef} cx="200" cy="200" r="2.8" fill="#0a0d10" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
