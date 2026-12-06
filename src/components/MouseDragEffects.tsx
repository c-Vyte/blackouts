import { useEffect, useRef } from 'react';

interface TrailNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  dragging: boolean;
}

interface MouseDragEffectsProps {
  /** Enable interactive silver light-trail & cursor aura (auto-disables when pointer lock is active in-game) */
  active: boolean;
  gameplayMode?: boolean;
}

export function MouseDragEffects({ active, gameplayMode = false }: MouseDragEffectsProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const nodes: TrailNode[] = [];
    let isDragging = false;
    let lastX = -1;
    let lastY = -1;
    let cursorX = -1;
    let cursorY = -1;
    let cursorGlow = 0;
    let rafId = 0;
    let lastTime = performance.now();

    const spawnMove = (x: number, y: number, dragging: boolean) => {
      cursorX = x;
      cursorY = y;
      cursorGlow = Math.min(1, cursorGlow + (dragging ? 0.55 : 0.25));
      if (lastX < 0) {
        lastX = x;
        lastY = y;
        return;
      }
      const dx = x - lastX;
      const dy = y - lastY;
      const dist = Math.hypot(dx, dy);
      lastX = x;
      lastY = y;
      if (dist < 1.5) return;

      const count = dragging ? Math.min(5, Math.max(1, Math.floor(dist / 7))) : Math.min(2, Math.max(1, Math.floor(dist / 16)));
      for (let i = 0; i < count; i++) {
        const t = (i + 1) / count;
        nodes.push({
          x: x - dx * (1 - t),
          y: y - dy * (1 - t),
          vx: dx * 0.08 + (Math.random() - 0.5) * (dragging ? 1.4 : 0.5),
          vy: dy * 0.08 + (Math.random() - 0.5) * (dragging ? 1.4 : 0.5),
          life: 1,
          maxLife: dragging ? 0.42 : 0.26,
          dragging,
        });
      }
      if (nodes.length > 90) nodes.splice(0, nodes.length - 90);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!active || document.pointerLockElement) return;
      const dragging = isDragging || (e.buttons & 1) !== 0 || (e.buttons & 2) !== 0;
      if (gameplayMode && !dragging) {
        lastX = e.clientX;
        lastY = e.clientY;
        return;
      }
      spawnMove(e.clientX, e.clientY, dragging);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!active || document.pointerLockElement) return;
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      cursorX = e.clientX;
      cursorY = e.clientY;
      cursorGlow = 1;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const spd = 1.6 + Math.random() * 1.4;
        nodes.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 1,
          maxLife: 0.34,
          dragging: true,
        });
      }
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      if (!active || document.pointerLockElement) {
        nodes.length = 0;
        cursorGlow = 0;
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Soft silver radial aura under cursor while moving/dragging
      cursorGlow = Math.max(0, cursorGlow - dt * 2.2);
      if (cursorX >= 0 && cursorGlow > 0.01) {
        const radius = isDragging ? 130 : 88;
        const grad = ctx.createRadialGradient(cursorX, cursorY, 0, cursorX, cursorY, radius);
        const peakAlpha = (isDragging ? 0.17 : 0.09) * cursorGlow;
        grad.addColorStop(0, `rgba(248, 250, 252, ${peakAlpha})`);
        grad.addColorStop(0.45, `rgba(203, 213, 225, ${peakAlpha * 0.45})`);
        grad.addColorStop(1, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cursorX, cursorY, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update & draw fading silver ribbon + drag sparks
      for (let i = nodes.length - 1; i >= 0; i--) {
        const n = nodes[i];
        n.x += n.vx * (dt * 60);
        n.y += n.vy * (dt * 60);
        n.vx *= 0.92;
        n.vy *= 0.92;
        n.life -= dt / n.maxLife;
        if (n.life <= 0) {
          nodes.splice(i, 1);
          continue;
        }

        if (i > 0) {
          const prev = nodes[i - 1];
          const gap = Math.hypot(n.x - prev.x, n.y - prev.y);
          if (gap < 90) {
            ctx.strokeStyle = `rgba(226, 232, 240, ${(n.dragging ? 0.48 : 0.24) * n.life})`;
            ctx.lineWidth = (n.dragging ? 2.6 : 1.4) * n.life;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(n.x, n.y);
            ctx.stroke();
          }
        }

        if (n.dragging) {
          ctx.fillStyle = `rgba(248, 250, 252, ${0.65 * n.life})`;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 1.8 * n.life, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [active, gameplayMode]);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-50" aria-hidden="true" />;
}
