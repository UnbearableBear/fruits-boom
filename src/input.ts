import { sfx, startAudio } from "./audio.ts";
import { buttons } from "./buttons.ts";
import { endStroke, strokeGiant } from "./giant.ts";
import { tapSkyBody } from "./scenery.ts";
import { popAt } from "./pop.ts";
import { cancelPanelPress, dragPanel, pressPanel, releasePanel } from "./settings-panel.ts";
import { endCuts, slice, wipeMud } from "./slicing.ts";
import { type Pointer, game } from "./state.ts";
import { explodeWordAt, sliceTitle } from "./title.ts";
import { RAINBOW } from "./util.ts";
import { canvas, view } from "./view.ts";

let nextColor = 0;
let lastSwish = 0;

export function pointerDown(id: number, x: number, y: number): void {
  startAudio();
  if (pressPanel(id, x, y)) return;
  if (buttons.some((button) => button.press(id, x, y))) return;
  const playing = game.phase === "playing";
  const explode = playing ? popAt(x, y) : explodeWordAt(x, y);
  const pointer: Pointer = {
    x,
    y,
    trail: [{ x, y, time: game.time }],
    color: (nextColor++ * 3) % RAINBOW.length,
    crossings: [],
    cuts: 0,
    tap: playing || explode ? { x, y, time: game.time, explode } : null,
    stroke: null,
  };
  game.pointers.set(id, pointer);
  if (!playing && !explode) tapSkyBody(x, y);
}

export function pointerMove(id: number, x: number, y: number): void {
  if (dragPanel(id, x, y) || buttons.some((button) => button.drag(id, x, y))) return;
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  const { R } = view;
  const distance = Math.hypot(x - pointer.x, y - pointer.y);
  if (distance < 3) return;
  if (game.phase === "playing") {
    wipeMud(pointer.x, pointer.y, x, y);
    slice(pointer, pointer.x, pointer.y, x, y);
    strokeGiant(pointer, pointer.x, pointer.y, x, y);
  } else if (game.phase === "home") {
    sliceTitle(pointer, pointer.x, pointer.y, x, y);
  }
  if (distance > R * 0.45 && game.time - lastSwish > 0.25) {
    lastSwish = game.time;
    sfx.swish();
  }
  if (pointer.tap && Math.hypot(x - pointer.tap.x, y - pointer.tap.y) > R * 0.25)
    pointer.tap = null;
  pointer.x = x;
  pointer.y = y;
  // One point for each frame is enough to draw the trail.
  const { trail } = pointer;
  if (trail.length > 1 && trail[trail.length - 1].time === game.time) trail.pop();
  trail.push({ x, y, time: game.time });
  if (pointer.trail.length > 26) pointer.trail.shift();
}

export function pointerUp(id: number): void {
  releasePanel(id);
  for (const button of buttons) button.release(id);
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  endStroke(pointer);
  endCuts(pointer);
  const { tap } = pointer;
  if (tap?.explode) tap.explode();
  else if (tap && game.phase === "playing" && game.time - tap.time < 0.4) tapSkyBody(tap.x, tap.y);
  game.fadingTrails.push(pointer);
  game.pointers.delete(id);
}

/** Forgets every finger: after a resize, or when the page is hidden. */
export function cancelPointers(): void {
  game.pointers.clear();
  game.fadingTrails = [];
  cancelPanelPress();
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
  window.addEventListener("pointercancel", (e) => {
    cancelPanelPress(e.pointerId);
    for (const button of buttons) button.cancel(e.pointerId);
    pointerUp(e.pointerId);
  });
  // No scrolling, zooming or context menu.
  for (const type of ["touchstart", "touchmove", "contextmenu", "gesturestart"]) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
}
