import { RAINBOW } from "../design/tokens.ts";
import { startAudio } from "../engine/audio.ts";
import { canvas, view } from "../engine/view.ts";
import { popAt, slice } from "../features/round/flying.ts";
import { endStroke, strokeGiant } from "../features/round/giant.ts";
import { wipeMud } from "../features/round/mud.ts";
import { quitRound, skipToGiant } from "../features/round/round.ts";
import { tapSkyBody } from "../features/scenery/sun-and-moon.ts";
import { settingsAt } from "../features/settings/icon.ts";
import { explodeWordAt, sliceTitle } from "../features/title/title.ts";
import { buttons } from "../ui/button.ts";
import { endCuts, isCutting, updateSpeed } from "../world/cutting.ts";
import { sfx } from "../world/sounds.ts";
import { type Pointer, game, newPointer } from "../world/state.ts";

/** During a round, a fruit explodes under a finger that stays this long, without waiting for it to lift. In seconds. */
const TAP_TIME = 0.4;
/** Small fingers slide a little while they press. Further than this, it is not a tap, in base fruit radii. */
const TAP_SLIDE = 0.5;

/** For grown-ups: this many taps on the sun bring the giant fruit, or end the round. */
const SKIP_TAPS = 4;
const QUIT_TAPS = 5;
/** Between two of these taps, in seconds. Without another tap for this long, they are over. */
const SUN_TAP_GAP = 1;
let sunTaps = 0;
let lastSunTap = 0;

function countSunTap(): void {
  sunTaps = game.time - lastSunTap < SUN_TAP_GAP ? sunTaps + 1 : 1;
  lastSunTap = game.time;
  if (sunTaps < QUIT_TAPS) return;
  sunTaps = 0;
  quitRound();
}

/** Brings the giant fruit only once it is too late for the tap that would end the round instead. */
export function updateSunTaps(): void {
  if (game.phase !== "playing") sunTaps = 0;
  if (!sunTaps || game.time - lastSunTap < SUN_TAP_GAP) return;
  const isSkip = sunTaps === SKIP_TAPS;
  sunTaps = 0;
  if (isSkip) skipToGiant();
}

/** Slow taps count too: the fruit that was touched explodes, even if it has flown away from the finger since. */
export function updateTaps(): void {
  if (game.phase !== "playing") return;
  for (const pointer of game.pointers.values()) {
    const { tap } = pointer;
    // Not what was touched before the round: a word of the title, or the settings.
    if (!tap?.act || tap.phase !== "playing" || game.time - tap.time < TAP_TIME) continue;
    pointer.tap = null;
    // What has a cut gets cut, once the finger lifts.
    if (!isCutting(pointer)) tap.act();
  }
}

let nextColor = 0;
let lastSwish = 0;

/** What a tap does outside a round. */
export const tapAt = (x: number, y: number): (() => void) | null =>
  settingsAt(x, y) ?? explodeWordAt(x, y);

export function pointerDown(id: number, x: number, y: number): void {
  startAudio();
  if (buttons.some((button) => button.press(id, x, y))) return;
  const playing = game.phase === "playing";
  const act = playing ? popAt(x, y) : tapAt(x, y);
  const pointer = newPointer(x, y, (nextColor++ * 3) % RAINBOW.length);
  pointer.trail.push({ x, y, time: game.time });
  if (playing || act) pointer.tap = { x, y, time: game.time, phase: game.phase, act };
  game.pointers.set(id, pointer);
  if (!playing && !act) tapSkyBody(x, y);
}

export function pointerMove(id: number, x: number, y: number): void {
  if (buttons.some((button) => button.drag(id, x, y))) return;
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  const { R } = view;
  const distance = Math.hypot(x - pointer.x, y - pointer.y);
  if (distance < 3) return;
  updateSpeed(pointer, x, y);
  if (game.phase === "playing") {
    wipeMud(pointer.x, pointer.y, x, y);
    slice(pointer, pointer.x, pointer.y, x, y);
    strokeGiant(pointer, pointer.x, pointer.y, x, y);
  } else if (game.phase === "home") {
    sliceTitle(pointer, pointer.x, pointer.y, x, y);
  }
  if (pointer.tap && Math.hypot(x - pointer.tap.x, y - pointer.tap.y) > R * TAP_SLIDE)
    pointer.tap = null;
  const start = { x: pointer.x, y: pointer.y };
  pointer.x = x;
  pointer.y = y;
  // One point for each frame is enough to draw the trail.
  const { trail } = pointer;
  if (trail.length > 1 && trail[trail.length - 1].time === game.time) trail.pop();
  trail.push({ x, y, time: game.time });
  // How far it went since the last frame: there can be many moves in between.
  const before = trail[trail.length - 2] ?? start;
  if (Math.hypot(x - before.x, y - before.y) > R * 0.45 && game.time - lastSwish > 0.25) {
    lastSwish = game.time;
    sfx.swish();
  }
  if (trail.length > 26) trail.shift();
}

export function pointerUp(id: number): void {
  for (const button of buttons) button.release(id);
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  // What has a cut gets cut: this is not a tap.
  const tap = pointer.tap && !isCutting(pointer) ? pointer.tap : null;
  endStroke(pointer);
  endCuts(pointer);
  const playing = game.phase === "playing";
  // During a round, updateTaps() has already handled the fingers that stay on a fruit.
  if (tap && (!playing || game.time - tap.time < TAP_TIME)) {
    if (tap.act) tap.act();
    else if (playing && tapSkyBody(tap.x, tap.y)) countSunTap();
  }
  // The dot under the finger fades too.
  pointer.trail.push({ x: pointer.x, y: pointer.y, time: game.time });
  game.fadingTrails.push(pointer);
  game.pointers.delete(id);
}

/** The system took this touch back, for a gesture or a palm: it touches and cuts nothing. */
export function pointerCancel(id: number): void {
  for (const button of buttons) button.cancel(id);
  const pointer = game.pointers.get(id);
  if (pointer) Object.assign(pointer, { tap: null, crossings: [] } satisfies Partial<Pointer>);
  pointerUp(id);
}

/** Forgets every finger: after a resize, or when the page is hidden. */
export function cancelPointers(): void {
  game.pointers.clear();
  game.fadingTrails = [];
  for (const button of buttons) button.cancel();
}

export function listenToPointers(): void {
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    pointerDown(e.pointerId, e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", (e) => {
    e.preventDefault();
    // Every point between two frames, so that a fast cut keeps its curve.
    const all = e.getCoalescedEvents?.() ?? [];
    for (const { clientX, clientY } of all.length ? all : [e])
      pointerMove(e.pointerId, clientX, clientY);
  });
  window.addEventListener("pointerup", (e) => pointerUp(e.pointerId));
  window.addEventListener("pointercancel", (e) => pointerCancel(e.pointerId));
  // No scrolling, zooming or context menu. The settings need their touches, to be clicked.
  for (const type of ["touchstart", "touchmove"])
    canvas.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  for (const type of ["contextmenu", "gesturestart"])
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
}
