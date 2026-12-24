import type { CarInput } from '../sim/car.ts';

const keys = new Set<string>();
const pressed = new Set<string>(); // edge-triggered, cleared each frame

addEventListener('keydown', (e) => {
  if ((e.target as HTMLElement)?.closest?.('.lil-gui')) return;
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('keydown', () => useDevice('kb'));
addEventListener('pointerdown', () => useDevice('kb'));
addEventListener('blur', () => keys.clear());

const down = (...codes: string[]) => codes.some((c) => keys.has(c));

export function wasPressed(code: string): boolean {
  return pressed.has(code);
}

let padPrev: boolean[] = [];
let padNow: boolean[] = [];

/** The device the player used last: the screen shows its keys or buttons only (body[data-input] = 'kb' | 'pad'). */
export let device: 'kb' | 'pad' = 'kb';
function useDevice(d: 'kb' | 'pad'): void {
  if (device === d) return;
  device = d;
  document.body.dataset.input = d;
}
document.body.dataset.input = device;

/** "Volver al camino": T / Backspace, or a tap on the pad's View button (8). */
export function backToRoadPressed(): boolean {
  return wasPressed('KeyT') || wasPressed('Backspace') || viewTap;
}
/** "Enderezar": R, or holding View for 0.6 s. */
export function unflipPressed(): boolean {
  return wasPressed('KeyR') || viewHold;
}
let viewT = 0, viewTap = false, viewHold = false, viewDone = false;

/** A short rumble on the Xbox pad (crashes, landings): only while playing with it. */
export function rumble(strong: number, weak: number, ms: number): void {
  if (device !== 'pad') return;
  const pad = navigator.getGamepads?.().find((p) => p) as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | undefined;
  pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {});
}

/** "OK" button: Enter, Space, or the gamepad's A / Start (edge-triggered). */
export function confirmPressed(): boolean {
  const edge = (i: number) => padNow[i] && !padPrev[i];
  return wasPressed('Enter') || wasPressed('Space') || wasPressed('NumpadEnter') || edge(0) || edge(9);
}

/** Pause toggle: Esc, P or the gamepad's Start (edge-triggered). */
export function pausePressed(): boolean {
  return wasPressed('Escape') || wasPressed('KeyP') || (!!padNow[9] && !padPrev[9]);
}

/** The offer card (one at a time, user 2026-12-23 "como Uber"): take it with E / Enter or the gamepad's Y. (A is the
 *  handbrake.) */
export function offerAcceptPressed(): boolean {
  return wasPressed('KeyE') || wasPressed('Enter') || wasPressed('NumpadEnter') || (!!padNow[3] && !padPrev[3]);
}

/** Pass on it, the next one comes: Q or the gamepad's B. */
export function offerNextPressed(): boolean {
  return wasPressed('KeyQ') || (!!padNow[1] && !padPrev[1]);
}

/** The radio's dial (user 2026-12-24): N next (Shift+N back), or the pad's d-pad → / ←. 0 = nothing. */
export function radioPressed(): 1 | -1 | 0 {
  if (wasPressed('KeyN')) return down('ShiftLeft', 'ShiftRight') ? -1 : 1;
  if (padNow[15] && !padPrev[15]) return 1;
  if (padNow[14] && !padPrev[14]) return -1;
  return 0;
}

export function endFrame(dt = 1 / 60): void {
  pressed.clear();
  padPrev = padNow;
  const pad = navigator.getGamepads?.().find((p) => p);
  padNow = pad ? pad.buttons.map((b) => b.pressed) : [];
  if (pad && (padNow.some((b) => b) || pad.axes.some((a) => Math.abs(a) > 0.5))) useDevice('pad');
  // View: a tap = back to the road (on release), held 0.6 s = unflip (once)
  viewTap = viewHold = false;
  if (padNow[8]) {
    viewT += dt;
    if (viewT >= 0.6 && !viewDone) (viewHold = true), (viewDone = true);
  } else {
    if (padPrev[8] && !viewDone) viewTap = true;
    viewT = 0;
    viewDone = false;
  }
}

export function readInput(): CarInput {
  let throttle = (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);
  let steer = (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
  let handbrake = down('Space');

  // gamepad: left stick steers, RT/LT throttle/brake, A or RB handbrake
  const pad = navigator.getGamepads?.().find((p) => p);
  if (pad) {
    const sx = pad.axes[0] ?? 0;
    if (Math.abs(sx) > 0.12) steer = Math.sign(sx) * ((Math.abs(sx) - 0.12) / 0.88);
    const rt = pad.buttons[7]?.value ?? 0;
    const lt = pad.buttons[6]?.value ?? 0;
    if (rt > 0.05 || lt > 0.05) throttle = rt - lt;
    if (pad.buttons[0]?.pressed || pad.buttons[5]?.pressed) handbrake = true;
  }
  return { throttle, steer, handbrake };
}

/** A gamepad button went down this frame (UI 2's menus: 0 A, 1 B, 12–15 d-pad up/down/left/right). */
export function padEdge(i: number): boolean {
  return !!padNow[i] && !padPrev[i];
}

/** The left stick, for menu navigation. */
export function padStick(): { x: number; y: number } {
  const pad = navigator.getGamepads?.().find((p) => p);
  return { x: pad?.axes[0] ?? 0, y: pad?.axes[1] ?? 0 };
}
