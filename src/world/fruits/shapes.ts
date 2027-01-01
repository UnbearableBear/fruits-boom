import { fruitColors, plantColors } from "../../design/fruits.ts";
import { pen } from "../../design/sizes.ts";
import { type Context, ellipse, fillEllipse } from "../../lib/canvas.ts";
import { type Point } from "../../lib/geometry.ts";

/* Fruits are drawn in their own units: a radius of about 100, centered on 0,0. */

type Draw = (c: Context) => void;

export type FruitName = keyof typeof fruitColors;

export interface FruitShape {
  name: FruitName;
  /** Size relative to the base radius. */
  scale: number;
  faceY: number;
  faceScale: number;
  path: Draw;
  drawSkin?: Draw;
  /** Stem and leaves, over the fruit. */
  drawTop?: Draw;
  /** Drawn behind the fruit (pineapple crown). */
  drawBehind?: Draw;
}

const circle =
  (radius: number): Draw =>
  (c) =>
    ellipse(c, 0, 0, radius, radius);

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
  color = plantColors.leaf,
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
  c.lineWidth = pen.medium;
  c.lineJoin = "round";
  c.strokeStyle = plantColors.leafOutline;
  c.stroke();
  c.restore();
}

function drawStem(c: Context, x: number, y: number, height: number, bend: number): void {
  c.lineCap = "round";
  c.strokeStyle = plantColors.stemOutline;
  c.lineWidth = pen.thick;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x, y - height * 0.6, x + bend, y - height);
  c.stroke();
  c.strokeStyle = plantColors.stem;
  c.lineWidth = pen.bold;
  c.stroke();
}

function drawPores(c: Context, count: number, color: string, squash: number): void {
  for (let i = 0; i < count; i++) {
    const a = i * 2.4;
    const r = 18 * Math.sqrt(i);
    fillEllipse(c, color, Math.cos(a) * r, Math.sin(a) * r * squash, 3, 3);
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

export const SHAPES: FruitShape[] = [
  {
    name: "watermelon",
    scale: 1.22,
    faceY: 8,
    faceScale: 1.1,
    path: circle(100),
    drawSkin(c) {
      c.strokeStyle = fruitColors.watermelon.stripe;
      c.lineWidth = pen.thick;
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
  },
  {
    name: "orange",
    scale: 1,
    faceY: 10,
    faceScale: 1,
    path: circle(94),
    drawSkin: (c) => drawPores(c, 22, fruitColors.orange.pores, 1),
    drawTop(c) {
      drawLeaf(c, 2, -88, -0.35, 52);
      fillEllipse(c, plantColors.leafBase, 0, -88, 9, 7);
    },
  },
  {
    name: "apple",
    scale: 1,
    faceY: 14,
    faceScale: 1,
    path: applePath,
    drawTop(c) {
      drawStem(c, 0, -60, 38, 10);
      drawLeaf(c, 8, -78, -0.5, 50);
    },
  },
  {
    name: "strawberry",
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
      for (const [x, y] of seeds) drawSeed(c, x, y, 0, fruitColors.strawberry.seed, 0.75);
    },
    drawTop(c) {
      for (const a of [-2.95, -2.4, -0.74, -0.19]) drawLeaf(c, 0, -70, a, 54);
      drawLeaf(c, 0, -72, 1.57, 34);
      drawStem(c, 0, -74, 24, 6);
    },
  },
  {
    name: "banana",
    scale: 1.12,
    faceY: 22,
    faceScale: 0.85,
    path: bananaPath,
    drawSkin(c) {
      c.strokeStyle = fruitColors.banana.ridge;
      c.lineWidth = pen.bold;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-104, -30);
      c.bezierCurveTo(-74, 66, 74, 66, 104, -30);
      c.stroke();
      c.fillStyle = fruitColors.banana.tip;
      c.fillRect(-130, -70, 28, 20);
      c.fillRect(102, -70, 30, 20);
    },
  },
  {
    name: "pineapple",
    scale: 1.12,
    faceY: 28,
    faceScale: 0.9,
    path: (c) => ellipse(c, 0, 22, 76, 88),
    drawSkin(c) {
      c.strokeStyle = fruitColors.pineapple.scales;
      c.lineWidth = pen.medium;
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
        drawLeaf(
          c,
          0,
          -52,
          angle,
          length,
          i % 2 ? fruitColors.pineapple.leafDark : fruitColors.pineapple.leaf,
        ),
      );
    },
  },
  {
    name: "kiwi",
    scale: 0.92,
    faceY: 8,
    faceScale: 1,
    path: (c) => ellipse(c, 0, 0, 98, 86),
    drawSkin(c) {
      c.strokeStyle = fruitColors.kiwi.hair;
      c.lineWidth = pen.medium;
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
  },
  {
    name: "pear",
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
      for (const [x, y] of spots) fillEllipse(c, fruitColors.pear.spots, x, y, 4, 4);
    },
    drawTop(c) {
      drawStem(c, 0, -100, 32, 10);
      drawLeaf(c, 7, -112, -0.2, 44);
    },
  },
  {
    name: "lemon",
    scale: 1,
    faceY: 8,
    faceScale: 0.92,
    path: lemonPath,
    drawSkin: (c) => drawPores(c, 20, fruitColors.lemon.pores, 0.75),
  },
  {
    name: "plum",
    scale: 0.92,
    faceY: 8,
    faceScale: 1,
    path: circle(92),
    drawSkin(c) {
      c.strokeStyle = fruitColors.plum.crease;
      c.lineWidth = pen.bold;
      c.beginPath();
      c.moveTo(0, -92);
      c.quadraticCurveTo(-50, -50, -46, 0);
      c.stroke();
    },
    drawTop(c) {
      drawStem(c, 0, -86, 28, 8);
      drawLeaf(c, 6, -98, -0.2, 46);
    },
  },
];
