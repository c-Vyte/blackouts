import { useState } from 'react';
import { SETTINGS } from '../game/core';
import { applyToonStyle } from '../game/engine';
import { DIFFICULTY } from '../game/state';

interface PauseModalProps {
  botLevel: string;
  onChangeBotLevel: (diffId: string) => void;
  onResume: () => void;
  onQuit: () => void;
}

const DIFF_IDS = Object.keys(DIFFICULTY);

export function PauseModal({ botLevel, onChangeBotLevel, onResume, onQuit }: PauseModalProps) {
  const activeDiff = DIFFICULTY[botLevel] || DIFFICULTY.regular;
  const [toon, setToon] = useState(SETTINGS.toonStyle);

  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center p-4 overflow-hidden">
      {/* Background image: blurred to draw intense focus on the menu modal */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-110 filter blur-xl brightness-50"
        style={{ backgroundImage: `url('/assets/aistudio/image_e7d99f06.png')` }}
      />
      {/* Dark moody vignette overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/55 to-black/85 backdrop-blur-sm" />

      {/* Main paused menu popup in sharp focus */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-[560px]">
        <div className="silver-text-metallic text-4xl font-black tracking-[8px] sm:text-5xl">PAUSED</div>

        <div className="silver-glass-panel mt-6 w-full rounded-xl p-5 sm:p-6">
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-bold tracking-[3px] text-slate-400">
            <span>BOT DIFFICULTY</span>
            <span className="tabular-nums font-bold tracking-[2px] text-slate-200">
              LV {activeDiff.level} · {activeDiff.label}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {DIFF_IDS.map((id) => {
              const d = DIFFICULTY[id];
              const selected = botLevel === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChangeBotLevel(id)}
                  className={`cursor-pointer rounded-lg px-3 py-2.5 text-left ${
                    selected ? 'silver-glass-card-active' : 'silver-glass-card'
                  }`}
                >
                  <div className="text-[10px] font-extrabold tracking-[2px] text-slate-300">LV {d.level}</div>
                  <div className="text-xs font-bold tracking-wider text-white">{d.label}</div>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11.5px] leading-relaxed text-slate-400">{activeDiff.desc}</p>
        </div>

        <div className="silver-glass-panel mt-3 w-full rounded-xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-white tracking-wider">TOON / CEL-SHADED STYLE</div>
            <div className="text-[11px] text-slate-400">Dark ink outlines & vivid colors across characters & world</div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !toon;
              setToon(next);
              SETTINGS.toonStyle = next;
              applyToonStyle();
            }}
            className={`cursor-pointer px-4 py-1.5 rounded-lg text-xs font-bold tracking-wider transition ${
              toon ? 'bg-amber-500 text-black font-extrabold shadow-lg shadow-amber-500/20' : 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {toon ? 'ENABLED' : 'DISABLED'}
          </button>
        </div>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onResume}
            className="silver-glass-btn-primary cursor-pointer rounded-md px-10 py-3 text-base font-extrabold tracking-[2px] active:scale-95"
          >
            RESUME
          </button>
          <button
            type="button"
            onClick={onQuit}
            className="silver-glass-btn-secondary cursor-pointer rounded-md px-8 py-3 text-sm font-bold tracking-[2px] active:scale-95"
          >
            QUIT TO MENU
          </button>
        </div>
      </div>
    </div>
  );
}
