import type { RefObject } from 'react';

interface MinimapProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  uavRef: RefObject<HTMLDivElement | null>;
  modeId: string;
}

/**
 * Transparent, low-latency HUD radar/minimap wrapper.
 * Uses zero backdrop-filter so WebGL frame pacing stays locked while
 * engine.ts renders the live rotated map layout, player orientation cone,
 * and real-time enemy/ally positions directly onto the canvas each frame.
 */
export function Minimap({ canvasRef, uavRef, modeId }: MinimapProps) {
  return (
    <div className="pointer-events-none absolute top-4 left-4 flex flex-col items-start gap-1.5 sm:top-5 sm:left-5">
      <div className="relative h-[148px] w-[148px] rounded-full border border-slate-200/30 shadow-[0_0_24px_rgba(0,0,0,0.32)] sm:h-[168px] sm:w-[168px]">
        <canvas
          ref={canvasRef}
          width={168}
          height={168}
          className="h-full w-full rounded-full"
        />
      </div>
      <div className="flex items-center gap-2 px-1 text-[10px] font-bold tracking-[2px] text-slate-300/85">
        <span className="tabular-nums">{modeId === 'br' ? '160M SCAN' : '42M SCAN'}</span>
        <div
          ref={uavRef}
          className="tabular-nums hidden text-slate-100"
        />
      </div>
    </div>
  );
}
