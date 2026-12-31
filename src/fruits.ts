import {
  type Context,
  type Point,
  TAU,
  context2d,
  ellipse,
  fillEllipse,
  makeCanvas,
  mixColors,
} from "./util.ts";
import { view } from "./view.ts";

/* Fruits are drawn in their own units: a radius of about 100, centered on 0,0. */

type Draw = (c: Context) => void;

export type FruitName =
  | "watermelon"
  | "orange"
  | "apple"
  | "strawberry"
  | "banana"
  | "pineapple"
  | "kiwi"
  | "pear"
  | "lemon"
  | "plum";

interface FruitShape {
  name: FruitName;
  outline: string;
  skin: string;
  juice: string;
  /** Size relative to the base radius. */
  scale: number;
  faceY: number;
  faceScale: number;
  path: Draw;
  drawSkin?: Draw;
  drawFlesh: Draw;
  /** Stem and leaves, over the fruit. */
  drawTop?: Draw;
  /** Drawn behind the fruit (pineapple crown). */
  drawBehind?: Draw;
}

export interface Sprites {
  whole: HTMLCanvasElement;
  inside: HTMLCanvasElement;
}

export interface Fruit extends FruitShape, Sprites {
  rotten: false;
  light: string;
  shade: string;
  radius: number;
}

export interface RottenFruit extends Sprites {
  rotten: true;
  source: Fruit;
  outline: string;
  juice: string;
  radius: number;
  scale: number;
  faceY: number;
  faceScale: number;
}

export type AnyFruit = Fruit | RottenFruit;

const circle =
  (radius: number): Draw =>
  (c) =>
    ellipse(c, 0, 0, radius, radius);

function drawSegments(
  c: Context,
  radius: number,
  count: number,
  color: string,
  pith: string,
): void {
  fillEllipse(c, pith, 0, 0, radius, radius);
  for (let i = 0; i < count; i++) {
    const half = (Math.PI / count) * 0.86;
    const r = radius * 0.93;
    c.save();
    c.rotate((i * TAU) / count);
    c.beginPath();
    c.moveTo(0, -radius * 0.13);
    c.lineTo(Math.sin(-half) * r, -Math.cos(half) * r);
    c.arc(0, 0, r, -Math.PI / 2 - half, -Math.PI / 2 + half);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.lineJoin = "round";
    c.lineWidth = 6;
    c.strokeStyle = color;
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,.45)";
    c.lineWidth = 4;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(0, -radius * 0.45);
    c.lineTo(0, -radius * 0.7);
    c.stroke();
    c.restore();
  }
}

function drawSeed(c: Context, x: number, y: number, angle: number, color: string, size = 1): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  fillEllipse(c, color, 0, 0, 5 * size, 9 * size);
  c.restore();
}

function drawLeaf(
  c: Context,
  x: number,
  y: number,
  angle: number,
  length: number,
  color = "#8dcb95",
): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(length * 0.5, -length * 0.42, length, 0);
  c.quadraticCurveTo(length * 0.5, length * 0.42, 0, 0);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 4.5;
  c.lineJoin = "round";
  c.strokeStyle = "#5b9a72";
  c.stroke();
  c.restore();
}

function drawStem(c: Context, x: number, y: number, height: number, bend: number): void {
  c.lineCap = "round";
  c.strokeStyle = "#7c5e4e";
  c.lineWidth = 15;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x, y - height * 0.6, x + bend, y - height);
  c.stroke();
  c.strokeStyle = "#b08d73";
  c.lineWidth = 7;
  c.stroke();
}

/** Fills a scaled copy of a path. */
function fillScaled(c: Context, path: Draw, color: string, sx: number, sy: number, dy = 0): void {
  c.save();
  c.translate(0, dy);
  c.scale(sx, sy);
  path(c);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function drawPores(c: Context, count: number, color: string, squash: number): void {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const r = 18 * Math.sqrt(i);
    fillEllipse(c, color, Math.cos(a) * r, Math.sin(a) * r * squash, 3, 3);
  }
}

function around(
  count: number,
  radius: number,
  draw: (x: number, y: number, angle: number) => void,
): void {
  for (let i = 0; i < count; i++) {
    const a = (i * TAU) / count;
    draw(Math.cos(a) * radius, Math.sin(a) * radius, a + Math.PI / 2);
  }
}

const applePath: Draw = (c) => {
  c.beginPath();
  c.moveTo(0, -62);
  c.bezierCurveTo(30, -95, 98, -80, 94, -8);
  c.bezierCurveTo(92, 55, 48, 98, 0, 84);
  c.bezierCurveTo(-48, 98, -92, 55, -94, -8);
  c.bezierCurveTo(-98, -80, -30, -95, 0, -62);
  c.closePath();
};

const pearPath: Draw = (c) => {
  c.beginPath();
  c.moveTo(0, -104);
  c.bezierCurveTo(46, -104, 40, -46, 62, -14);
  c.bezierCurveTo(100, 38, 72, 100, 0, 100);
  c.bezierCurveTo(-72, 100, -100, 38, -62, -14);
  c.bezierCurveTo(-40, -46, -46, -104, 0, -104);
  c.closePath();
};

const strawberryPath: Draw = (c) => {
  c.beginPath();
  c.moveTo(0, -68);
  c.bezierCurveTo(52, -92, 102, -58, 90, -6);
  c.bezierCurveTo(78, 48, 30, 104, 0, 106);
  c.bezierCurveTo(-30, 104, -78, 48, -90, -6);
  c.bezierCurveTo(-102, -58, -52, -92, 0, -68);
  c.closePath();
};

const lemonPath: Draw = (c) => {
  c.beginPath();
  c.moveTo(-116, 0);
  c.bezierCurveTo(-98, -10, -88, -74, 0, -76);
  c.bezierCurveTo(88, -74, 98, -10, 116, 0);
  c.bezierCurveTo(98, 10, 88, 74, 0, 76);
  c.bezierCurveTo(-88, 74, -98, 10, -116, 0);
  c.closePath();
};

const bananaPath: Draw = (c) => {
  c.beginPath();
  c.moveTo(-122, -52);
  c.bezierCurveTo(-112, -66, -100, -62, -94, -50);
  c.bezierCurveTo(-62, 2, 62, 2, 94, -50);
  c.bezierCurveTo(100, -62, 114, -64, 122, -50);
  c.bezierCurveTo(116, 96, -116, 96, -122, -52);
  c.closePath();
};

const SHAPES: FruitShape[] = [
  {
    name: "watermelon",
    outline: "#4b8a66",
    skin: "#93d197",
    juice: "#f58c92",
    scale: 1.22,
    faceY: 8,
    faceScale: 1.1,
    path: circle(100),
    drawSkin(c) {
      c.strokeStyle = "#66b37c";
      c.lineWidth = 15;
      c.lineCap = "round";
      for (const x of [-78, -40, 0, 40, 78]) {
        c.beginPath();
        c.moveTo(x * 0.35, -110);
        for (let i = 0; i <= 6; i++) {
          const y = -100 + i * 34;
          c.lineTo(x * Math.sqrt(Math.max(0.1, 1 - (y * y) / 11500)) + (i % 2 ? 7 : -7), y);
        }
        c.stroke();
      }
    },
    drawFlesh(c) {
      fillEllipse(c, "#eef7df", 0, 0, 87, 87);
      fillEllipse(c, "#f58c92", 0, 0, 78, 78);
      fillEllipse(c, "#f9a3a4", -10, -12, 50, 48);
      around(9, 52, (x, y, a) => drawSeed(c, x, y, a, "#5e4152", 1.1));
      around(4, 22, (x, y, a) => drawSeed(c, x, y, a, "#5e4152"));
    },
  },
  {
    name: "orange",
    outline: "#c47d3c",
    skin: "#f9b469",
    juice: "#f9b469",
    scale: 1,
    faceY: 10,
    faceScale: 1,
    path: circle(94),
    drawSkin: (c) => drawPores(c, 22, "rgba(190,110,40,.28)", 1),
    drawTop(c) {
      drawLeaf(c, 2, -88, -0.35, 52);
      fillEllipse(c, "#6fae7e", 0, -88, 9, 7);
    },
    drawFlesh: (c) => drawSegments(c, 82, 9, "#fabb70", "#fff3d6"),
  },
  {
    name: "apple",
    outline: "#b2525f",
    skin: "#ee8080",
    juice: "#fbeec0",
    scale: 1,
    faceY: 14,
    faceScale: 1,
    path: applePath,
    drawTop(c) {
      drawStem(c, 0, -60, 38, 10);
      drawLeaf(c, 8, -78, -0.5, 50);
    },
    drawFlesh(c) {
      fillScaled(c, applePath, "#fdf3d8", 0.87, 0.87);
      c.strokeStyle = "#ead9ac";
      c.lineWidth = 5;
      c.save();
      c.scale(0.42, 0.42);
      applePath(c);
      c.stroke();
      c.restore();
      drawSeed(c, -13, 6, 0.35, "#7d5a4c", 1.3);
      drawSeed(c, 13, 6, -0.35, "#7d5a4c", 1.3);
    },
  },
  {
    name: "strawberry",
    outline: "#b84c67",
    skin: "#f27a8e",
    juice: "#f27a8e",
    scale: 0.98,
    faceY: 0,
    faceScale: 0.95,
    path: strawberryPath,
    drawSkin(c) {
      const seeds: Point[] = [
        [-60, -38],
        [60, -38],
        [-68, 2],
        [68, 2],
        [-46, 42],
        [46, 42],
        [0, -48],
        [-20, 72],
        [20, 72],
        [0, 50],
      ];
      for (const [x, y] of seeds) drawSeed(c, x, y, 0, "#fbe6a2", 0.75);
    },
    drawTop(c) {
      for (const a of [-2.95, -2.4, -0.74, -0.19]) drawLeaf(c, 0, -70, a, 54);
      drawLeaf(c, 0, -72, 1.57, 34);
      drawStem(c, 0, -74, 24, 6);
    },
    drawFlesh(c) {
      fillScaled(c, strawberryPath, "#f9a9b2", 0.86, 0.86);
      fillScaled(c, strawberryPath, "#fcd6da", 0.55, 0.6);
      fillScaled(c, strawberryPath, "#fff", 0.26, 0.38);
    },
  },
  {
    name: "banana",
    outline: "#c39c48",
    skin: "#f9dd80",
    juice: "#fbe79c",
    scale: 1.12,
    faceY: 22,
    faceScale: 0.85,
    path: bananaPath,
    drawSkin(c) {
      c.strokeStyle = "rgba(205,140,0,.4)";
      c.lineWidth = 6;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-104, -30);
      c.bezierCurveTo(-74, 66, 74, 66, 104, -30);
      c.stroke();
      c.fillStyle = "#9a7a5a";
      c.fillRect(-130, -70, 28, 20);
      c.fillRect(102, -70, 30, 20);
    },
    drawFlesh(c) {
      fillScaled(c, bananaPath, "#fffbe8", 0.88, 0.76, 2);
      for (const x of [-56, -28, 0, 28, 56])
        fillEllipse(c, "#dcbc6a", x, 30 - x * x * 0.0065, 5, 4);
    },
  },
  {
    name: "pineapple",
    outline: "#bb8843",
    skin: "#f6c86c",
    juice: "#fadb86",
    scale: 1.12,
    faceY: 28,
    faceScale: 0.9,
    path: (c) => ellipse(c, 0, 22, 76, 88),
    drawSkin(c) {
      c.strokeStyle = "rgba(170,85,0,.45)";
      c.lineWidth = 5;
      for (let i = -6; i < 7; i++) {
        for (const side of [-1, 1]) {
          c.beginPath();
          c.moveTo(i * 32 + side * 110, -80);
          c.lineTo(i * 32 - side * 110, 130);
          c.stroke();
        }
      }
    },
    drawBehind(c) {
      const leaves: Point[] = [
        [-1.15, 62],
        [-1.99, 62],
        [-0.75, 66],
        [-2.39, 66],
        [-1.35, 82],
        [-1.79, 82],
        [-1.57, 92],
      ];
      leaves.forEach(([angle, length], i) =>
        drawLeaf(c, 0, -52, angle, length, i % 2 ? "#7dbd8c" : "#97d0a0"),
      );
    },
    drawFlesh(c) {
      fillEllipse(c, "#fbe28c", 0, 22, 64, 76);
      fillEllipse(c, "#fdf0bd", 0, 22, 20, 46);
      c.strokeStyle = "#f0c768";
      c.lineWidth = 5;
      c.lineCap = "round";
      around(14, 1, (x, y) => {
        c.beginPath();
        c.moveTo(x * 32, 22 + y * 52);
        c.lineTo(x * 50, 22 + y * 64);
        c.stroke();
      });
    },
  },
  {
    name: "kiwi",
    outline: "#80654d",
    skin: "#bb9a78",
    juice: "#b5db8c",
    scale: 0.92,
    faceY: 8,
    faceScale: 1,
    path: (c) => ellipse(c, 0, 0, 98, 86),
    drawSkin(c) {
      c.strokeStyle = "rgba(120,85,55,.4)";
      c.lineWidth = 4;
      c.lineCap = "round";
      for (let i = 0; i < 34; i++) {
        const a = i * 2.4;
        const r = 16 * Math.sqrt(i);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r * 0.86;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + 5, y + 9);
        c.stroke();
      }
    },
    drawFlesh(c) {
      fillEllipse(c, "#b5db8c", 0, 0, 86, 74);
      fillEllipse(c, "#cbe8a4", 0, 0, 56, 46);
      fillEllipse(c, "#fbfde9", 0, 0, 26, 20);
      around(16, 1, (x, y, a) => drawSeed(c, x * 42, y * 35, a, "#54483f", 0.75));
    },
  },
  {
    name: "pear",
    outline: "#8d9c51",
    skin: "#cfdf8c",
    juice: "#e3edae",
    scale: 1.06,
    faceY: 34,
    faceScale: 1,
    path: pearPath,
    drawSkin(c) {
      const spots: Point[] = [
        [-44, 66],
        [50, 58],
        [-28, -50],
        [24, -66],
        [60, 30],
      ];
      for (const [x, y] of spots) fillEllipse(c, "rgba(120,140,20,.35)", x, y, 4, 4);
    },
    drawTop(c) {
      drawStem(c, 0, -100, 32, 10);
      drawLeaf(c, 7, -112, -0.2, 44);
    },
    drawFlesh(c) {
      fillScaled(c, pearPath, "#fcfbe6", 0.86, 0.88, 2);
      c.save();
      c.translate(0, 34);
      c.strokeStyle = "#dfe0b4";
      c.lineWidth = 5;
      ellipse(c, 0, 0, 26, 32);
      c.stroke();
      drawSeed(c, -10, 2, 0.3, "#7d5a4c", 1.2);
      drawSeed(c, 10, 2, -0.3, "#7d5a4c", 1.2);
      c.restore();
    },
  },
  {
    name: "lemon",
    outline: "#c4aa49",
    skin: "#fbea8e",
    juice: "#fbea8e",
    scale: 1,
    faceY: 8,
    faceScale: 0.92,
    path: lemonPath,
    drawSkin: (c) => drawPores(c, 20, "rgba(200,150,0,.25)", 0.75),
    drawFlesh(c) {
      fillScaled(c, lemonPath, "#fffce4", 0.92, 0.9);
      c.save();
      c.scale(1.12, 0.92);
      drawSegments(c, 66, 8, "#fbe984", "#fffce4");
      c.restore();
    },
  },
  {
    name: "plum",
    outline: "#6d60ad",
    skin: "#ab9ee2",
    juice: "#c5a0dc",
    scale: 0.92,
    faceY: 8,
    faceScale: 1,
    path: circle(92),
    drawSkin(c) {
      c.strokeStyle = "rgba(90,75,170,.4)";
      c.lineWidth = 6;
      c.beginPath();
      c.moveTo(0, -92);
      c.quadraticCurveTo(-50, -50, -46, 0);
      c.stroke();
    },
    drawTop(c) {
      drawStem(c, 0, -86, 28, 8);
      drawLeaf(c, 6, -98, -0.2, 46);
    },
    drawFlesh(c) {
      fillEllipse(c, "#fbd08a", 0, 0, 80, 80);
      fillEllipse(c, "#fcdfab", -8, -10, 56, 54);
      fillEllipse(c, "#a07a5f", 0, 4, 24, 32);
      fillEllipse(c, "#b9927a", -5, -3, 10, 16);
    },
  },
];

const highlightY: Partial<Record<FruitName, number>> = { pear: 20, pineapple: -14 };

function render(fruit: FruitShape, radius: number, draw: Draw): HTMLCanvasElement {
  const k = (radius * view.D) / 100;
  const sprite = makeCanvas(300 * k, 300 * k);
  const c = context2d(sprite);
  c.scale(k, k);
  c.translate(150, 150);
  c.lineJoin = "round";
  fruit.drawBehind?.(c);
  fruit.path(c);
  c.fillStyle = fruit.skin;
  c.save();
  c.fill();
  c.clip();
  draw(c);
  c.restore();
  fruit.path(c);
  c.strokeStyle = fruit.outline;
  c.lineWidth = 5;
  c.stroke();
  fruit.drawTop?.(c);
  return sprite;
}

/** Renders the cut face of a fruit at a given radius. */
export function renderInside(fruit: FruitShape, radius: number): HTMLCanvasElement {
  return render(fruit, radius, fruit.drawFlesh);
}

/** Renders a fruit at a given radius: the whole fruit and its cut face. */
export function renderFruit(fruit: FruitShape, radius: number): Sprites {
  const whole = render(fruit, radius, (c) => {
    fruit.drawSkin?.(c);
    c.fillStyle = "rgba(80,60,140,.13)";
    c.beginPath();
    c.rect(-150, -150, 300, 300);
    c.ellipse(-16, -20, 103, 100, 0, 0, TAU, true);
    c.fill();
    if (fruit.name !== "banana") {
      fillEllipse(c, "rgba(255,255,255,.2)", -40, highlightY[fruit.name] ?? -42, 30, 20, -0.65);
    }
  });
  return { whole, inside: renderInside(fruit, radius) };
}

const blank = makeCanvas(1, 1);

export const FRUITS: Fruit[] = SHAPES.map((shape) => ({
  ...shape,
  rotten: false,
  light: mixColors(shape.skin, "#fffaf0", 0.62),
  shade: mixColors(shape.skin, shape.outline, 0.28),
  radius: 0,
  whole: blank,
  inside: blank,
}));

export function fruitNamed(name: FruitName): Fruit {
  const fruit = FRUITS.find((f) => f.name === name);
  if (!fruit) throw new Error(`Unknown fruit: ${name}`);
  return fruit;
}

export const ROTTEN_JUICE = "#6b5a1e";
const ROTTEN_NAMES: FruitName[] = ["apple", "orange", "banana", "strawberry"];

export const ROTTEN: RottenFruit[] = ROTTEN_NAMES.map((name) => {
  const source = fruitNamed(name);
  const { scale, faceY, faceScale } = source;
  return {
    rotten: true,
    source,
    outline: "#5f5c33",
    juice: ROTTEN_JUICE,
    scale,
    faceY,
    faceScale,
    radius: 0,
    whole: blank,
    inside: blank,
  };
});

const MOLD: [x: number, y: number, r: number][] = [
  [-58, -40, 17],
  [52, -52, 13],
  [66, 30, 18],
  [-62, 48, 14],
  [8, 74, 16],
  [-8, -64, 10],
];

function spoil(image: HTMLCanvasElement): HTMLCanvasElement {
  const sprite = makeCanvas(image.width, image.height);
  const c = context2d(sprite);
  const k = image.width / 300;
  c.drawImage(image, 0, 0);
  c.globalCompositeOperation = "source-atop";
  c.fillStyle = "rgba(126,136,72,.74)";
  c.fillRect(0, 0, sprite.width, sprite.height);
  c.scale(k, k);
  c.translate(150, 150);
  for (const [x, y, r] of MOLD) {
    fillEllipse(c, "rgba(88,80,50,.75)", x, y, r, r * 0.8);
    fillEllipse(c, "rgba(200,212,150,.85)", x - 2, y - 2, r * 0.45, r * 0.35);
  }
  return sprite;
}

/** Redraws every fruit for the current screen size. */
export function buildFruitSprites(): void {
  for (const fruit of FRUITS) {
    fruit.radius = view.R * fruit.scale;
    Object.assign(fruit, renderFruit(fruit, fruit.radius));
  }
  for (const rotten of ROTTEN) {
    rotten.radius = rotten.source.radius;
    rotten.whole = spoil(rotten.source.whole);
    rotten.inside = spoil(rotten.source.inside);
  }
}
