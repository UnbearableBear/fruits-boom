import { FIREWORKS, fireworkColors, prizeColors } from "../../design/pictures.ts";
import { view } from "../../engine/view.ts";
import { TAU, bag, pick, rand } from "../../lib/math.ts";
import { FLIGHT_TIME, LONGEST_LIFE } from "../../world/fireworks.ts";
import { FLOWER_RADIUS, FLOWER_Y } from "../../world/prizes.ts";
import { type FireworkShape, type Rocket, cutShare, game } from "../../world/state.ts";
import { DUSK, PRIZE_GAP, nightLength, prizesFor, showLength } from "./timeline.ts";

/*
 * The fireworks, in the order of a traditional show: slow volleys that grow little by little, flowers alone in the sky
 * for those who cut enough fruits, then the bouquet and its golden rain. It is calm: each firework has time to fall.
 * The share of the fruits that were cut makes all of it longer, denser and larger.
 */

type Look = Pick<Rocket, "shape" | "size" | "colors">;

/** Where a rocket opens. Places are shares of the screen, and times are in seconds from the start of the show. */
interface Shot extends Look {
  time: number;
  startX: number;
  endX: number;
  endY: number;
}

/** Between the volleys and the bouquet. */
const SILENCE = 1.2;
/** The last sparks of the volleys are gone before the flowers. Then the last one is there for a moment before the bouquet. */
const BEFORE_PRIZE = 4.3;
const AFTER_PRIZE = 4;
/** Between two neighbors, when a volley does not open all at once. */
const RIPPLE = 0.25;

/** The willow, which falls for a long time, is only for the end. */
const VOLLEY_SHAPES: FireworkShape[] = [
  "peony",
  "double",
  "saturn",
  "palm",
  "chameleon",
  "glitter",
  "cluster",
];
const BOUQUET_SHAPES = VOLLEY_SHAPES.filter((shape) => shape !== "saturn");

/** How rockets that leave together are placed, from -1 on the left to 1 on the right: how low each one opens. */
const FORMATIONS: ((side: number) => number)[] = [
  // The middle ones higher, or lower, then a slope on either side, then a line.
  (side) => Math.abs(side) * 0.1,
  (side) => (1 - Math.abs(side)) * 0.1,
  (side) => (1 + side) * 0.07,
  (side) => (1 - side) * 0.07,
  () => 0.04,
];

/** In which order they open: from the middle, from the sides, from the left, from the right, or all at once. */
const ORDERS: ((side: number) => number)[] = [
  (side) => Math.abs(side),
  (side) => 1 - Math.abs(side),
  (side) => 1 + side,
  (side) => 1 - side,
  () => 0,
];

/** Rockets that leave together and open side by side. With two looks, every other one is different. */
function volley(time: number, count: number, looks: Look[]): Shot[] {
  const isFan = count > 2 && Math.random() < 0.4;
  const center = count === 1 ? rand(0.25, 0.75) : rand(0.46, 0.54);
  const top = rand(0.15, 0.27);
  const width = count === 2 ? rand(0.17, 0.27) : rand(0.28, 0.36);
  const lower = pick(FORMATIONS);
  const order = pick(ORDERS);
  return Array.from({ length: count }, (_, i): Shot => {
    const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
    const endX = center + side * width;
    return {
      ...looks[i % looks.length],
      time: time + order(side) * RIPPLE,
      startX: isFan ? 0.5 + side * 0.05 : endX + rand(-0.06, 0.06),
      endX,
      endY: top + lower(side) + rand(-0.015, 0.015),
    };
  });
}

/** The whole show, for this share of the fruits. */
function planShow(share: number): Shot[] {
  if (!share) return volley(0, 1, [{ shape: "peony", size: 0.12, colors: pick(FIREWORKS) }]);
  const size = 0.2 + 0.12 * share;
  const bouquet = 1.5 + 3.5 * share;
  // The last ones have time to fade before the day comes back.
  const end = showLength(share) - FLIGHT_TIME - LONGEST_LIFE;
  const bouquetStart = end - bouquet;
  const prizes = prizesFor(share);
  const prizeStart = bouquetStart - AFTER_PRIZE - (prizes.length - 1) * PRIZE_GAP;
  const volleysEnd = prizes.length ? prizeStart - BEFORE_PRIZE : bouquetStart - SILENCE;
  const shots: Shot[] = [];

  const nextShape = bag(VOLLEY_SHAPES);
  const nextColors = bag(FIREWORKS);
  const nextLook = (): Look => ({
    shape: nextShape(),
    size: size * rand(0.85, 1.15),
    colors: nextColors(),
  });
  let time = 0;
  while (time <= volleysEnd) {
    const progress = time / volleysEnd;
    // Little by little, there are more of them: one more or one less, now and then.
    const count = Math.max(1, Math.round(1 + 2 * progress * share + rand(-0.6, 0.6)));
    const look = nextLook();
    const looks = [look];
    if (count > 1 && Math.random() < 0.35) looks.push({ ...look, colors: nextColors() });
    shots.push(...volley(time, count, looks));
    time += (2.3 - 0.4 * progress * share) * rand(0.8, 1.2);
  }

  prizes.forEach(({ shape, size }, i) => {
    const time = prizeStart + i * PRIZE_GAP;
    const colors = prizeColors[shape];
    const flower: Shot = { shape, size, colors, time, startX: 0.5, endX: 0.5, endY: 0.4 };
    shots.push(flower);
    // Two small hearts come beside it: see placeHearts().
    const heart: Shot = { ...flower, shape: "heart", size: 0.1, colors: prizeColors.heart };
    if (shape === "dahlia")
      shots.push({ ...heart, time: time + 0.5 }, { ...heart, time: time + 0.5 });
  });

  // One after the other, here and there, never twice at the same place in a row.
  const start = rand(0, TAU);
  const stride = rand(1.6, 2.5) * (Math.random() < 0.5 ? 1 : -1);
  const count = Math.round(1 + 9 * share);
  for (let i = 0; i < count; i++) {
    const progress = i / count;
    const x = 0.5 + 0.38 * Math.sin(start + i * stride) + rand(-0.05, 0.05);
    shots.push({
      shape: pick(BOUQUET_SHAPES),
      size: size * rand(0.75, 1.05),
      colors: nextColors(),
      time: bouquetStart + bouquet * progress + rand(0, 0.25),
      startX: x + rand(-0.05, 0.05),
      endX: x,
      endY: rand(0.14, 0.42),
    });
  }
  shots.push(
    ...volley(end - RIPPLE * 2, 1 + 2 * Math.round(2 * share), [
      { shape: "willow", size: size * rand(1.25, 1.4), colors: fireworkColors.gold },
    ]),
  );
  return shots;
}

/** Called on each step of the results. */
export function updateShow(dt: number): void {
  // Everything is planned on the first one.
  if (game.phaseTime !== dt) return;
  const { W, H } = view;
  game.rockets = planShow(cutShare()).map(({ time, startX, endX, endY, ...look }) => ({
    ...look,
    time: -DUSK - time,
    startX: startX * W,
    endX: endX * W,
    endY: endY * H,
  }));
  placeHearts();
  // The sun, then the moon, enjoy it too.
  game.sunJoy = nightLength();
}

/**
 * Puts the hearts on each side of the last flower, a little lower than its middle. On a narrow screen, they go down
 * beside its stem. Also after a resize: the flower and the screen do not change in the same way.
 */
export function placeHearts(): void {
  const { S, W } = view;
  const flower = game.rockets.find(({ shape }) => shape === "dahlia");
  if (!flower) return;
  const hearts = game.rockets.filter(({ shape }) => shape === "heart");
  hearts.forEach((heart, i) => {
    const radius = heart.size * S;
    // They touch neither the flower nor the sides of the screen.
    const distance = (flower.size * FLOWER_RADIUS + 0.025) * S + radius;
    const dx = Math.min(distance * Math.cos(0.4), W / 2 - radius - 0.01 * S);
    const dy = Math.sqrt(distance ** 2 - dx ** 2);
    heart.startX = heart.endX = flower.endX + (i ? dx : -dx);
    heart.endY = flower.endY + FLOWER_Y * (flower.size - heart.size) * S + dy;
  });
}
