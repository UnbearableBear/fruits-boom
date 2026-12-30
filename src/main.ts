import "./style.css";
import { pauseAudio, startAudio } from "./audio.ts";
import { listenToPointers } from "./input.ts";
import { draw, resize, step } from "./loop.ts";
import { initPlatform } from "./platform.ts";
import { initClouds } from "./scenery.ts";
import { buildEffectSprites } from "./sprites.ts";
import { game } from "./state.ts";
import { view } from "./view.ts";

let last = 0;

function frame(now: number): void {
  requestAnimationFrame(frame);
  // Slow devices get slow motion rather than jumps.
  const dt = Math.min(0.045, (now - last) / 1000);
  last = now;
  if (document.hidden || !view.W) return;
  step(dt);
  draw();
}

// The numbers are drawn on the canvas, so the font has to be there first.
await document.fonts.load("40px Lilita").catch(() => []);
resize();
buildEffectSprites();
initClouds();
startAudio();
listenToPointers();
initPlatform();
window.addEventListener("resize", resize);
document.addEventListener("visibilitychange", () => {
  game.pointers.clear();
  pauseAudio(document.hidden);
});
requestAnimationFrame(frame);
