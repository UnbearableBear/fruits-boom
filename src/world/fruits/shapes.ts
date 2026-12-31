import { fruitColors, fruitLight, plantColors } from "../../design/fruits.ts";
import { pen } from "../../design/sizes.ts";
import { type Context, ellipse, fillEllipse } from "../../lib/canvas.ts";
import { type Point } from "../../lib/geometry.ts";
import { TAU } from "../../lib/math.ts";

/* Fruits are drawn in their own units: a radius of about 100, centered on 0,0. */

export type Draw = (c: Context) => void;

export type FruitName = keyof typeof fruitColors;

export interface FruitShape {
  name: FruitName;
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
    c.lineWidth = pen.bold;
    c.strokeStyle = color;
    c.stroke();
    c.strokeStyle = fruitLight.segmentShine;
    c.lineWidth = pen.medium;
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
    drawFlesh(c) {
      fillEllipse(c, fruitColors.watermelon.rind, 0, 0, 87, 87);
      fillEllipse(c, fruitColors.watermelon.flesh, 0, 0, 78, 78);
      fillEllipse(c, fruitColors.watermelon.heart, -10, -12, 50, 48);
      around(9, 52, (x, y, a) => drawSeed(c, x, y, a, fruitColors.watermelon.seed, 1.1));
      around(4, 22, (x, y, a) => drawSeed(c, x, y, a, fruitColors.watermelon.seed));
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
    drawFlesh: (c) => drawSegments(c, 82, 9, fruitColors.orange.segment, fruitColors.orange.pith),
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
    drawFlesh(c) {
      fillScaled(c, applePath, fruitColors.apple.flesh, 0.87, 0.87);
      c.strokeStyle = fruitColors.apple.core;
      c.lineWidth = pen.medium;
      c.save();
      c.scale(0.42, 0.42);
      applePath(c);
      c.stroke();
      c.restore();
      drawSeed(c, -13, 6, 0.35, fruitColors.apple.seed, 1.3);
      drawSeed(c, 13, 6, -0.35, fruitColors.apple.seed, 1.3);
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
    drawFlesh(c) {
      fillScaled(c, strawberryPath, fruitColors.strawberry.flesh, 0.86, 0.86);
      fillScaled(c, strawberryPath, fruitColors.strawberry.heart, 0.55, 0.6);
      fillScaled(c, strawberryPath, fruitColors.strawberry.core, 0.26, 0.38);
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
    drawFlesh(c) {
      fillScaled(c, bananaPath, fruitColors.banana.flesh, 0.88, 0.76, 2);
      for (const x of [-56, -28, 0, 28, 56])
        fillEllipse(c, fruitColors.banana.seed, x, 30 - x * x * 0.0065, 5, 4);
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
    drawFlesh(c) {
      fillEllipse(c, fruitColors.pineapple.flesh, 0, 22, 64, 76);
      fillEllipse(c, fruitColors.pineapple.core, 0, 22, 20, 46);
      c.strokeStyle = fruitColors.pineapple.fibers;
      c.lineWidth = pen.medium;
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
    drawFlesh(c) {
      fillEllipse(c, fruitColors.kiwi.flesh, 0, 0, 86, 74);
      fillEllipse(c, fruitColors.kiwi.heart, 0, 0, 56, 46);
      fillEllipse(c, fruitColors.kiwi.core, 0, 0, 26, 20);
      around(16, 1, (x, y, a) => drawSeed(c, x * 42, y * 35, a, fruitColors.kiwi.seed, 0.75));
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
    drawFlesh(c) {
      fillScaled(c, pearPath, fruitColors.pear.flesh, 0.86, 0.88, 2);
      c.save();
      c.translate(0, 34);
      c.strokeStyle = fruitColors.pear.core;
      c.lineWidth = pen.medium;
      ellipse(c, 0, 0, 26, 32);
      c.stroke();
      drawSeed(c, -10, 2, 0.3, fruitColors.pear.seed, 1.2);
      drawSeed(c, 10, 2, -0.3, fruitColors.pear.seed, 1.2);
      c.restore();
    },
  },
  {
    name: "lemon",
    scale: 1,
    faceY: 8,
    faceScale: 0.92,
    path: lemonPath,
    drawSkin: (c) => drawPores(c, 20, fruitColors.lemon.pores, 0.75),
    drawFlesh(c) {
      fillScaled(c, lemonPath, fruitColors.lemon.pith, 0.92, 0.9);
      c.save();
      c.scale(1.12, 0.92);
      drawSegments(c, 66, 8, fruitColors.lemon.segment, fruitColors.lemon.pith);
      c.restore();
    },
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
    drawFlesh(c) {
      fillEllipse(c, fruitColors.plum.flesh, 0, 0, 80, 80);
      fillEllipse(c, fruitColors.plum.heart, -8, -10, 56, 54);
      fillEllipse(c, fruitColors.plum.stone, 0, 4, 24, 32);
      fillEllipse(c, fruitColors.plum.stoneLight, -5, -3, 10, 16);
    },
  },
];
