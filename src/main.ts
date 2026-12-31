import "./assets/style.css";
import { listenToMouse, updateCursor } from "./app/cursor.ts";
import { cancelPointers, listenToPointers } from "./app/input.ts";
import { draw, resize, step } from "./app/loop.ts";
import { FONT } from "./design/type.ts";
import { pauseAudio, startAudio } from "./engine/audio.ts";
import { initPlatform } from "./engine/platform.ts";
import { view } from "./engine/view.ts";
import { buildMud } from "./features/round/mud.ts";
import { initClouds } from "./features/scenery/clouds.ts";
import { buildStickers } from "./world/stickers.ts";

/**
 * A rotation sends many resize events. Everything is repainted once, after the last one: repainting for each fills
 * the memory with images, and Firefox then stays slow for good. Until then, the picture is stretched.
 */
const RESIZE_DELAY = 150;
let resizeTimer = 0;

let last = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  // Slow devices get slow motion rather than jumps.
  const dt = Math.min(0.045, (now - last) / 1000);
  last = now;
  if (document.hidden || !view.W) return;
  step(dt);
  draw();
  updateCursor();
}

// The numbers are drawn on the canvas, so the font has to be there first.
await document.fonts.load(`40px ${FONT}`).catch(() => []);
resize();
buildStickers();
buildMud();
initClouds();
startAudio();
listenToPointers();
listenToMouse();
initPlatform();
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(() => {
    resize();
    // Resizing empties the canvas: fill it at once, or it could show black.
    if (view.W) draw();
  }, RESIZE_DELAY);
});
document.addEventListener("visibilitychange", () => {
  cancelPointers();
  pauseAudio(document.hidden);
});
requestAnimationFrame(frame);
