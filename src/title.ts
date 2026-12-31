import { addSprite } from "./effects.ts";
import { drawStill, heart, star } from "./sprites.ts";
import { game } from "./state.ts";
import { type Circle, type Context, clamp, context2d, makeCanvas, rand } from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/*
 * The name of the game, curved like a rainbow. On the home screen, its letters pop out from the middle one by one,
 * then jump from time to time. On the results screen, it is only a small signature.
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
const POP_GAP = 0.1;
/** The letters jump in a wave that starts from the middle, this often. */
const JUMP_EVERY = 3.6;
const JUMP_TIME = 0.55;

interface Letter {
  char: string;
  colors: string[];
  /** Angle on the arc, and radius of this arc. The unit is the font size. */
  angle: number;
  radius: number;
  /** Its turn to appear, from the middle. */
  turn: number;
}

interface Layout {
  letters: Letter[];
  /** Radius of the highest arc. */
  radius: number;
}

const LINE_HEIGHT = 0.94;
const WORD_GAP = 0.3;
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
    const added: Letter[] = [];
    Array.from(line).forEach((char, j) => {
      const colors = COLORS[(letters.length + added.length) % COLORS.length];
      const angle = (x + widths[j] / 2) / arc;
      if (char !== " ") added.push({ char, colors, angle, radius: arc, turn: 0 });
      x += widths[j];
    });
    [...added]
      .sort((a, b) => Math.abs(a.angle) - Math.abs(b.angle))
      .forEach((letter, turn) => (letter.turn = letters.length + turn));
    letters.push(...added);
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
    if (isPortrait()) {
      const size = Math.min(W * 0.25, H * 0.125);
      return { ...layout(WORDS, 3.1), x: W / 2, y: H * 0.23, size };
    }
    return { ...layout(oneLine, 5.6), x: W / 2, y: H * 0.165, size: Math.min(H * 0.19, W * 0.095) };
  }
  // On the grass, or in the empty corner of the sky.
  const small = layout(oneLine, 9);
  if (isPortrait())
    return { ...small, x: W / 2, y: H * 0.94, size: Math.min(W * 0.075, H * 0.045) };
  const size = Math.min(H * 0.08, W * 0.04);
  return { ...small, x: H * 0.06 + size * 3.2, y: H * 0.09, size };
}

/** Where a letter is, `share` of the way from the middle of its arc. */
function letterPlace({ angle, radius }: Letter, place: ReturnType<typeof titlePlace>, share = 1) {
  const a = angle * share;
  return {
    x: place.x + Math.sin(a) * radius * place.size,
    y: place.y + (place.radius - Math.cos(a) * radius) * place.size,
    angle: a,
  };
}

/** The places of the letters on the screen, once they are all there. */
export function titleLetters(): Circle[] {
  const place = titlePlace();
  return place.letters.map((letter) => ({ ...letterPlace(letter, place), r: place.size / 2 }));
}

/** Letters are images painted once: large text that moves is slow. The borders go behind all the letters. */
function drawLetter(
  { char, colors: [color, outline] }: Letter,
  size: number,
  part: "border" | "face",
): void {
  drawStill(`title ${part} ${char} ${color}`, 0, 0, size * 0.72, 1, (c) => {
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
    c.globalCompositeOperation = "source-atop";
    const shine = c.createLinearGradient(0, -size * 0.36, 0, size * 0.05);
    shine.addColorStop(0, "rgba(255,255,255,.6)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = shine;
    c.fillText(char, 0, 0);
  });
}

const popTime = ({ turn }: Letter) => FIRST_POP + turn * POP_GAP;

/** How far a letter is in its jump, from 0 to 1. */
function jumpProgress(letter: Letter, time: number): number {
  const start = JUMP_EVERY + letter.turn * 0.07;
  return time < start ? 0 : clamp(((time - start) % JUMP_EVERY) / JUMP_TIME, 0, 1);
}

/** Stars and hearts fly out as each letter pops, and as it jumps. */
export function updateTitle(dt: number): void {
  if (game.phase !== "home") return;
  const place = titlePlace();
  const { S, R } = view;
  const now = game.phaseTime;
  for (const letter of place.letters) {
    const pops = now >= popTime(letter) && now - dt < popTime(letter);
    const jump = jumpProgress(letter, now);
    // It was at rest just before.
    const jumps = jump > 0 && jump < 1 && jumpProgress(letter, now - dt) % 1 === 0;
    const count = pops ? 5 : jumps && letter.turn % 3 === 0 ? 2 : 0;
    const { x, y } = letterPlace(letter, place);
    for (let i = 0; i < count; i++) {
      const direction = letter.angle + rand(-1.1, 1.1);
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
}

/** Goes from 0 to 1 like a spring. */
const spring = (t: number) => 1 - Math.exp(-6.5 * t) * Math.cos(13 * t);

export function drawTitle(): void {
  if (game.phase === "playing") return;
  const place = titlePlace();
  const { size } = place;
  const home = game.phase === "home";
  const time = game.phaseTime;
  for (const part of ["border", "face"] as const) {
    for (const letter of place.letters) {
      const age = time - (home ? popTime(letter) : 0.5);
      if (age <= 0) continue;
      g.save();
      if (home) {
        const out = spring(age);
        const jump = jumpProgress(letter, time);
        const height = Math.sin(jump * Math.PI) * 0.2;
        // Stretched in the air, squashed just before and after.
        const stretch = Math.sin(jump * Math.PI * 3) * -0.1;
        const { x, y, angle } = letterPlace(
          letter,
          place,
          Math.min(out, 1) + Math.max(0, out - 1) * 0.35,
        );
        g.translate(x, y);
        g.rotate(angle + Math.sin(game.time * 2.4 + letter.turn * 1.7) * 0.045);
        g.translate(0, -height * size);
        const scale = Math.max(0.05, 0.2 + 0.8 * out);
        g.scale(scale * (1 - stretch), scale * (1 + stretch));
      } else {
        const { x, y, angle } = letterPlace(letter, place);
        g.globalAlpha = clamp(age / 0.8, 0, 1) * 0.9;
        g.translate(x, y);
        g.rotate(angle);
      }
      drawLetter(letter, size, part);
      g.restore();
    }
  }
}
