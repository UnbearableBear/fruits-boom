import { addDrops, addSprite } from "./effects.ts";
import { SWELL_TIME, finish, prepareSwelling } from "./giant.ts";
import { playButtonPlace } from "./hud.ts";
import { drawStill, heart, star } from "./sprites.ts";
import { type Swelling, game } from "./state.ts";
import {
  type Circle,
  type Context,
  type Point,
  TAU,
  clamp,
  context2d,
  freeCanvas,
  makeCanvas,
  pick,
  rand,
} from "./util.ts";
import { g, isPortrait, isWide, view } from "./view.ts";

/*
 * The name of the game, curved like a rainbow. On the home screen, its letters pop out of the play button one by one,
 * and a wave of jumps runs through them without end. From time to time, "BOOM" explodes like a giant fruit, then
 * comes back. On the results screen, the name is only a small signature.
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
/** Then it does it again, after this pause. */
const EXPLOSION_PAUSE = 5;
/** The next explosion is prepared a little on each frame, from this long before. */
const PREPARATION_TIME = 1.2;
/** Its cracks spread in this many snaps. */
const CRACK_STAGES = 5;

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
const FIRST_EXPLOSION = ALL_LANDED + EXPLOSION_DELAY;
const EXPLODING = WORDS[1].length;
/** From an explosion to the first letter that comes back, then to the next explosion. */
const comeback = () => SWELL_TIME + COMEBACK_DELAY;
const cycle = () => comeback() + (EXPLODING - 1) * POP_GAP + FLIGHT_TIME + EXPLOSION_PAUSE;

/** The time of the last explosion, which is before the start if there was none yet, and of the next one. */
function explosionTimes(time: number): { last: number; next: number } {
  const count = Math.max(-1, Math.floor((time - FIRST_EXPLOSION) / cycle()));
  const last = FIRST_EXPLOSION + count * cycle();
  return { last, next: last + cycle() };
}

/** When a letter leaves the play button, for the last time so far. */
function popTime({ turn, explodes }: Letter, time: number): number {
  if (explodes && time >= FIRST_EXPLOSION)
    return explosionTimes(time).last + comeback() + (turn - WORDS[0].length) * POP_GAP;
  return FIRST_POP + turn * POP_GAP;
}

/** How far a letter is in its jump, from 0 to 1. It is 0 on the ground. */
function jumpProgress(letter: Letter, time: number): number {
  const first = ALL_LANDED + letter.turn * JUMP_GAP;
  const since = (time - first) % (LETTERS * JUMP_GAP);
  if (time < first || since >= JUMP_TIME) return 0;
  if (letter.explodes) {
    // Only jumps that fit between its return and the next explosion.
    const start = time - since;
    if (start < popTime(letter, time) + FLIGHT_TIME) return 0;
    if (start + JUMP_TIME > explosionTimes(time).next) return 0;
  }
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

/** Jagged cracks that start inside the word and run to its edges, each point in order. The picture is 300 wide. */
function crackLines(): Point[][] {
  return [-78, -4, 72].flatMap((from) => {
    const x = from + rand(-12, 12);
    const y = rand(-14, 14);
    const count = 4;
    const turn = rand(0, TAU);
    return Array.from({ length: count }, (_, i): Point[] => {
      const angle = turn + ((i + rand(-0.25, 0.25)) * TAU) / count;
      const line: Point[] = [[x, y]];
      let side = pick([-1, 1]);
      let [px, py] = line[0];
      for (let length = 0; length < 125;) {
        const stride = rand(7, 19);
        // Mostly zigzags.
        const direction = angle + side * rand(0.25, 0.95);
        if (Math.random() < 0.8) side = -side;
        px += Math.cos(direction) * stride;
        py += Math.sin(direction) * stride;
        length += stride;
        line.push([px, py]);
      }
      return line;
    });
  });
}

/**
 * "BOOM" cracks from the inside, then explodes like a giant fruit. Silent: browsers refuse sounds before the first
 * tap.
 */
function prepareExplosion(place: ReturnType<typeof titlePlace>): Generator<void, Swelling> {
  const { size } = place;
  const letters = place.letters.filter((letter) => letter.explodes);
  const spots = letters.map((letter) => letterPlace(letter, place));
  const xs = spots.map((spot) => spot.x);
  const ys = spots.map((spot) => spot.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const side = Math.max(...xs) - Math.min(...xs) + size * 1.4;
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
    juice: "#f2a04a",
    radius: side / 3,
  };
  return prepareSwelling(kind, { x, y }, crackLines(), CRACK_STAGES, () => {
    freeCanvas(image);
    game.shake = 0.16;
    game.sunJoy = 2;
    throwStars(x, y, 26, 0, Math.PI);
    for (const [i, spot] of spots.entries())
      addDrops(spot.x, spot.y, letters[i].colors[0], 9, 0.6 * view.S);
  });
}

/** The next explosion, for the size of the title it was started with. */
let preparation: { size: number; work: Generator<void, Swelling>; ready: Swelling | null } | null =
  null;

function updateExplosion(time: number, dt: number): void {
  const now = explosionTimes(time);
  const explodes = explosionTimes(time - dt).next < now.next;
  if (!explodes && now.next - time > PREPARATION_TIME) return;
  const place = titlePlace();
  if (preparation?.size !== place.size) preparation = null;
  preparation ??= { size: place.size, work: prepareExplosion(place), ready: null };
  if (explodes) {
    game.swelling = preparation.ready ?? finish(preparation.work);
    preparation = null;
  } else if (!preparation.ready) {
    const { done, value } = preparation.work.next();
    if (done) preparation.ready = value;
  }
}

/** Stars and hearts fly out as each letter lands, and now and then as it jumps. */
export function updateTitle(dt: number): void {
  if (game.phase !== "home") return;
  const place = titlePlace();
  const now = game.phaseTime;
  const before = now - dt;
  updateExplosion(now, dt);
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
        const calm = letter.explodes ? clamp((explosionTimes(time).next - time) / 0.3, 0, 1) : 1;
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
