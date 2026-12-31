import { FLIGHT_TIME, launchRocket } from "./effects.ts";
import { drawStill } from "./sprites.ts";
import { game } from "./state.ts";
import { type Context, INK, clamp, easeOutBack, makeCanvas, context2d, mixColors } from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/*
 * The name of the game. On the home screen, two rockets go up, and each one opens into a word. On the results
 * screen, it is only a small signature.
 */

const WORDS = ["Fruits", "Boom"];
const COLORS = ["#f28b8b", "#f9a662", "#f9d36b", "#8fd3a0", "#86c5e8", "#c5a0dc"];
/** When the rocket of each word starts, in seconds. */
const LAUNCHES = [0.15, 0.75];
/** How long the letters take to fly from the firework to their place. */
const UNFOLD_TIME = 0.7;

interface Letter {
  char: string;
  color: string;
  word: number;
  /** Its center, from the center of the title. The unit is the font size. */
  x: number;
  y: number;
}

interface Layout {
  letters: Letter[];
  /** Center of each word. */
  centers: { x: number; y: number }[];
  width: number;
  height: number;
}

const LINE_HEIGHT = 0.92;
const WORD_GAP = 0.28;
const SPACING = 0.035;

const setFont = (c: Context, size: number) => {
  c.font = `${size}px Lilita, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
};

function makeLayout(lines: 1 | 2): Layout {
  const c = context2d(makeCanvas(1, 1));
  setFont(c, 100);
  const measured = WORDS.map((word) => {
    const widths = Array.from(word).map((char) => c.measureText(char).width / 100 + SPACING);
    return { word, widths, width: widths.reduce((a, b) => a + b, 0) };
  });
  const [first, second] = measured.map(({ width }) => width);
  const width = lines === 1 ? first + WORD_GAP + second : Math.max(first, second);
  const centers =
    lines === 1
      ? [
          { x: (first - width) / 2, y: 0 },
          { x: (width - second) / 2, y: 0 },
        ]
      : [-0.5, 0.5].map((y) => ({ x: 0, y: y * LINE_HEIGHT }));
  const letters: Letter[] = [];
  measured.forEach(({ word, widths, width: wordWidth }, w) => {
    let x = centers[w].x - wordWidth / 2;
    Array.from(word).forEach((char, i) => {
      const color = COLORS[letters.length % COLORS.length];
      letters.push({ char, color, word: w, x: x + widths[i] / 2, y: centers[w].y });
      x += widths[i];
    });
  });
  return { letters, centers, width, height: lines === 1 ? 1 : 1 + LINE_HEIGHT };
}

/** By number of lines. */
const layouts = new Map<1 | 2, Layout>();

function layout(lines: 1 | 2): Layout {
  let result = layouts.get(lines);
  if (!result) layouts.set(lines, (result = makeLayout(lines)));
  return result;
}

interface Place extends Layout {
  x: number;
  y: number;
  /** Font size. */
  size: number;
}

function titlePlace(): Place {
  const { W, H } = view;
  if (game.phase === "home") {
    if (isPortrait()) {
      const size = Math.min(W * 0.29, H * 0.135);
      return { ...layout(2), x: W / 2, y: H * 0.31, size };
    }
    return { ...layout(1), x: W / 2, y: H * 0.17, size: Math.min(H * 0.23, W * 0.115) };
  }
  const small = layout(1);
  // On the grass, or in the empty corner of the sky.
  if (isPortrait()) return { ...small, x: W / 2, y: H * 0.95, size: Math.min(W * 0.085, H * 0.05) };
  const size = Math.min(H * 0.085, W * 0.045);
  return { ...small, x: H * 0.06 + (small.width * size) / 2, y: H * 0.1, size };
}

/** The place of the title on the screen. */
export function titleBox(): { left: number; right: number; top: number; bottom: number } {
  const { x, y, size, width, height } = titlePlace();
  const [w, h] = [(width * size) / 2, (height * size) / 2];
  return { left: x - w, right: x + w, top: y - h, bottom: y + h };
}

/** Sends the rockets that open into the words. */
export function launchTitle(): void {
  const { x, y, size, centers } = titlePlace();
  centers.forEach((center, i) => {
    const endX = x + center.x * size;
    launchRocket(LAUNCHES[i], endX + (i ? 0.12 : -0.12) * view.W, endX, y + center.y * size);
  });
}

/** Letters are images painted once: large text that moves is slow. The outlines go behind all the letters. */
function drawLetter({ char, color }: Letter, size: number, part: "outline" | "face"): void {
  drawStill(`title ${part} ${char} ${color}`, 0, 0, size * 0.7, 1, (c) => {
    setFont(c, size);
    c.lineJoin = "round";
    if (part === "outline") {
      c.strokeStyle = "#fffaf0";
      c.lineWidth = size * 0.24;
      c.strokeText(char, 0, 0);
      return;
    }
    c.strokeStyle = INK;
    c.lineWidth = size * 0.1;
    c.strokeText(char, 0, 0);
    const shine = c.createLinearGradient(0, -size * 0.35, 0, size * 0.35);
    shine.addColorStop(0, mixColors(color, "#ffffff", 0.45));
    shine.addColorStop(0.55, color);
    c.fillStyle = shine;
    c.fillText(char, 0, 0);
  });
}

export function drawTitle(): void {
  if (game.phase === "playing") return;
  const { letters, centers, x, y, size } = titlePlace();
  const home = game.phase === "home";
  const time = game.phaseTime;
  for (const part of ["outline", "face"] as const) {
    letters.forEach((letter, i) => {
      const center = centers[letter.word];
      const age = home ? time - LAUNCHES[letter.word] - FLIGHT_TIME : time - 0.5;
      if (age <= 0) return;
      g.save();
      if (home) {
        // From the heart of the firework to its place, then a slow wave.
        const u = clamp(age / UNFOLD_TIME, 0, 1);
        const out = easeOutBack(u);
        const side = letter.x - center.x;
        const arc = Math.sin(u * Math.PI) * 0.35;
        const wave = Math.sin(game.time * 2.2 - i * 0.55) * 0.03 * u;
        g.globalAlpha = clamp(age / 0.1, 0, 1);
        g.translate(x + (center.x + side * out) * size, y + (letter.y - arc + wave) * size);
        g.rotate((1 - u) * (1 - u) * (side < 0 ? -2.5 : 2.5));
        g.scale(0.15 + 0.85 * out, 0.15 + 0.85 * out);
      } else {
        g.globalAlpha = clamp(age / 0.8, 0, 1) * 0.85;
        g.translate(x + letter.x * size, y + letter.y * size);
      }
      drawLetter(letter, size, part);
      g.restore();
    });
  }
}
