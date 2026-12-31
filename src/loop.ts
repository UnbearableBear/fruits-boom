import { buttons } from "./buttons.ts";
import { drawCocktail, updateCocktail } from "./cocktail.ts";
import { drawDancers } from "./dancers.ts";
import { drawFireworks, drawParticles, updateFireworks, updateParticles } from "./effects.ts";
import { drawFace, drawFlies, drawSickFace, drawStink } from "./faces.ts";
import { buildFruitSprites } from "./fruits.ts";
import {
  explosionButton,
  drawGiant,
  drawPieces,
  drawSwelling,
  resizeGiant,
  updatePieces,
  updateSwelling,
} from "./giant.ts";
import { drawCountdown, playButton, drawTrail } from "./hud.ts";
import { cancelPointers } from "./input.ts";
import { fallSpeed, updateCountdown, updateSpawner } from "./round.ts";
import {
  buildScenery,
  drawGround,
  drawRainbow,
  drawSky,
  drawSunAndMoon,
  updateScenery,
} from "./scenery.ts";
import { drawSettings, updatePanel } from "./settings-panel.ts";
import { forgetSizedSprites, mudSprites } from "./sprites.ts";
import { drawTitle, updateTitle } from "./title.ts";
import { type FlyingFruit, type FruitHalf, game } from "./state.ts";
import { clamp, context2d, makeCanvas } from "./util.ts";
import { fitToWindow, g, view } from "./view.ts";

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

function updateFruits(dt: number): void {
  const { W, H } = view;
  const T = game.time;
  for (const fruit of game.fruits) {
    const r = fruit.kind.radius;
    fruit.vy += fruit.gravity * dt;
    fruit.x += fruit.vx * dt;
    fruit.y += fruit.vy * dt;
    fruit.angle = Math.sin(T * fruit.wobble * 0.6 + fruit.phase) * 0.22;
    if ((fruit.x < r && fruit.vx < 0) || (fruit.x > W - r && fruit.vx > 0)) fruit.vx *= -0.6;
    if (fruit.vy > 0 && fruit.y > H + r * 1.2) {
      fruit.dead = true;
      if (game.phase === "playing" && !fruit.kind.rotten) game.streak = 0;
    }
  }
  game.fruits = game.fruits.filter((f) => !f.dead);
  const gravity = fallSpeed() * 1.7;
  for (const half of game.halves) {
    half.vy += gravity * dt;
    half.x += half.vx * dt;
    half.y += half.vy * dt;
    half.angle += half.spin * dt;
  }
  game.halves = game.halves.filter((h) => h.y < H + h.kind.radius * 2);
}

function updateStains(dt: number): void {
  for (const stain of [...game.mud, ...game.splats]) {
    stain.time += dt;
    if (stain.time > 0) stain.life -= dt;
  }
  game.mud = game.mud.filter((m) => m.life > 0);
  game.splats = game.splats.filter((s) => s.life > 0);
}

/** Advances the game by `dt` seconds. */
export function step(dt: number): void {
  game.time += dt;
  game.phaseTime += dt;
  updateMoods(dt);
  updatePanel(dt);
  for (const button of buttons) button.update(dt);
  updateSwelling(dt);
  updateScenery(dt);
  game.shake = Math.max(0, game.shake - dt);
  updatePieces(dt);
  if (game.phase === "results") updateCocktail(dt);
  updateTitle(dt);
  if (game.phase === "playing") {
    if (game.countdown > 0) updateCountdown(dt);
    else updateSpawner(dt);
  }
  updateFruits(dt);
  updateParticles(dt);
  updateStains(dt);
  updateFireworks(dt);
}

function drawSplats(): void {
  for (const splat of game.splats) {
    if (splat.time < 0) continue;
    const size = splat.size * Math.min(1, 0.4 + splat.time * 7);
    g.save();
    g.globalAlpha = 0.75 * clamp(splat.life / 1.4, 0, 1);
    g.translate(splat.x, splat.y + Math.max(0, splat.time - 0.4) * view.H * 0.025);
    g.rotate(splat.angle);
    g.drawImage(splat.image, -size / 2, -size / 2, size, size);
    g.restore();
  }
}

/** Its side of the cut fruit, painted once: a tilted mask on every frame is slow. */
function paintHalf({ kind, cutAngle, cutOffset, side }: FruitHalf): HTMLCanvasElement {
  const { width } = kind.inside;
  const unit = width / 3;
  const image = makeCanvas(width, width);
  const c = context2d(image);
  c.translate(width / 2, width / 2);
  c.rotate(cutAngle);
  c.beginPath();
  c.rect(-width, cutOffset * unit - (side > 0 ? 0 : width), width * 2, width);
  c.clip();
  c.rotate(-cutAngle);
  c.drawImage(kind.inside, -width / 2, -width / 2);
  return image;
}

function drawHalf(half: FruitHalf): void {
  const { radius } = half.kind;
  const size = radius * 3;
  g.save();
  g.translate(half.x, half.y);
  g.rotate(half.angle);
  g.translate(-half.cx * radius, -half.cy * radius);
  half.image ??= paintHalf(half);
  g.drawImage(half.image, -size / 2, -size / 2, size, size);
  g.restore();
}

function drawFruit(fruit: FlyingFruit): void {
  const { kind } = fruit;
  const size = kind.radius * 3;
  const squash = 1 + 0.02 * Math.sin(game.time * 4 + fruit.phase);
  if (kind.rotten) drawStink(fruit);
  g.save();
  g.translate(fruit.x, fruit.y);
  g.rotate(fruit.angle);
  g.scale(squash, 2 - squash);
  g.drawImage(kind.whole, -size / 2, -size / 2, size, size);
  if (kind.rotten) {
    drawSickFace(fruit);
  } else {
    const nearTop = fruit.vy < 0 && fruit.vy > -0.25 * view.H;
    drawFace({ ...fruit, kind }, nearTop ? "wow" : "smile");
  }
  g.restore();
  if (kind.rotten) drawFlies(fruit);
}

function drawMud(): void {
  for (const mud of game.mud) {
    if (mud.time < 0) continue;
    const size = mud.size * Math.min(1, 0.3 + mud.time * 8);
    g.save();
    g.globalAlpha = clamp(mud.life / 1.6, 0, 1) * 0.97;
    g.translate(mud.x, mud.y + mud.time * view.H * 0.012);
    g.drawImage(mudSprites[mud.sprite], -size / 2, -size / 2, size, size);
    g.restore();
  }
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
  drawSplats();
  game.halves.forEach(drawHalf);
  // Rotten fruits go in front.
  game.fruits.sort((a, b) => Number(a.kind.rotten) - Number(b.kind.rotten));
  game.fruits.forEach(drawFruit);
  drawGiant();
  drawSwelling();
  drawPieces();
  drawDancers();
  drawParticles();
  g.setTransform(D, 0, 0, D, 0, 0);
  explosionButton.draw();
  drawCountdown();
  drawMud();
  drawTitle();
  drawCocktail();
  playButton.draw();
  drawSettings();
  for (const pointer of game.pointers.values()) drawTrail(pointer);
  game.fadingTrails.forEach(drawTrail);
  game.fadingTrails = game.fadingTrails.filter((p) => p.trail.length > 1);
}

/** Adapts everything to the window, including a round in progress. */
export function resize(): void {
  const change = fitToWindow();
  if (!change) return;
  const { kx, ky } = change;
  buildFruitSprites();
  forgetSizedSprites();
  buildScenery();
  for (const moving of [...game.fruits, ...game.halves]) {
    moving.vx *= kx;
    moving.vy *= ky;
  }
  for (const fruit of game.fruits) fruit.gravity *= ky;
  for (const queued of game.queue) {
    queued.x *= kx;
    queued.height *= ky;
    queued.vx *= kx;
  }
  const { fruits, halves, particles, splats, mud, fireworks, pieces } = game;
  for (const thing of [
    ...fruits,
    ...halves,
    ...particles,
    ...splats,
    ...mud,
    ...fireworks,
    ...pieces,
  ]) {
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
