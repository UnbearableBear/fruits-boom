import { fruitColors, fruitLight, rottenColors } from "../../design/fruits.ts";
import { pen } from "../../design/sizes.ts";
import { view } from "../../engine/view.ts";
import { context2d, fillEllipse, freeCanvas, makeCanvas } from "../../lib/canvas.ts";
import { mixColors } from "../../lib/color.ts";
import { TAU } from "../../lib/math.ts";
import { type Draw, type FruitName, type FruitShape, SHAPES } from "./shapes.ts";

export interface Sprites {
  whole: HTMLCanvasElement;
  inside: HTMLCanvasElement;
}

export interface Fruit extends FruitShape, Sprites {
  rotten: false;
  outline: string;
  skin: string;
  juice: string;
  /** Of the cheeks. */
  light: string;
  radius: number;
}

export interface RottenFruit extends Sprites {
  rotten: true;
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

function render(fruit: Fruit, radius: number, draw: Draw): HTMLCanvasElement {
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
  c.lineWidth = pen.medium;
  c.stroke();
  fruit.drawTop?.(c);
  return sprite;
}

/** Renders the cut face of a fruit at a given radius. */
function renderInside(fruit: Fruit, radius: number): HTMLCanvasElement {
  return render(fruit, radius, fruit.drawFlesh);
}

/** Renders a fruit at a given radius: the whole fruit and its cut face. */
export function renderFruit(fruit: Fruit, radius: number): Sprites {
  const whole = render(fruit, radius, (c) => {
    fruit.drawSkin?.(c);
    c.fillStyle = fruitLight.shade;
    c.beginPath();
    c.rect(-150, -150, 300, 300);
    c.ellipse(-16, -20, 103, 100, 0, 0, TAU, true);
    c.fill();
    if (fruit.name !== "banana") {
      fillEllipse(c, fruitLight.shine, -40, highlightY[fruit.name] ?? -42, 30, 20, -0.65);
    }
  });
  return { whole, inside: renderInside(fruit, radius) };
}

const blank = makeCanvas(1, 1);

export const FRUITS: Fruit[] = SHAPES.map((shape) => {
  const { outline, skin, juice } = fruitColors[shape.name];
  const light = mixColors(skin, fruitLight.cheeks, 0.62);
  const sprites = { radius: 0, whole: blank, inside: blank };
  return { ...shape, ...sprites, rotten: false, outline, skin, juice, light };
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

/** Frees the pictures of a fruit, which are large. */
export function freeFruit({ whole, inside }: Sprites): void {
  freeCanvas(whole);
  freeCanvas(inside);
}

/** Redraws every fruit for the current screen size. */
export function buildFruitSprites(): void {
  for (const fruit of FRUITS) {
    freeFruit(fruit);
    fruit.radius = view.R * fruit.scale;
    Object.assign(fruit, renderFruit(fruit, fruit.radius));
  }
  for (const rotten of ROTTEN) {
    freeFruit(rotten);
    rotten.radius = rotten.source.radius;
    rotten.whole = spoil(rotten.source.whole);
    rotten.inside = spoil(rotten.source.inside);
  }
}
