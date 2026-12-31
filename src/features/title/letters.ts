import { drawStill } from "../../engine/sprites.ts";
import { isWide, view } from "../../engine/view.ts";
import { type Context, context2d, makeCanvas } from "../../lib/canvas.ts";
import { type Circle } from "../../lib/geometry.ts";

/*
 * The name of the game, curved like a rainbow. On the home screen, its letters pop out of the play button one by one,
 * and a wave of jumps runs through them without end. From time to time, a word explodes or gets cut like a fruit,
 * then comes back: this shows what to do in the game, and the player can do it too.
 */

export const WORDS = ["FRUITS", "BOOM"];
/** Of the letters, then of their outlines. */
const COLORS = [
  ["#ffb8cb", "#ea8aa8"],
  ["#ffcfa8", "#efa673"],
  ["#fff0a8", "#e8c455"],
  ["#bdeec9", "#7fcb97"],
  ["#b5e3fb", "#7dbfe8"],
  ["#d9c6f7", "#ad95e0"],
];

export interface Letter {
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
export function titlePlace(): Layout & { x: number; y: number; size: number } {
  const { W, H } = view;
  if (isWide()) {
    const size = Math.min(H * 0.19, W * 0.095);
    return { ...layout([WORDS.join(" ")], 5.6), x: W / 2, y: H * 0.165, size };
  }
  const size = Math.min(W * 0.25, H * 0.142);
  return { ...layout(WORDS, 3.4), x: W / 2, y: H * 0.245, size };
}

export function letterPlace({ angle, radius }: Letter, place: ReturnType<typeof titlePlace>) {
  return {
    x: place.x + Math.sin(angle) * radius * place.size,
    y: place.y + (place.radius - Math.cos(angle) * radius) * place.size,
  };
}

/** The letters of a word on the screen, once they are all there. */
export function wordSpots(word: number, place = titlePlace()): (Circle & { letter: Letter })[] {
  return place.letters
    .filter((letter) => letter.word === word)
    .map((letter) => ({ letter, ...letterPlace(letter, place), r: place.size / 2 }));
}

/** For the tests. */
export const titleLetters = (): Circle[] => WORDS.flatMap((_, word) => wordSpots(word));

/** The borders go behind all the letters. */
export function paintLetter(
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
export function drawLetter(letter: Letter, size: number, part: "border" | "face"): void {
  drawStill(`title ${part} ${letter.char} ${letter.colors[0]}`, 0, 0, size * 0.72, 1, (c) =>
    paintLetter(c, letter, size, part),
  );
}
