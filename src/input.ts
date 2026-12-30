import { sfx, startAudio } from "./audio.ts";
import { tapDancer } from "./dancers.ts";
import { endStroke, pressExplosionButton, strokeGiant } from "./giant.ts";
import { playButton } from "./hud.ts";
import { startRound } from "./round.ts";
import { tapScenery } from "./scenery.ts";
import { dragPanel, pressPanel, releasePanel } from "./settings-panel.ts";
import { slice, wipeMud } from "./slicing.ts";
import { type Pointer, game } from "./state.ts";
import { RAINBOW } from "./util.ts";
import { canvas, view } from "./view.ts";

let nextColor = 0;
let lastSwish = 0;

export function pointerDown(id: number, x: number, y: number): void {
  startAudio();
  if (pressPanel(id, x, y)) return;
  const playing = game.phase === "playing";
  if (playing && pressExplosionButton(x, y)) return;
  const pointer: Pointer = {
    x,
    y,
    trail: [{ x, y, time: game.time }],
    color: (nextColor++ * 3) % RAINBOW.length,
    crossings: [],
    cuts: 0,
    tap: null,
    stroke: null,
  };
  game.pointers.set(id, pointer);
  if (!playing) {
    const button = playButton();
    if (game.buttonTime > 0.5 && Math.hypot(x - button.x, y - button.y) < button.r * 1.12)
      startRound();
    else if (!tapDancer(x, y)) tapScenery(x, y);
    return;
  }
  let onFruit = false;
  for (const fruit of game.fruits) {
    if (Math.hypot(x - fruit.x, y - fruit.y) >= fruit.kind.radius * 1.05 || fruit.tickle > 0)
      continue;
    fruit.tickle = 0.7;
    onFruit = true;
  }
  const { giant } = game;
  const onGiant = giant && Math.hypot(x - giant.x, y - giant.y) < giant.kind.radius * 1.1;
  if (onFruit || !onGiant) pointer.tap = { x, y, time: game.time, onFruit };
}

export function pointerMove(id: number, x: number, y: number): void {
  if (dragPanel(id, x)) return;
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  const { R } = view;
  const distance = Math.hypot(x - pointer.x, y - pointer.y);
  if (distance < 3) return;
  if (game.phase === "playing") {
    wipeMud(pointer.x, pointer.y, x, y);
    slice(pointer, pointer.x, pointer.y, x, y);
    strokeGiant(pointer, pointer.x, pointer.y, x, y);
    if (distance > R * 0.45 && game.time - lastSwish > 0.25) {
      lastSwish = game.time;
      sfx.swish();
    }
  }
  if (pointer.tap && Math.hypot(x - pointer.tap.x, y - pointer.tap.y) > R * 0.25)
    pointer.tap = null;
  pointer.x = x;
  pointer.y = y;
  pointer.trail.push({ x, y, time: game.time });
  if (pointer.trail.length > 26) pointer.trail.shift();
}

export function pointerUp(id: number): void {
  releasePanel(id);
  const pointer = game.pointers.get(id);
  if (!pointer) return;
  endStroke(pointer);
  const { tap } = pointer;
  if (tap && game.phase === "playing" && game.time - tap.time < 0.4) {
    if (tap.onFruit) sfx.giggle();
    else tapScenery(tap.x, tap.y);
  }
  game.fadingTrails.push(pointer);
  game.pointers.delete(id);
}

export function listenToPointers(): void {
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    pointerDown(e.pointerId, e.clientX, e.clientY);
  });
  canvas.addEventListener("pointermove", (e) => {
    e.preventDefault();
    pointerMove(e.pointerId, e.clientX, e.clientY);
  });
  for (const type of ["pointerup", "pointercancel"] as const) {
    window.addEventListener(type, (e) => pointerUp(e.pointerId));
  }
  // No scrolling, zooming or context menu.
  for (const type of ["touchstart", "touchmove", "contextmenu", "gesturestart"]) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
}
