import { forgetSizedSprites } from "../engine/sprites.ts";
import { fitToWindow, g, view } from "../engine/view.ts";
import { drawCocktail, updateCocktail } from "../features/results/cocktail.ts";
import { drawCountdown, updateCountdown } from "../features/round/countdown.ts";
import { drawFruit, forgetPops, preparePops, updateFruits } from "../features/round/flying.ts";
import { drawGiant, explosionButton, resizeGiant } from "../features/round/giant.ts";
import { drawMud, updateStains } from "../features/round/mud.ts";
import { updateSpawner } from "../features/round/round.ts";
import { updateClouds } from "../features/scenery/clouds.ts";
import { buildScenery, drawGround, drawSky } from "../features/scenery/landscape.ts";
import { drawRainbow } from "../features/scenery/rainbow.ts";
import { drawSunAndMoon, updateSkyBody } from "../features/scenery/sun-and-moon.ts";
import { drawSettings } from "../features/settings/drawing.ts";
import { updatePanel } from "../features/settings/panel.ts";
import { drawTitle, updateTitle } from "../features/title/title.ts";
import { clamp } from "../lib/math.ts";
import { buttons } from "../ui/button.ts";
import { updateCuts } from "../world/cutting.ts";
import {
  drawPieces,
  drawSwelling,
  updatePieces,
  updateSwellings,
} from "../world/explosion/swelling.ts";
import { drawFireworks, updateFireworks } from "../world/fireworks.ts";
import { buildFruitSprites } from "../world/fruits/fruits.ts";
import { drawParticles, updateParticles } from "../world/particles.ts";
import { game } from "../world/state.ts";
import { cancelPointers } from "./input.ts";
import { playButton, playButtonPlace } from "./play-button.ts";
import { drawTrail } from "./trail.ts";

/** How long the night party lasts on the results screen. */
const PARTY_LENGTH = 24;
/** How long the sun and the moon take to swap, in seconds. */
const DUSK = 2;
const DAWN = 4;

function updateMoods(dt: number): void {
  const results = game.phase === "results";
  const party = results && game.phaseTime < PARTY_LENGTH;
  game.night += ((party ? 1 : 0) - game.night) * Math.min(1, dt * (party ? 5 : 1.1));
  game.moon = clamp(game.moon + (party ? dt / DUSK : -dt / DAWN), 0, 1);
  game.rainbow += ((results ? 1 : 0) - game.rainbow) * Math.min(1, dt * 3);
  game.sunJoy = Math.max(0, game.sunJoy - dt);
  game.disgust = Math.max(0, game.disgust - dt);
  game.goFlash = Math.max(0, game.goFlash - dt);
}

/** Advances the game by `dt` seconds. */
export function step(dt: number): void {
  game.time += dt;
  game.phaseTime += dt;
  updateMoods(dt);
  updatePanel(dt);
  for (const button of buttons) button.update(dt);
  updateCuts();
  updateSwellings(dt);
  updateSkyBody(dt);
  updateClouds(dt);
  game.shake = Math.max(0, game.shake - dt);
  updatePieces(dt);
  if (game.phase === "results") updateCocktail(dt);
  updateTitle(dt);
  if (game.phase === "playing") {
    preparePops();
    if (game.countdown > 0) updateCountdown(dt);
    else updateSpawner(dt);
  }
  updateFruits(dt);
  updateParticles(dt);
  updateStains(dt);
  updateFireworks(dt);
}

export function draw(): void {
  const { D, R } = view;
  const T = game.time;
  g.setTransform(D, 0, 0, D, 0, 0);
  g.globalAlpha = 1;
  drawSky();
  if (game.shake > 0) {
    g.translate(Math.sin(T * 60) * game.shake * R * 0.22, Math.cos(T * 71) * game.shake * R * 0.18);
  }
  drawRainbow();
  drawSunAndMoon();
  // Fireworks stay behind the landscape.
  drawFireworks();
  drawGround();
  // Rotten fruits go in front.
  game.fruits.sort((a, b) => Number(a.kind.rotten) - Number(b.kind.rotten));
  game.fruits.forEach(drawFruit);
  drawGiant();
  game.swellings.forEach(drawSwelling);
  drawPieces();
  drawParticles();
  g.setTransform(D, 0, 0, D, 0, 0);
  explosionButton.draw();
  drawCountdown();
  drawMud();
  drawTitle(playButtonPlace());
  drawCocktail();
  playButton.draw();
  for (const pointer of game.pointers.values()) drawTrail(pointer);
  game.fadingTrails.forEach(drawTrail);
  // Over the trails: the title also slashes itself.
  drawSettings();
  game.fadingTrails = game.fadingTrails.filter((p) => p.trail.length > 1);
}

/** Adapts everything to the window, including a round in progress. */
export function resize(): void {
  const change = fitToWindow();
  if (!change) return;
  const { kx, ky } = change;
  buildFruitSprites();
  forgetPops();
  forgetSizedSprites();
  buildScenery();
  for (const fruit of game.fruits) {
    fruit.vx *= kx;
    fruit.vy *= ky;
    fruit.gravity *= ky;
  }
  for (const queued of game.queue) {
    queued.x *= kx;
    queued.height *= ky;
    queued.vx *= kx;
  }
  const { fruits, particles, mud, fireworks, pieces } = game;
  for (const thing of [...fruits, ...particles, ...mud, ...fireworks, ...pieces]) {
    thing.x *= kx;
    thing.y *= ky;
  }
  for (const rocket of game.rockets) {
    rocket.startX *= kx;
    rocket.endX *= kx;
    rocket.endY *= ky;
  }
  resizeGiant();
  cancelPointers();
}
