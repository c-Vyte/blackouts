interface HowToPlayModalProps {
  onClose: () => void;
}

const CONTROLS: [string, string][] = [
  ['W A S D', 'Move'],
  ['MOUSE', 'Look / aim (click canvas to lock cursor)'],
  ['LEFT CLICK', 'Fire (hold for full-auto)'],
  ['RIGHT CLICK', 'Aim down sights (ADS) — zooms, tightens spread'],
  ['SHIFT', 'Sprint'],
  ['SHIFT + C / CTRL', 'Slide while sprinting; hold crouch to stay low'],
  ['SPACE', 'Jump'],
  ['C / CTRL', 'Crouch (more accurate)'],
  ['R', 'Reload'],
  ['I', 'Inspect primary weapon'],
  ['V', 'Toggle 1st / 3rd person view'],
  ['E', 'Pick up / swap ground weapon or attachment (Battle Royale)'],
  ['1 / 2 / Q', 'Switch weapon'],
  ['G', 'Throw frag grenade'],
  ['F', 'Axe melee (instant kill up close)'],
  ['ESC / P', 'Pause'],
  ['M', 'Mute'],
  ['GAMEPAD', 'L-Stick move, R-Stick look, RT/LT fire/ADS, A jump, B crouch, X reload/loot, D-Pad Down loot, Y swap, LB melee, RB frag'],
];

export function HowToPlayModal({ onClose }: HowToPlayModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040608]/88 backdrop-blur-md p-4">
      <div className="silver-glass-panel max-h-[82vh] w-full max-w-[580px] overflow-y-auto rounded-xl p-6 sm:p-8">
        <h2 className="silver-text-metallic mb-4 text-xl font-black tracking-[3px]">HOW TO PLAY</h2>
        <table className="w-full border-collapse text-xs sm:text-sm">
          <tbody>
            {CONTROLS.map(([k, v]) => (
              <tr key={k} className="border-b border-slate-200/10">
                <td className="w-[140px] py-1.5 pr-2 font-bold text-slate-200">{k}</td>
                <td className="py-1.5 text-slate-300">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs leading-relaxed text-slate-300 sm:text-sm">
          <b className="text-white">Objective:</b> Eliminate enemy bots. Your health regenerates after a few seconds out
          of combat. Headshots deal bonus damage. Chain kills to earn killstreaks — UAV reveals enemies on your radar,
          Predator calls in a missile, and a 7-kill streak drops a tactical nuke.
        </p>
        <p className="mt-2.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
          <b className="text-white">Speed Tuning:</b> Unlit flat-shaded geometry maximizes frame rate. Sprint, ADS,
          weapon swaps, and respawn timers are accelerated for instant engagement.
        </p>
        <button
          type="button"
          onClick={onClose}
          className="silver-glass-btn-primary mt-5 cursor-pointer rounded-md px-8 py-2.5 text-sm font-extrabold tracking-[2px] active:scale-95"
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
