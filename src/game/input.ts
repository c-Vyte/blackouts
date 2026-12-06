import { Audio2, SETTINGS } from './core';
import { melee, player, switchWeapon, throwGrenade, toggleThirdPerson } from './player';
import { G } from './state';

export const INPUT = {
  forward: false,
  back: false,
  left: false,
  right: false,
  jump: false,
  sprint: false,
  crouch: false,
  fire: false,
  firePressed: false,
  aim: false,
  reload: false,
  interact: false,
  inspect: false,
  lookX: 0,
  lookY: 0,
  lookSource: null as 'mouse' | 'pad' | null,
  locked: false,
  fallbackLook: false,
  fallbackX: 0,
  fallbackY: 0,
  fallbackHasPos: false,
};

export const KEY = {
  forward: false,
  back: false,
  left: false,
  right: false,
  sprint: false,
  crouch: false,
};

export const MOUSE = {
  fire: false,
  aim: false,
};

export const PAD = {
  connected: false,
  forward: false,
  back: false,
  left: false,
  right: false,
  sprint: false,
  crouch: false,
  fire: false,
  aim: false,
};

export interface InputHooks {
  togglePause: (force?: boolean) => void;
  onMenuMoveX: (dir: number) => void;
  onMenuMoveY: (dir: number) => void;
  onMenuActivate: () => void;
  onMenuDeploy: () => void;
}

let hooks: InputHooks = {
  togglePause: () => {},
  onMenuMoveX: () => {},
  onMenuMoveY: () => {},
  onMenuActivate: () => {},
  onMenuDeploy: () => {},
};

export function setInputHooks(next: Partial<InputHooks>): void {
  hooks = { ...hooks, ...next };
}

const GP_DEADZONE = 0.18;
const GP_LOOK_SPEED = 2200;
let gpPrevButtons: Record<string | number, boolean> = {};
let navClock = 0;

interface NavRepeatState {
  last: number;
  repeatAt: number;
}
const NAVX: NavRepeatState = { last: 0, repeatAt: 0 };
const NAVY: NavRepeatState = { last: 0, repeatAt: 0 };

function stepDir(state: NavRepeatState, dir: number, now: number, onFire: (d: number) => void): void {
  if (dir !== state.last) {
    state.last = dir;
    if (dir !== 0) {
      onFire(dir);
      state.repeatAt = now + 0.4;
    }
  } else if (dir !== 0 && now >= state.repeatAt) {
    onFire(dir);
    state.repeatAt = now + 0.16;
  }
}

function gpAxis(v: number): number {
  if (Math.abs(v) < GP_DEADZONE) return 0;
  const sign = v > 0 ? 1 : -1;
  return (sign * (Math.abs(v) - GP_DEADZONE)) / (1 - GP_DEADZONE);
}

export function pollGamepad(dt: number): void {
  navClock += dt;
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  let gp: Gamepad | null = null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i]) {
      gp = pads[i];
      break;
    }
  }
  PAD.connected = !!gp;

  if (!gp) {
    PAD.forward = false;
    PAD.back = false;
    PAD.left = false;
    PAD.right = false;
    PAD.sprint = false;
    PAD.crouch = false;
    PAD.fire = false;
    PAD.aim = false;
    gpPrevButtons = {};
    NAVX.last = 0;
    NAVY.last = 0;
  } else {
    const held = (i: number) => {
      const b = gp!.buttons[i];
      return !!(b && (b.pressed || b.value > 0.35));
    };
    const edge = (i: number) => {
      const now = held(i);
      const was = !!gpPrevButtons[i];
      gpPrevButtons[i] = now;
      return now && !was;
    };

    const lx = gpAxis(gp.axes[0] || 0);
    const ly = gpAxis(gp.axes[1] || 0);
    const rx = gpAxis(gp.axes[2] || 0);
    const ry = gpAxis(gp.axes[3] || 0);

    const active = G.running && !G.paused;
    PAD.forward = active && ly < 0;
    PAD.back = active && ly > 0;
    PAD.left = active && lx < 0;
    PAD.right = active && lx > 0;
    PAD.crouch = active && held(1); // B
    PAD.sprint = active && held(10); // L3
    PAD.aim = active && held(6); // LT
    PAD.fire = active && held(7); // RT

    if (active && (rx || ry)) {
      INPUT.lookX += rx * GP_LOOK_SPEED * SETTINGS.sens * dt;
      INPUT.lookY += ry * GP_LOOK_SPEED * SETTINGS.sens * dt;
    }
    if (
      active &&
      (rx !== 0 ||
        ry !== 0 ||
        lx !== 0 ||
        ly !== 0 ||
        PAD.aim ||
        PAD.fire ||
        PAD.sprint ||
        PAD.crouch ||
        held(0) ||
        held(2) ||
        held(3) ||
        held(4) ||
        held(5) ||
        held(13))
    ) {
      INPUT.lookSource = 'pad';
    }

    const aPressed = edge(0);
    const startPressed = edge(9);
    if (active) {
      if (aPressed) INPUT.jump = true;
      if (edge(12)) INPUT.inspect = true; // D-pad up
      if (edge(13)) INPUT.interact = true; // D-pad down
      if (edge(2)) {
        const curMag = player.slots[player.slotIdx]?.mag ?? 0;
        if (G.mode.br && G.lootPrompt && curMag > 0) INPUT.interact = true;
        else INPUT.reload = true; // X
      }
      if (edge(3)) switchWeapon(player.slotIdx === 0 ? 1 : 0); // Y
      if (edge(4)) melee(); // LB
      if (edge(5)) throwGrenade(); // RB
      if (held(7) && !gpPrevButtons.rtHeld) INPUT.firePressed = true;
      gpPrevButtons.rtHeld = held(7);
      if (edge(14)) switchWeapon(0); // D-pad left
      if (edge(15)) switchWeapon(1); // D-pad right
      if (startPressed) hooks.togglePause();
    } else if (G.paused) {
      if (aPressed || startPressed) hooks.togglePause(false);
      NAVX.last = 0;
      NAVY.last = 0;
    } else {
      const dx = Math.abs(lx) > 0.5 ? Math.sign(lx) : held(14) ? -1 : held(15) ? 1 : 0;
      const dy = Math.abs(ly) > 0.5 ? Math.sign(ly) : held(12) ? -1 : held(13) ? 1 : 0;
      stepDir(NAVX, dx, navClock, (d) => hooks.onMenuMoveX(d));
      stepDir(NAVY, dy, navClock, (d) => hooks.onMenuMoveY(d));
      if (startPressed) hooks.onMenuDeploy();
      else if (aPressed) hooks.onMenuActivate();
    }
  }

  INPUT.forward = KEY.forward || PAD.forward;
  INPUT.back = KEY.back || PAD.back;
  INPUT.left = KEY.left || PAD.left;
  INPUT.right = KEY.right || PAD.right;
  INPUT.sprint = KEY.sprint || PAD.sprint;
  INPUT.crouch = KEY.crouch || PAD.crouch;
  INPUT.fire = MOUSE.fire || PAD.fire;
  INPUT.aim = MOUSE.aim || PAD.aim;
}

let activeCanvas: HTMLCanvasElement | null = null;

export function lockPointer(canvas?: HTMLCanvasElement | null): void {
  const el = canvas || activeCanvas;
  if (G.running && !G.paused) INPUT.fallbackLook = true;
  if (el && el.requestPointerLock) {
    try {
      const p = el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          INPUT.fallbackLook = G.running && !G.paused;
        });
      }
    } catch {
      INPUT.fallbackLook = G.running && !G.paused;
    }
  }
}

export function clearInputState(): void {
  KEY.forward = false;
  KEY.back = false;
  KEY.left = false;
  KEY.right = false;
  KEY.sprint = false;
  KEY.crouch = false;
  MOUSE.fire = false;
  MOUSE.aim = false;
  INPUT.forward = false;
  INPUT.back = false;
  INPUT.left = false;
  INPUT.right = false;
  INPUT.jump = false;
  INPUT.sprint = false;
  INPUT.crouch = false;
  INPUT.fire = false;
  INPUT.firePressed = false;
  INPUT.aim = false;
  INPUT.reload = false;
  INPUT.interact = false;
  INPUT.inspect = false;
  INPUT.lookX = 0;
  INPUT.lookY = 0;
  INPUT.fallbackLook = false;
  INPUT.fallbackHasPos = false;
}

export function setupInput(canvas: HTMLCanvasElement): () => void {
  activeCanvas = canvas;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        KEY.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        KEY.back = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        KEY.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        KEY.right = true;
        break;
      case 'Space':
        if (G.running && !G.paused) {
          INPUT.jump = true;
          e.preventDefault();
        }
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        KEY.sprint = true;
        break;
      case 'KeyC':
      case 'ControlLeft':
        KEY.crouch = true;
        break;
      case 'KeyR':
        INPUT.reload = true;
        break;
      case 'KeyE':
        INPUT.interact = true;
        break;
      case 'KeyI':
        if (G.running && !G.paused) INPUT.inspect = true;
        break;
      case 'KeyG':
        throwGrenade();
        break;
      case 'KeyF':
        melee();
        break;
      case 'Digit1':
        switchWeapon(0);
        break;
      case 'Digit2':
        switchWeapon(1);
        break;
      case 'KeyQ':
        switchWeapon(player.slotIdx === 0 ? 1 : 0);
        break;
      case 'KeyV':
        if (G.running && !G.paused) toggleThirdPerson();
        break;
      case 'KeyP':
      case 'Escape':
        if (G.running) hooks.togglePause();
        break;
      case 'KeyM':
        SETTINGS.volume = SETTINGS.volume > 0 ? 0 : 0.65;
        Audio2.setVolume(SETTINGS.volume);
        break;
    }
  };

  const onKeyUp = (e: KeyboardEvent) => {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        KEY.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        KEY.back = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        KEY.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        KEY.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        KEY.sprint = false;
        break;
      case 'KeyC':
      case 'ControlLeft':
        KEY.crouch = false;
        break;
    }
  };

  const onMouseMove = (e: MouseEvent) => {
    if (INPUT.locked) {
      const mx = e.movementX || 0;
      const my = e.movementY || 0;
      if (mx || my) {
        INPUT.lookX += mx;
        INPUT.lookY += my;
        INPUT.lookSource = 'mouse';
      }
      return;
    }
    if (INPUT.fallbackLook && G.running && !G.paused) {
      if (!INPUT.fallbackHasPos) {
        INPUT.fallbackX = e.clientX;
        INPUT.fallbackY = e.clientY;
        INPUT.fallbackHasPos = true;
        return;
      }
      const dx = e.clientX - INPUT.fallbackX;
      const dy = e.clientY - INPUT.fallbackY;
      if (dx || dy) {
        INPUT.lookX += dx;
        INPUT.lookY += dy;
        INPUT.lookSource = 'mouse';
        INPUT.fallbackX = e.clientX;
        INPUT.fallbackY = e.clientY;
      }
    }
  };

  const onMouseDown = (e: MouseEvent) => {
    if (!INPUT.locked && !(INPUT.fallbackLook && G.running && !G.paused)) return;
    if (e.button === 0) {
      MOUSE.fire = true;
      INPUT.firePressed = true;
    }
    if (e.button === 2) MOUSE.aim = true;
  };

  const onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) MOUSE.fire = false;
    if (e.button === 2) MOUSE.aim = false;
  };

  const onContextMenu = (e: MouseEvent) => {
    if (G.running) e.preventDefault();
  };

  const onPointerLockChange = () => {
    const wasLocked = INPUT.locked;
    INPUT.locked = document.pointerLockElement === canvas;
    if (INPUT.locked) {
      INPUT.fallbackLook = false;
      INPUT.fallbackHasPos = false;
    } else if (wasLocked && G.running && !G.paused) {
      hooks.togglePause(true);
    }
  };

  const onCanvasClick = (e: MouseEvent) => {
    if (!INPUT.locked && G.running && !G.paused) {
      INPUT.fallbackLook = true;
      INPUT.fallbackHasPos = true;
      INPUT.fallbackX = e.clientX;
      INPUT.fallbackY = e.clientY;
      lockPointer(canvas);
    }
  };

  const onPointerLockError = () => {
    INPUT.locked = false;
    if (G.running && !G.paused) INPUT.fallbackLook = true;
  };

  document.addEventListener('keydown', onKeyDown);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('contextmenu', onContextMenu);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', onPointerLockError);
  canvas.addEventListener('click', onCanvasClick);

  return () => {
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mousedown', onMouseDown);
    document.removeEventListener('mouseup', onMouseUp);
    document.removeEventListener('contextmenu', onContextMenu);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('pointerlockerror', onPointerLockError);
    canvas.removeEventListener('click', onCanvasClick);
    activeCanvas = null;
  };
}

export function vibrateGamepad(duration = 120, strongMagnitude = 0.6, weakMagnitude = 0.5): void {
  if (typeof navigator === 'undefined') return;
  const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
  for (let i = 0; i < pads.length; i++) {
    const gp = pads[i] as Gamepad & {
      vibrationActuator?: {
        playEffect: (type: string, opts: { startDelay: number; duration: number; weakMagnitude: number; strongMagnitude: number }) => Promise<any>;
      };
    };
    if (gp && gp.vibrationActuator && typeof gp.vibrationActuator.playEffect === 'function') {
      try {
        void gp.vibrationActuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration,
          weakMagnitude,
          strongMagnitude,
        });
      } catch (e) {
        // ignore
      }
    }
  }
}

