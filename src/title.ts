import { keepMusicOn, sfx } from "./audio.ts";
import { addDrops, addSprite } from "./effects.ts";
import {
  CRACK_STAGES,
  SWELL_TIME,
  crackLines,
  finish,
  drawOpenCuts,
  freeSwelling,
  makeSwelling,
  prepareMore,
  startSwelling,
} from "./explosion.ts";
import { fruitNamed } from "./fruits.ts";
import { playButtonPlace } from "./hud.ts";
import { followCut, openCuts } from "./slicing.ts";
import { drawStill, heart, star } from "./sprites.ts";
import { type Breakable, type Pointer, type Swelling, game } from "./state.ts";
import {
  RAINBOW,
  TAU,
  type Circle,
  type Context,
  type Point,
  clamp,
  context2d,
  easeInOut,
  makeCanvas,
  pick,
  rand,
} from "./util.ts";
import { g, isWide, view } from "./view.ts";

/*
 * The name of the game, curved like a rainbow. On the home screen, its letters pop out of the play button one by one,
 * and a wave of jumps runs through them without end. From time to time, a word explodes or gets cut like a fruit,
 * then comes back: this shows what to do in the game, and the player can do it too.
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
/** Of each word, when it opens. */
const JUICES = ["#ea8aa8", "#f2a04a"];
const FIRST_POP = 0.25;
/** Between two letters, in seconds. */
const POP_GAP = 0.13;
/** From the play button to their place. */
const FLIGHT_TIME = 0.45;
/** The wave of jumps takes this long from one letter to the next, and starts again right after the last one. */
const JUMP_GAP = 0.15;
const JUMP_TIME = 0.6;
/** After the last letter has landed, a word explodes or gets cut, then comes back a moment after its explosion. */
const FIRST_SHOW_DELAY = 0.45;
const COMEBACK_DELAY = 0.75;
/** A word that was cut explodes sooner than with cracks, but not as soon as a small fruit. */
const CUT_TIME = 0.6;
/** The slash that cuts a word by itself is slow, so that children can follow it. */
const SLASH_TIME = 0.7;
const SLASH_TRAIL_TIME = 0.45;
/** How far it waves, as a share of its length. */
const SLASH_WAVE = 0.035;
/** Then there is another show, after this pause. */
const SHOW_PAUSE = 5;

interface Letter {
  char: string;
  colors: string[];
  /** Angle on the arc, and radius of this arc. The unit is the font size. */
  angle: number;
  radius: number;
  /** Its turn to appear, in reading order. */
  turn: number;
  /** Its word, and its place in it. */
  word: number;
  place: number;
}

/** The word of a letter, and its place in it. */
function position(turn: number): Pick<Letter, "word" | "place"> {
  const first = WORDS[0].length;
  return turn < first ? { word: 0, place: turn } : { word: 1, place: turn - first };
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
      if (char !== " ") letters.push({ char, colors, angle, radius: arc, turn, ...position(turn) });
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
  if (isWide()) {
    const size = Math.min(H * 0.19, W * 0.095);
    return { ...layout([WORDS.join(" ")], 5.6), x: W / 2, y: H * 0.165, size };
  }
  const size = Math.min(W * 0.25, H * 0.142);
  return { ...layout(WORDS, 3.4), x: W / 2, y: H * 0.245, size };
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
}

/** Letters are images painted once: large text that moves is slow. */
function drawLetter(letter: Letter, size: number, part: "border" | "face"): void {
  drawStill(`title ${part} ${letter.char} ${letter.colors[0]}`, 0, 0, size * 0.72, 1, (c) =>
    paintLetter(c, letter, size, part),
  );
}

const LETTERS = WORDS.join("").length;
const ALL_LANDED = FIRST_POP + (LETTERS - 1) * POP_GAP + FLIGHT_TIME;

/** When the first letter of each word leaves the play button, for the last time so far. */
const returns = [FIRST_POP, FIRST_POP + WORDS[0].length * POP_GAP];

const popTime = ({ word, place }: Letter): number => returns[word] + place * POP_GAP;

/** When all the letters of a word are back. */
const landingTime = (word: number): number =>
  returns[word] + (WORDS[word].length - 1) * POP_GAP + FLIGHT_TIME;

const isThere = (word: number): boolean =>
  game.phase === "home" && game.phaseTime >= landingTime(word);

/** What the title does next by itself. */
interface Show {
  time: number;
  word: number;
  explodes: boolean;
}

/** Any of the two words, exploding or cut, but not the same show twice in a row. */
function nextShow(time: number, last?: Show): Show {
  const shows = WORDS.flatMap((_, word) =>
    [true, false].map((explodes) => ({ time, word, explodes })),
  );
  return pick(shows.filter((s) => s.word !== last?.word || s.explodes !== last.explodes));
}

let show: Show | null = null;

/** A word is gone. It comes back after this time, and the title then stays still for a while. */
function leave(word: number, absence: number): void {
  returns[word] = game.phaseTime + absence;
  const time = landingTime(word) + SHOW_PAUSE;
  show = nextShow(Math.max(time, show?.time ?? 0), show ?? undefined);
}

/** How far a letter is in its jump, from 0 to 1. It is 0 on the ground. */
function jumpProgress(letter: Letter, time: number): number {
  const first = ALL_LANDED + letter.turn * JUMP_GAP;
  const since = (time - first) % (LETTERS * JUMP_GAP);
  if (time < first || since >= JUMP_TIME) return 0;
  // Only jumps that fit between its return and the next show.
  const start = time - since;
  if (start < popTime(letter) + FLIGHT_TIME) return 0;
  if (show?.word === letter.word && start + JUMP_TIME > show.time) return 0;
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

/** A word painted as one picture, that can be cut or explode like a fruit. */
interface PaintedWord {
  kind: Breakable;
  x: number;
  y: number;
  /** Its next cracks, always ready so that a tap does not wait. */
  cracks: Swelling;
}

/** They are painted for this size of the screen. */
let painted: { screen: string; words: PaintedWord[] } | null = null;

function paintWord(word: number, place: ReturnType<typeof titlePlace>): PaintedWord {
  const { size } = place;
  const letters = place.letters.filter((letter) => letter.word === word);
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
    juice: JUICES[word],
    radius: side / 3,
  };
  return { kind, x, y, cracks: makeCracks(kind, { x, y }, word) };
}

function makeCracks(kind: Breakable, place: { x: number; y: number }, word: number): Swelling {
  const lines = crackLines([-78, -4, 72], 4, 125);
  const cracks = makeSwelling(kind, place, "cracks", lines, () => burstWord(word));
  return Object.assign(cracks, { stageCount: CRACK_STAGES });
}

function burstWord(word: number): void {
  const { x, y } = paintedWords()[word];
  game.sunJoy = 2;
  throwStars(x, y, 26, 0, Math.PI);
  const place = titlePlace();
  for (const letter of place.letters.filter((l) => l.word === word)) {
    const spot = letterPlace(letter, place);
    addDrops(spot.x, spot.y, letter.colors[0], 9, 0.6 * view.S);
  }
}

function paintedWords(): PaintedWord[] {
  const screen = `${view.W} ${view.H} ${view.D}`;
  if (painted?.screen !== screen) {
    forgetTitle();
    const place = titlePlace();
    painted = { screen, words: WORDS.map((_, word) => paintWord(word, place)) };
  }
  return painted.words;
}

/** Frees the explosions, which are large, when they are no longer needed. */
export function forgetTitle(): void {
  for (const { cracks } of painted?.words ?? []) freeSwelling(cracks);
  painted = null;
  endSlash();
}

function explodeWord(word: number): void {
  if (!isThere(word)) return;
  const target = paintedWords()[word];
  startSwelling(finish(target.cracks));
  target.cracks = makeCracks(target.kind, target, word);
  leave(word, SWELL_TIME + COMEBACK_DELAY);
}

/** The path is seen from the center of the word. */
function cutWord(word: number, path: Point[]): void {
  // The finger may lift after the start of a round.
  if (game.phase !== "home" || !isThere(word)) return;
  const { kind, x, y } = paintedWords()[word];
  const swelling = makeSwelling(kind, { x, y }, "cut", [path], () => burstWord(word));
  sfx.cut(fruitNamed("apple"));
  startSwelling(Object.assign(swelling, { duration: CUT_TIME }));
  leave(word, CUT_TIME + COMEBACK_DELAY);
}

/** What a tap here does to the title. */
export function explodeWordAt(x: number, y: number): (() => void) | null {
  if (game.phase !== "home") return null;
  const place = titlePlace();
  const touched = place.letters.find((letter) => {
    const spot = letterPlace(letter, place);
    return isThere(letter.word) && Math.hypot(spot.x - x, spot.y - y) < place.size * 0.65;
  });
  return touched ? () => explodeWord(touched.word) : null;
}

/** Moves a finger from a to b on the first screen: crossing one letter is enough to cut a word. */
export function sliceTitle(pointer: Pointer, ax: number, ay: number, bx: number, by: number): void {
  const place = titlePlace();
  WORDS.forEach((_, word) => {
    if (!isThere(word)) return;
    const { kind, x, y } = paintedWords()[word];
    const circles = place.letters
      .filter((letter) => letter.word === word)
      .map((letter) => ({ ...letterPlace(letter, place), r: place.size / 2 }));
    // A finger may pass a little over or under some letters: the word is curved.
    const target = { x, y, angle: 0, radius: kind.radius, circles, exit: 1.6 };
    followCut(
      pointer,
      kind,
      () => target,
      [ax, ay, bx, by],
      (path) => cutWord(word, path),
    );
  });
}

/** A slash made by the title itself, like the finger of a player. */
let slash: {
  pointer: Pointer;
  word: number;
  from: Point;
  to: Point;
  start: number;
  path: Point[];
} | null = null;
const SLASH_ID = -1;

/** It follows the word from its first letter to its last one, a little tilted. */
function startSlash(word: number): void {
  const place = titlePlace();
  const spots = place.letters.filter((l) => l.word === word).map((l) => letterPlace(l, place));
  const [first, last] = [spots[0], spots[spots.length - 1]];
  const x = (first.x + last.x) / 2;
  const y = spots.reduce((sum, spot) => sum + spot.y, 0) / spots.length;
  const angle = Math.atan2(last.y - first.y, last.x - first.x) + pick([-1, 1]) * rand(0.05, 0.14);
  const reach = Math.hypot(last.x - first.x, last.y - first.y) / 2 + place.size * 0.75;
  const dx = Math.cos(angle) * reach;
  const dy = Math.sin(angle) * reach;
  const from: Point = [x - dx, y - dy];
  const pointer: Pointer = {
    x: from[0],
    y: from[1],
    trail: [],
    trailTime: SLASH_TRAIL_TIME,
    color: Math.floor(rand(0, RAINBOW.length)),
    crossings: [],
    cuts: 0,
    tap: null,
    stroke: null,
  };
  game.pointers.set(SLASH_ID, pointer);
  slash = { pointer, word, from, to: [x + dx, y + dy], start: game.phaseTime, path: [] };
  sfx.swish();
}

/** The trail fades out. */
function endSlash(): void {
  if (slash && game.pointers.delete(SLASH_ID)) game.fadingTrails.push(slash.pointer);
  slash = null;
}

function updateSlash({ pointer, word, from, to, start, path }: NonNullable<typeof slash>): void {
  // The player was faster, or the size of the screen has changed.
  if (!isThere(word) || !game.pointers.has(SLASH_ID)) {
    endSlash();
    return;
  }
  const progress = clamp((game.phaseTime - start) / SLASH_TIME, 0, 1);
  const share = easeInOut(progress);
  // A wave, as nobody slashes straight.
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const wave = Math.sin(share * TAU) * SLASH_WAVE;
  pointer.x = from[0] + dx * share - dy * wave;
  pointer.y = from[1] + dy * share + dx * wave;
  const { x, y, kind } = paintedWords()[word];
  path.push([((pointer.x - x) * 100) / kind.radius, ((pointer.y - y) * 100) / kind.radius]);
  pointer.trail.push({ x: pointer.x, y: pointer.y, time: game.time });
  if (progress < 1) return;
  endSlash();
  cutWord(word, path);
}

function updateShow(): void {
  show ??= nextShow(ALL_LANDED + FIRST_SHOW_DELAY);
  const next = paintedWords().find(({ cracks }) => cracks.work);
  if (next) prepareMore(next.cracks);
  if (slash) updateSlash(slash);
  // The player is cutting.
  else if (paintedWords().some(({ kind }) => openCuts(kind).length)) return;
  else if (game.phaseTime < show.time) return;
  else if (show.explodes) explodeWord(show.word);
  else startSlash(show.word);
}

/** Stars and hearts fly out as each letter lands, and now and then as it jumps. */
export function updateTitle(dt: number): void {
  if (game.phase !== "home") return;
  keepMusicOn();
  const place = titlePlace();
  const now = game.phaseTime;
  const before = now - dt;
  updateShow();
  for (const letter of place.letters) {
    const landing = popTime(letter) + FLIGHT_TIME;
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
  if (game.phase !== "home") return;
  const place = titlePlace();
  const { size } = place;
  const time = game.phaseTime;
  // A word that is being cut is one still picture.
  const cuts = WORDS.map((_, word) => {
    if (!isThere(word)) return [];
    if (slash?.word === word) return [slash.path];
    return painted ? openCuts(painted.words[word].kind) : [];
  });
  for (const part of ["border", "face"] as const) {
    for (const letter of place.letters) {
      if (cuts[letter.word].length) continue;
      const age = time - popTime(letter);
      if (age <= 0) continue;
      g.save();
      const { x, y } = letterPlace(letter, place);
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
      // Still when the show starts.
      const calm = show?.word === letter.word ? clamp((show.time - time) / 0.3, 0, 1) : 1;
      const rock = Math.sin(age * 2.4) * 0.05 * calm * (letter.turn % 2 ? 1 : -1);
      const spin = (1 - share) * (letter.angle < 0 ? 3 : -3);
      g.rotate(letter.angle + spin + rock);
      g.translate(0, -height * size);
      g.scale(scale * (1 - stretch), scale * (1 + stretch));
      drawLetter(letter, size, part);
      g.restore();
    }
  }
  painted?.words.forEach(({ kind, x, y }, word) => {
    if (!cuts[word].length) return;
    g.save();
    g.translate(x, y);
    g.drawImage(
      kind.whole,
      -kind.radius * 1.5,
      -kind.radius * 1.5,
      kind.radius * 3,
      kind.radius * 3,
    );
    drawOpenCuts(kind, cuts[word]);
    g.restore();
  });
}
