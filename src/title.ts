import { addDrops, addSprite } from "./effects.ts";
import { SWELL_TIME, startSwelling } from "./giant.ts";
import { playButtonPlace } from "./hud.ts";
import { drawStill, heart, star } from "./sprites.ts";
import { game } from "./state.ts";
import {
  type Circle,
  type Context,
  type Point,
  clamp,
  context2d,
  makeCanvas,
  rand,
} from "./util.ts";
import { g, isPortrait, isWide, view } from "./view.ts";

/*
 * The name of the game, curved like a rainbow. On the home screen, its letters pop out of the play button one by one,
 * and "BOOM" explodes like a giant fruit, then comes back. A wave of jumps runs through the letters without end. On the results screen, it is only a small signature.
 */

const WORDS = ["FRUITS", "BOOM"];
/** Of the letters, then of their outlines. */
const COLORS = [
  ["#ffb8cb", "#ea8aa8"],
  ["#ffcfa8", "#efa673"],
  ["#fff0a8", "#e8c455"],
  ["#bdeec9", "#7fcb97"],
  ["#b5e3fb", "#7dbfe8"],
  ["#d9c6f7", "#ad95e0"],
];
const FIRST_POP = 0.25;
/** Between two letters, in seconds. */
const POP_GAP = 0.13;
/** From the play button to their place. */
const FLIGHT_TIME = 0.45;
/** The wave of jumps takes this long from one letter to the next, and starts again right after the last one. */
const JUMP_GAP = 0.15;
const JUMP_TIME = 0.6;
/** After the last letter has landed, "BOOM" waits a little, explodes, and comes back a moment later. */
const EXPLOSION_DELAY = 0.45;
const COMEBACK_DELAY = 0.75;

interface Letter {
  char: string;
  colors: string[];
  /** Angle on the arc, and radius of this arc. The unit is the font size. */
  angle: number;
  radius: number;
  /** Its turn to appear, in reading order. */
  turn: number;
  explodes: boolean;
}

interface Layout {
  letters: Letter[];
  /** Radius of the highest arc. */
  radius: number;
}

const LINE_HEIGHT = 1.14;
const WORD_GAP = 0.38;
const SPACING = 0.05;

const setFont = (c: Context, size: number) => {
  c.font = `${size}px Lilita, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
};

/** Each line is an arc, and they share the same center, like the bands of a rainbow. */
function makeLayout(lines: string[], radius: number): Layout {
  const c = context2d(makeCanvas(1, 1));
  setFont(c, 100);
  const letters: Letter[] = [];
  lines.forEach((line, i) => {
    const arc = radius - i * LINE_HEIGHT;
    const widths = Array.from(line, (char) =>
      char === " " ? WORD_GAP : c.measureText(char).width / 100 + SPACING,
    );
    let x = -widths.reduce((a, b) => a + b, 0) / 2;
    Array.from(line).forEach((char, j) => {
      const turn = letters.length;
      const colors = COLORS[turn % COLORS.length];
      const angle = (x + widths[j] / 2) / arc;
      if (char !== " ")
        letters.push({ char, colors, angle, radius: arc, turn, explodes: turn >= WORDS[0].length });
      x += widths[j];
    });
  });
  return { letters, radius };
}

const layouts = new Map<string, Layout>();

function layout(lines: string[], radius: number): Layout {
  const key = `${lines.join("/")} ${radius}`;
  let result = layouts.get(key);
  if (!result) layouts.set(key, (result = makeLayout(lines, radius)));
  return result;
}

/** `x`, `y` is the top of the arc, in the middle of the letters. `size` is the font size. */
function titlePlace(): Layout & { x: number; y: number; size: number } {
  const { W, H } = view;
  const oneLine = [WORDS.join(" ")];
  if (game.phase === "home") {
    if (isWide()) {
      const size = Math.min(H * 0.19, W * 0.095);
      return { ...layout(oneLine, 5.6), x: W / 2, y: H * 0.165, size };
    }
    const size = Math.min(W * 0.25, H * 0.142);
    return { ...layout(WORDS, 3.4), x: W / 2, y: H * 0.245, size };
  }
  // On the grass, or in the empty corner of the sky.
  const small = layout(oneLine, 9);
  if (isPortrait())
    return { ...small, x: W / 2, y: H * 0.94, size: Math.min(W * 0.075, H * 0.045) };
  const size = Math.min(H * 0.08, W * 0.04);
  return { ...small, x: H * 0.06 + size * 3.2, y: H * 0.09, size };
}

function letterPlace({ angle, radius }: Letter, place: ReturnType<typeof titlePlace>) {
  return {
    x: place.x + Math.sin(angle) * radius * place.size,
    y: place.y + (place.radius - Math.cos(angle) * radius) * place.size,
  };
}

/** The places of the letters on the screen, once they are all there. */
export function titleLetters(): Circle[] {
  const place = titlePlace();
  return place.letters.map((letter) => ({ ...letterPlace(letter, place), r: place.size / 2 }));
}

/** The borders go behind all the letters. */
function paintLetter(
  c: Context,
  { char, colors: [color, outline] }: Letter,
  size: number,
  part: "border" | "face",
): void {
  setFont(c, size);
  c.lineJoin = "round";
  if (part === "border") {
    c.strokeStyle = "#ffffff";
    c.lineWidth = size * 0.27;
    c.strokeText(char, 0, 0);
    return;
  }
  c.strokeStyle = outline;
  c.lineWidth = size * 0.1;
  c.strokeText(char, 0, 0);
  c.fillStyle = color;
  c.fillText(char, 0, 0);
  // A lighter top, like candy.
  const shine = c.createLinearGradient(0, -size * 0.36, 0, size * 0.05);
  shine.addColorStop(0, "rgba(255,255,255,.6)");
  shine.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = shine;
  c.fillText(char, 0, 0);
}

/** Letters are images painted once: large text that moves is slow. */
function drawLetter(letter: Letter, size: number, part: "border" | "face"): void {
  drawStill(`title ${part} ${letter.char} ${letter.colors[0]}`, 0, 0, size * 0.72, 1, (c) =>
    paintLetter(c, letter, size, part),
  );
}

const LETTERS = WORDS.join("").length;
const ALL_LANDED = FIRST_POP + (LETTERS - 1) * POP_GAP + FLIGHT_TIME;
const EXPLOSION = ALL_LANDED + EXPLOSION_DELAY;
const comeback = () => EXPLOSION + SWELL_TIME + COMEBACK_DELAY;

/** When a letter leaves the play button, for the last time so far. */
function popTime({ turn, explodes }: Letter, time: number): number {
  if (explodes && time >= EXPLOSION) return comeback() + (turn - WORDS[0].length) * POP_GAP;
  return FIRST_POP + turn * POP_GAP;
}

/** How far a letter is in its jump, from 0 to 1. It is 0 on the ground. */
function jumpProgress(letter: Letter, time: number): number {
  const start = ALL_LANDED + letter.turn * JUMP_GAP;
  const since = (time - start) % (LETTERS * JUMP_GAP);
  // "BOOM" only joins the wave once it is back.
  const ready = letter.explodes ? popTime(letter, EXPLOSION) + FLIGHT_TIME : start;
  if (time < start || time - since < ready || since >= JUMP_TIME) return 0;
  return since / JUMP_TIME;
}

function throwStars(x: number, y: number, count: number, angle: number, spread: number): void {
  const { S, R } = view;
  for (let i = 0; i < count; i++) {
    const direction = angle + rand(-spread, spread);
    const speed = rand(0.25, 0.5) * S;
    addSprite(i % 2 ? heart() : star(), x, y, {
      vx: Math.sin(direction) * speed,
      vy: -Math.cos(direction) * speed,
      life: rand(0.9, 1.5),
      size: rand(0.3, 0.5) * R,
      gravity: 0.45 * S,
      drag: 0.8,
      spin: rand(-4, 4),
    });
  }
}

/** Makes "BOOM" explode along random cuts, like a giant fruit. Silent: browsers refuse sounds before the first tap. */
function explode(place: ReturnType<typeof titlePlace>): void {
  const { size } = place;
  const letters = place.letters.filter((letter) => letter.explodes);
  const spots = letters.map((letter) => letterPlace(letter, place));
  const middle = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  const x = middle(spots.map((spot) => spot.x));
  const y = middle(spots.map((spot) => spot.y));
  const width = Math.max(...spots.map((spot) => spot.x)) - Math.min(...spots.map((spot) => spot.x));
  const side = width + size * 1.4;
  const image = makeCanvas(side * view.D, side * view.D);
  const c = context2d(image);
  c.scale(image.width / side, image.width / side);
  c.translate(side / 2, side / 2);
  for (const part of ["border", "face"] as const) {
    letters.forEach((letter, i) => {
      c.save();
      c.translate(spots[i].x - x, spots[i].y - y);
      c.rotate(letter.angle);
      paintLetter(c, letter, size, part);
      c.restore();
    });
  }
  const kind = {
    whole: image,
    inside: image,
    outline: "#ffffff",
    juice: "#ffd873",
    radius: side / 3,
  };
  // Pictures are 300 units wide.
  const cuts: Point[][] = [-88, -44, 0, 44, 88].map((at) => {
    const lean = rand(-45, 45);
    const cx = at + rand(-14, 14);
    return [[cx - lean, -110], [cx, rand(-10, 10)], [cx + lean, 110]]; // prettier-ignore
  });
  cuts.push([[-150, rand(-10, 50)], [0, rand(-25, 15)], [150, rand(-10, 50)]]); // prettier-ignore
  startSwelling(kind, { x, y }, cuts, () => {
    game.shake = 0.16;
    game.sunJoy = 2;
    throwStars(x, y, 26, 0, Math.PI);
    for (const [i, spot] of spots.entries())
      addDrops(spot.x, spot.y, letters[i].colors[0], 9, 0.6 * view.S);
  });
}

/** Stars and hearts fly out as each letter lands, and now and then as it jumps. */
export function updateTitle(dt: number): void {
  if (game.phase !== "home") return;
  const place = titlePlace();
  const now = game.phaseTime;
  const before = now - dt;
  if (before < EXPLOSION && now >= EXPLOSION) explode(place);
  for (const letter of place.letters) {
    const landing = popTime(letter, now) + FLIGHT_TIME;
    const lands = now >= landing && before < landing;
    const jumps =
      letter.turn % 4 === 1 && jumpProgress(letter, now) > 0 && !jumpProgress(letter, before);
    const { x, y } = letterPlace(letter, place);
    if (lands || jumps) throwStars(x, y, lands ? 5 : 2, letter.angle, 1.1);
  }
}

/** Squashed by its landing, a letter wobbles like jelly. */
const wobble = (t: number) => Math.exp(-6 * t) * Math.sin(17 * t);

export function drawTitle(): void {
  if (game.phase === "playing") return;
  const place = titlePlace();
  const { size } = place;
  const home = game.phase === "home";
  const time = game.phaseTime;
  for (const part of ["border", "face"] as const) {
    for (const letter of place.letters) {
      const age = time - (home ? popTime(letter, time) : 0.5);
      if (age <= 0) continue;
      g.save();
      const { x, y } = letterPlace(letter, place);
      if (home) {
        const button = playButtonPlace();
        const flight = clamp(age / FLIGHT_TIME, 0, 1);
        const share = 1 - (1 - flight) ** 2;
        const jump = jumpProgress(letter, time);
        const height = Math.sin(jump * Math.PI) * 0.22;
        // Stretched in the air, squashed just before and after.
        const stretch =
          Math.sin(jump * Math.PI * 3) * -0.1 - wobble(Math.max(0, age - FLIGHT_TIME)) * 0.4;
        const scale = 0.3 + 0.7 * share;
        g.translate(button.x + (x - button.x) * share, button.y + (y - button.y) * share);
        // It turns on its way up, then rocks.
        // Still when the explosion starts.
        const calm =
          letter.explodes && time < EXPLOSION ? clamp((EXPLOSION - time) / 0.3, 0, 1) : 1;
        const rock = Math.sin(age * 2.4) * 0.05 * calm * (letter.turn % 2 ? 1 : -1);
        const spin = (1 - share) * (letter.angle < 0 ? 3 : -3);
        g.rotate(letter.angle + spin + rock);
        g.translate(0, -height * size);
        g.scale(scale * (1 - stretch), scale * (1 + stretch));
      } else {
        g.globalAlpha = clamp(age / 0.8, 0, 1) * 0.9;
        g.translate(x, y);
        g.rotate(letter.angle);
      }
      drawLetter(letter, size, part);
      g.restore();
    }
  }
}
