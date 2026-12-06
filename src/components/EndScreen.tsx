import type { EndMatchSummary } from '../game/engine';

interface EndScreenProps {
  summary: EndMatchSummary;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

export function EndScreen({ summary, onPlayAgain, onMainMenu }: EndScreenProps) {
  const stats = [
    { label: 'Kills', value: summary.kills },
    { label: 'Deaths', value: summary.deaths },
    { label: 'K/D', value: summary.kd },
    { label: 'Headshots', value: summary.headshots },
    { label: 'Accuracy', value: `${summary.accuracy}%` },
    { label: 'Damage', value: summary.damage },
    { label: 'Best streak', value: summary.bestStreak },
  ];

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6 text-center overflow-hidden">
      {/* Blurred background image */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat scale-110 filter blur-xl brightness-50"
        style={{ backgroundImage: `url('/assets/aistudio/image_e7d99f06.png')` }}
      />
      {/* Dark moody vignette overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#06090c]/85 via-[#080d12]/90 to-[#040608]/95 backdrop-blur-sm" />

      <div className="relative z-10 flex flex-col items-center justify-center">
        <h1 className={`text-5xl font-black tracking-[8px] drop-shadow-md ${summary.won ? 'silver-text-metallic' : 'text-[#ff6b5c]'}`}>
          {summary.won ? (summary.reason.includes('VICTORY ROYALE') ? 'VICTORY ROYALE' : 'VICTORY') : 'DEFEAT'}
        </h1>
        <p className="mt-2 text-sm tracking-wider text-slate-300">{summary.reason}</p>

        <div className="mt-6 flex max-w-[780px] flex-wrap justify-center gap-3">
          {stats.map((s) => (
            <div key={s.label} className="silver-glass-panel min-w-[100px] rounded-lg px-5 py-3">
              <span className="block text-[10px] tracking-[2px] text-slate-400 uppercase">{s.label}</span>
              <b className="tabular-nums mt-1 block text-2xl text-white">{s.value}</b>
            </div>
          ))}
        </div>

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onPlayAgain}
            className="silver-glass-btn-primary cursor-pointer rounded-md px-10 py-3 text-base font-extrabold tracking-[2px] active:scale-95"
          >
            PLAY AGAIN
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="silver-glass-btn-secondary cursor-pointer rounded-md px-8 py-3 text-sm font-bold tracking-[2px] active:scale-95"
          >
            MAIN MENU
          </button>
        </div>
      </div>
    </div>
  );
}
