import { duration, easeOutBack, progress } from "../../design/motion.ts";
import { GLASS_JUICE, GLASS_SURFACE, glassColors, parasolColors } from "../../design/pictures.ts";
import { glassSize } from "../../design/sizes.ts";
import { drawDisc, drawStill, sizedSprite } from "../../engine/sprites.ts";
import { fitScreen, g, isPortrait, view } from "../../engine/view.ts";
import { type Context, context2d, makeCanvas } from "../../lib/canvas.ts";
import { mixColors } from "../../lib/color.ts";
import { TAU, clamp } from "../../lib/math.ts";
import { sfx } from "../../world/sounds.ts";
import { cutShare, game } from "../../world/state.ts";

/* The result of a round: a tall glass that fills with juice, up to the share of the fruits that were cut. */

const FILL_START = 0.35;
/** Time to fill the whole glass, in seconds. */
const FILL_TIME = 3;
/** Above this share, the glass gets a cocktail parasol. */
const PARASOL_SHARE = 0.8;
const PARASOL_DELAY = 0.2;
const DRIPS = 14;

/* Shape of the glass. The unit is its height, from the middle of its foot. Up is negative. */
const TOP = 0.21;
const FOOT = 0.15;
/** Height of the circles seen from the side. */
const FLAT = 0.17;
const WALL = 0.022;
const GLASS_LINE = 0.016;
const JUICE_BOTTOM = -0.07;
const JUICE_TOP = -0.92;

const halfWidth = (y: number) => FOOT + (TOP - FOOT) * -y;
const surfaceY = (level: number) => JUICE_BOTTOM + (JUICE_TOP - JUICE_BOTTOM) * level;

const pouredAt = (time: number) => clamp((time - FILL_START) / FILL_TIME, 0, cutShare());

/** How full the glass is, from 0 to 1. */
export const juiceLevel = () => (game.phase === "results" ? pouredAt(game.phaseTime) : 0);

function parasolAge(time = game.phaseTime): number {
  const share = cutShare();
  return share > PARASOL_SHARE ? time - FILL_START - share * FILL_TIME - PARASOL_DELAY : -1;
}

export const hasParasol = () => game.phase === "results" && parasolAge() > 0;

export function updateCocktail(dt: number): void {
  const before = game.phaseTime - dt;
  if (Math.floor(pouredAt(before) * DRIPS) < Math.floor(juiceLevel() * DRIPS)) sfx.drip();
  if (parasolAge(before) <= 0 && hasParasol()) sfx.parasol();
}

function glassPlace(): { x: number; bottom: number; h: number } {
  const { W, H } = view;
  return { x: W / 2, bottom: H * (isPortrait() ? 0.54 : 0.565), h: fitScreen(glassSize) };
}

/** The outline of the glass, or of the juice, between two heights. */
function sides(c: Context, top: number, bottom: number, inset: number): void {
  const a = halfWidth(top) - inset;
  const b = halfWidth(bottom) - inset;
  c.beginPath();
  c.moveTo(-a, top);
  c.lineTo(-b, bottom);
  c.ellipse(0, bottom, b, b * FLAT, 0, Math.PI, 0, true);
  c.lineTo(a, top);
}

function paintBack(c: Context): void {
  sides(c, -1, 0, 0);
  c.ellipse(0, -1, TOP, TOP * FLAT, 0, 0, Math.PI, true);
  c.fillStyle = glassColors.back;
  c.fill();
  // The thick foot
  sides(c, JUICE_BOTTOM + 0.015, 0, 0);
  c.fillStyle = glassColors.foot;
  c.fill();
  // The far side of the rim: what is in the glass passes in front of it.
  c.strokeStyle = glassColors.edge;
  c.lineWidth = GLASS_LINE;
  c.beginPath();
  c.ellipse(0, -1, TOP, TOP * FLAT, 0, Math.PI, TAU);
  c.stroke();
}

function paintFront(c: Context): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = glassColors.edge;
  c.lineWidth = GLASS_LINE;
  sides(c, -1, 0, 0);
  c.stroke();
  c.beginPath();
  c.ellipse(0, -1, TOP, TOP * FLAT, 0, 0, Math.PI);
  c.stroke();
  // Reflections
  for (const [x, top, bottom, width] of [
    [-0.72, -0.86, -0.3, 0.026],
    [-0.72, -0.22, -0.16, 0.026],
    [0.78, -0.86, -0.6, 0.014],
  ]) {
    c.strokeStyle = glassColors.shine;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x * halfWidth(top), top);
    c.lineTo(x * halfWidth(bottom), bottom);
    c.stroke();
  }
}

/** The color of the surface at some level: like the juice there, but lighter. */
function surfaceColor(level: number): string {
  const step = Math.round(level * 6) / 3;
  const i = step < 1 ? 0 : 1;
  return mixColors(GLASS_SURFACE[i], GLASS_SURFACE[i + 1], step - i);
}

/** Draws the juice from one image of a full glass, cropped at its level. */
function drawJuice(level: number, h: number): void {
  const { D } = view;
  const unit = h * D;
  const width = Math.ceil(TOP * 2 * unit);
  // Some room under the juice, for its round bottom.
  const height = Math.ceil((JUICE_BOTTOM + 0.04 - JUICE_TOP) * unit);
  const image = sizedSprite(`juice ${width}`, () => {
    const canvas = makeCanvas(width, height);
    const c = context2d(canvas);
    c.translate(width / 2, 0);
    c.scale(unit, unit);
    c.translate(0, -JUICE_TOP);
    const colors = c.createLinearGradient(0, JUICE_BOTTOM, 0, JUICE_TOP);
    GLASS_JUICE.forEach((color, i) => colors.addColorStop(i / (GLASS_JUICE.length - 1), color));
    c.fillStyle = colors;
    sides(c, JUICE_TOP, JUICE_BOTTOM, WALL);
    c.fill();
    return canvas;
  });
  const y = surfaceY(level);
  const hidden = Math.min(height - 1, Math.round((y - JUICE_TOP) * unit));
  const shown = height - hidden;
  g.drawImage(image, 0, hidden, width, shown, -width / 2 / D, y * h, width / D, shown / D);
  // Bubbles, then the surface, which moves a little more while the juice is poured.
  const depth = JUICE_BOTTOM - y;
  for (let i = 0; i < 5; i++) {
    const rise = (game.time * (0.1 + 0.02 * i) + i * 0.37) % 1;
    const x = Math.sin(i * 2.4 + rise * 5) * FOOT * 0.62;
    if (depth > 0.08) drawDisc(glassColors.bubble, x * h, (JUICE_BOTTOM - depth * rise) * h, h * (0.006 + 0.002 * (i % 3))); // prettier-ignore
  }
  const a = (halfWidth(y) - WALL) * h;
  const pouring = level < cutShare();
  const wave = 1 + (pouring ? 0.16 : 0.05) * Math.sin(game.time * (pouring ? 16 : 3));
  drawDisc(surfaceColor(level), 0, y * h, a, a * FLAT * wave);
}

/** Drops of juice falling into the glass while it fills. */
function drawDrips(level: number, h: number): void {
  if (game.phaseTime < 0.1 || level >= cutShare()) return;
  const surface = surfaceY(level);
  const from = -1.28;
  for (let i = 0; i < 6; i++) {
    const fall = (game.phaseTime * 2.2 + i / 6) % 1;
    const y = from + (surface - from) * fall * fall;
    const r = h * (0.016 + 0.006 * (i % 3));
    drawDisc(GLASS_JUICE[i % 3], Math.sin(i * 2.1) * 0.05 * h, y * h, r, r * (1 + fall * 0.7));
  }
}

const PARASOL = 0.23;
/** Its stick goes from the lower right of the juice to the canopy, on the left above the rim. */
const STICK = {
  x: 0.115,
  y: -0.26,
  length: 0.92,
  lean: -0.36,
};
const PARASOL_LINE = 0.007;
const STICK_WIDTH = 0.018;

/** The canopy of a paper parasol, from the middle of its lower edge. */
function paintCanopy(c: Context): void {
  const a = PARASOL;
  const top = -a * 0.62;
  c.lineCap = "round";
  c.lineJoin = "round";
  const edges = [-1, -0.68, -0.24, 0.24, 0.68, 1].map((x) => x * a);
  c.strokeStyle = parasolColors.outline;
  c.lineWidth = PARASOL_LINE;
  for (let i = 0; i < edges.length - 1; i++) {
    const [left, right] = [edges[i], edges[i + 1]];
    c.beginPath();
    c.moveTo(0, top);
    c.quadraticCurveTo(left * 0.85, top + a * 0.16, left, 0);
    c.quadraticCurveTo((left + right) / 2, -0.028, right, 0);
    c.quadraticCurveTo(right * 0.85, top + a * 0.16, 0, top);
    c.fillStyle = parasolColors.stripes[i % 2];
    c.fill();
    c.stroke();
  }
  c.strokeStyle = c.fillStyle = parasolColors.stick;
  c.lineWidth = STICK_WIDTH;
  c.beginPath();
  c.moveTo(0, top);
  c.lineTo(0, top - 0.035);
  c.stroke();
}

/** The parasol stands in the juice, which hides the end of its stick. Drawn between the two sides of the glass. */
function drawParasol(level: number, h: number): void {
  const age = parasolAge();
  if (age <= 0) return;
  const { x, y, length, lean } = STICK;
  // It comes from above.
  const foot = y - 0.5 * (1 - easeOutBack(progress(age, duration.slow)));
  const surface = surfaceY(level);
  const sunk = clamp((foot - surface) / Math.cos(lean), 0, length);
  const opacity = progress(age, duration.instant);
  const w = STICK_WIDTH * h;
  g.save();
  g.translate(x * h, foot * h);
  g.rotate(lean);
  g.fillStyle = parasolColors.stick;
  g.globalAlpha = opacity;
  // Up to the middle of the canopy, which hides its end.
  const end = length + PARASOL * 0.3;
  g.fillRect(-w / 2, -end * h, w, (end - sunk) * h);
  drawStill("parasol", 0, -length * h, h * 0.26, 1, (c) => {
    c.scale(h, h);
    paintCanopy(c);
  });
  g.restore();
}

export function drawCocktail(): void {
  if (game.phase !== "results") return;
  const { x, bottom, h } = glassPlace();
  const level = juiceLevel();
  const layer = (name: string, paint: (c: Context) => void) =>
    drawStill(
      name,
      0,
      -h / 2,
      h * 0.56,
      1,
      (c) => {
        c.translate(0, h / 2);
        c.scale(h, h);
        paint(c);
      },
      h * (TOP + GLASS_LINE),
    );
  const entrance = easeOutBack(progress(game.phaseTime, duration.normal));
  g.save();
  g.translate(x, bottom);
  g.scale(entrance, entrance);
  layer("glass back", paintBack);
  drawDrips(level, h);
  if (level > 0) drawJuice(level, h);
  drawParasol(level, h);
  layer("glass front", paintFront);
  g.restore();
}
