import "./style.css";
import { pauseAudio, startAudio } from "./audio.ts";
import { listenToMouse, updateCursor } from "./cursor.ts";
import { cancelPointers, listenToPointers } from "./input.ts";
import { draw, resize, step } from "./loop.ts";
import { initPlatform } from "./platform.ts";
import { initClouds } from "./scenery.ts";
import { measureFruits } from "./silhouette.ts";
import { buildEffectSprites } from "./sprites.ts";
import { launchTitle } from "./title.ts";
import { view } from "./view.ts";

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
await document.fonts.load("40px Lilita").catch(() => []);
resize();
measureFruits();
buildEffectSprites();
initClouds();
launchTitle();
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
