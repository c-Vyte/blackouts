import { useCallback, useEffect, useRef, useState } from 'react';
import { EndScreen } from './components/EndScreen';
import { HowToPlayModal } from './components/HowToPlayModal';
import { HudOverlay } from './components/HudOverlay';
import { type LoadoutConfig, MainMenu } from './components/MainMenu';
import { MouseDragEffects } from './components/MouseDragEffects';
import { PauseModal } from './components/PauseModal';
import { clamp } from './game/core';
import {
  type CenterMessageState,
  type DeathOverlayState,
  destroyEngine,
  type EndMatchSummary,
  initEngine,
  quitToMenu,
  type ScreenMode,
  setMatchBotLevel,
  startMatch,
  togglePause,
} from './game/engine';
import { BR_MAP_ORDER, MAP_ORDER, MAPS } from './game/maps';
import { DIFFICULTY, G, type KillfeedItem, MODES } from './game/state';
import { ATTACH, attachAllowed, MAX_ATTACH, PRIMARIES, SECONDARIES } from './game/weapons';

const MODE_IDS = Object.keys(MODES);
const DIFF_IDS = Object.keys(DIFFICULTY);
const ATT_IDS = Object.keys(ATTACH);

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [loadout, setLoadout] = useState<LoadoutConfig>({
    mode: 'tdm',
    map: 'yard',
    diff: 'regular',
    primary: 'ar',
    secondary: 'pistol',
    atts: [],
  });

  const [modeId, setModeId] = useState('tdm');
  const [killfeed, setKillfeed] = useState<KillfeedItem[]>([]);
  const [centerMsg, setCenterMsg] = useState<CenterMessageState | null>(null);
  const [streakMsg, setStreakMsg] = useState<string | null>(null);
  const [deathState, setDeathState] = useState<DeathOverlayState | null>(null);
  const [streakCount, setStreakCount] = useState(0);
  const [endSummary, setEndSummary] = useState<EndMatchSummary | null>(null);

  // Gamepad focus state for MainMenu
  const [focusGroup, setFocusGroup] = useState(0);
  const [focusIndex, setFocusIndex] = useState(0);
  const [gamepadNavActive, setGamepadNavActive] = useState(false);

  const loadoutRef = useRef(loadout);
  loadoutRef.current = loadout;
  const focusRef = useRef({ group: focusGroup, index: focusIndex });
  focusRef.current = { group: focusGroup, index: focusIndex };

  const getGroupItems = useCallback((groupIdx: number, primaryId: string, curModeId: string): string[] => {
    const br = curModeId === 'br';
    switch (groupIdx) {
      case 0:
        return MODE_IDS;
      case 1:
        return br ? [...BR_MAP_ORDER] : [...MAP_ORDER];
      case 2:
        return DIFF_IDS;
      case 3:
        return br ? [] : [...PRIMARIES];
      case 4:
        return br ? [] : ATT_IDS.filter((a) => attachAllowed(primaryId, a));
      case 5:
        return br ? [] : [...SECONDARIES];
      default:
        return ['deploy'];
    }
  }, []);

  const handleDeploy = useCallback(() => {
    const L = loadoutRef.current;
    setShowHowToPlay(false);
    startMatch(L.mode, L.primary, L.secondary, {
      patt: L.atts.slice(),
      map: L.map,
      diff: L.diff,
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    initEngine(canvas, {
      onScreenChange: setScreen,
      onEndMatch: setEndSummary,
      onCenterMsg: setCenterMsg,
      onStreakMsg: setStreakMsg,
      onDeathState: setDeathState,
      onKillfeed: setKillfeed,
      onStreakCount: setStreakCount,
      onModeChanged: setModeId,
      onMenuNavX: (dir) => {
        setGamepadNavActive(true);
        const cur = focusRef.current;
        if (cur.group >= 6) return;
        const items = getGroupItems(cur.group, loadoutRef.current.primary, loadoutRef.current.mode);
        if (!items.length) return;
        const nextIdx = (((cur.index + dir) % items.length) + items.length) % items.length;
        setFocusIndex(nextIdx);
        const picked = items[nextIdx];
        if (cur.group === 0) {
          setLoadout((p) => {
            const wantBr = picked === 'br';
            const curIsBr = !!MAPS[p.map]?.br;
            const nextMap = wantBr && !curIsBr ? BR_MAP_ORDER[0] : !wantBr && curIsBr ? MAP_ORDER[0] : p.map;
            return { ...p, mode: picked, map: nextMap };
          });
        } else if (cur.group === 1) setLoadout((p) => ({ ...p, map: picked }));
        else if (cur.group === 2) setLoadout((p) => ({ ...p, diff: picked }));
        else if (cur.group === 3) {
          setLoadout((p) => ({
            ...p,
            primary: picked,
            atts: p.atts.filter((a) => attachAllowed(picked, a)),
          }));
        } else if (cur.group === 5) setLoadout((p) => ({ ...p, secondary: picked }));
      },
      onMenuNavY: (dir) => {
        setGamepadNavActive(true);
        let g = focusRef.current.group;
        for (let tries = 0; tries <= 6; tries++) {
          const next = clamp(g + dir, 0, 6);
          if (next === g) break;
          g = next;
          if (g === 6 || getGroupItems(g, loadoutRef.current.primary, loadoutRef.current.mode).length > 0) break;
        }
        setFocusGroup(g);
        setFocusIndex(0);
      },
      onMenuActivate: () => {
        setGamepadNavActive(true);
        const cur = focusRef.current;
        if (cur.group >= 6) {
          handleDeploy();
          return;
        }
        if (cur.group === 4) {
          const items = getGroupItems(4, loadoutRef.current.primary, loadoutRef.current.mode);
          const attId = items[cur.index];
          if (!attId) return;
          setLoadout((p) => {
            const has = p.atts.includes(attId);
            if (has) return { ...p, atts: p.atts.filter((a) => a !== attId) };
            if (p.atts.length < MAX_ATTACH) return { ...p, atts: [...p.atts, attId] };
            return p;
          });
        }
      },
      onMenuDeploy: handleDeploy,
    });

    return () => {
      destroyEngine();
    };
  }, [getGroupItems, handleDeploy]);

  const handlePlayAgain = () => {
    const L = G.loadout;
    startMatch(L.mode, L.primary, L.secondary, {
      patt: L.patt,
      map: L.map,
      diff: L.diff,
    });
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#07090d]">
      <canvas ref={canvasRef} className="fixed inset-0 block h-full w-full cursor-crosshair" />

      <HudOverlay
        visible={screen === 'playing' || screen === 'paused'}
        modeId={modeId}
        killfeed={killfeed}
        centerMsg={centerMsg}
        streakMsg={streakMsg}
        deathState={deathState}
        streakCount={streakCount}
      />

      {screen === 'menu' && (
        <MainMenu
          loadout={loadout}
          onChangeLoadout={(next) => {
            setGamepadNavActive(false);
            setLoadout(next);
          }}
          onDeploy={handleDeploy}
          onOpenHowToPlay={() => setShowHowToPlay(true)}
          focusGroup={focusGroup}
          focusIndex={focusIndex}
          gamepadActive={gamepadNavActive}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          botLevel={loadout.diff}
          onChangeBotLevel={(diffId) => {
            setLoadout((p) => ({ ...p, diff: diffId }));
            setMatchBotLevel(diffId);
          }}
          onResume={() => togglePause(false)}
          onQuit={quitToMenu}
        />
      )}

      {screen === 'ended' && endSummary && (
        <EndScreen summary={endSummary} onPlayAgain={handlePlayAgain} onMainMenu={quitToMenu} />
      )}

      {showHowToPlay && <HowToPlayModal onClose={() => setShowHowToPlay(false)} />}

      <MouseDragEffects active={true} gameplayMode={screen === 'playing'} />
    </div>
  );
}
