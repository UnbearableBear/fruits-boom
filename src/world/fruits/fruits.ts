import { fruitColors, fruitLight, rottenColors } from "../../design/fruits.ts";
import { pen } from "../../design/sizes.ts";
import { view } from "../../engine/view.ts";
import { type Context, context2d, fillEllipse, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { mixColors } from "../../lib/color.ts";
import { TAU } from "../../lib/math.ts";
import { paintSmallCopy, shareSmallCopy } from "../explosion/grid.ts";
import { type FruitName, type FruitShape, SHAPES } from "./shapes.ts";

export interface Fruit extends FruitShape {
  rotten: false;
  /** Its picture, three radii wide. */
  whole: HTMLCanvasElement;
  outline: string;
  skin: string;
  juice: string;
  /** Of the cheeks. */
  light: string;
  radius: number;
}

export interface RottenFruit {
  rotten: true;
  whole: HTMLCanvasElement;
  name: FruitName;
  source: Fruit;
  outline: string;
  juice: string;
  radius: number;
  scale: number;
  faceY: number;
  faceScale: number;
}

export type AnyFruit = Fruit | RottenFruit;

const highlightY: Partial<Record<FruitName, number>> = { pear: 20, pineapple: -14 };

/** Renders a fruit at a given radius. */
export function renderFruit(fruit: Fruit, radius: number): HTMLCanvasElement {
  const k = (radius * view.D) / 100;
  const sprite = makeCanvas(300 * k, 300 * k);
  paintFruit(context2d(sprite), fruit, k);
  paintSmallCopy(sprite, (c, size) => paintFruit(c, fruit, size / 300));
  return sprite;
}

function paintFruit(c: Context, fruit: Fruit, k: number): void {
  c.scale(k, k);
  c.translate(150, 150);
  c.lineJoin = "round";
  fruit.drawBehind?.(c);
  fruit.path(c);
  c.fillStyle = fruit.skin;
  c.save();
  c.fill();
  c.clip();
  fruit.drawSkin?.(c);
  c.fillStyle = fruitLight.shade;
  c.beginPath();
  c.rect(-150, -150, 300, 300);
  c.ellipse(-16, -20, 103, 100, 0, 0, TAU, true);
  c.fill();
  if (fruit.name !== "banana") {
    fillEllipse(c, fruitLight.shine, -40, highlightY[fruit.name] ?? -42, 30, 20, -0.65);
  }
  c.restore();
  fruit.path(c);
  c.strokeStyle = fruit.outline;
  c.lineWidth = pen.medium;
  c.stroke();
  fruit.drawTop?.(c);
}

const blank = makeCanvas(1, 1);

export const FRUITS: Fruit[] = SHAPES.map((shape) => {
  const { outline, skin, juice } = fruitColors[shape.name];
  const light = mixColors(skin, fruitLight.cheeks, 0.62);
  return { ...shape, radius: 0, whole: blank, rotten: false, outline, skin, juice, light };
});

export function fruitNamed(name: FruitName): Fruit {
  const fruit = FRUITS.find((f) => f.name === name);
  if (!fruit) throw new Error(`Unknown fruit: ${name}`);
  return fruit;
}

const ROTTEN_NAMES: FruitName[] = ["apple", "orange", "banana", "strawberry"];

export const ROTTEN: RottenFruit[] = ROTTEN_NAMES.map((name) => {
  const source = fruitNamed(name);
  const { scale, faceY, faceScale } = source;
  return {
    rotten: true,
    name,
    source,
    outline: rottenColors.outline,
    juice: rottenColors.juice,
    scale,
    faceY,
    faceScale,
    radius: 0,
    whole: blank,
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
  c.fillStyle = rottenColors.skin;
  c.fillRect(0, 0, sprite.width, sprite.height);
  c.scale(k, k);
  c.translate(150, 150);
  for (const [x, y, r] of MOLD) {
    fillEllipse(c, rottenColors.mold, x, y, r, r * 0.8);
    fillEllipse(c, rottenColors.moldLight, x - 2, y - 2, r * 0.45, r * 0.35);
  }
  return sprite;
}

/** Redraws every fruit for the current screen size. */
export function buildFruitSprites(): void {
  for (const fruit of FRUITS) {
    freeCanvas(fruit.whole);
    fruit.radius = view.R * fruit.scale;
    fruit.whole = renderFruit(fruit, fruit.radius);
  }
  for (const rotten of ROTTEN) {
    freeCanvas(rotten.whole);
    rotten.radius = rotten.source.radius;
    rotten.whole = spoil(rotten.source.whole);
    shareSmallCopy(rotten.source.whole, rotten.whole);
  }
}
