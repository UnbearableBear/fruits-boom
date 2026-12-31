import type { FaceOwner } from "./faces.ts";
import type { AnyFruit, Fruit } from "./fruits.ts";
import type { Point } from "./util.ts";

export type Phase = "home" | "playing" | "results";

export interface FlyingFruit {
  kind: AnyFruit;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  angle: number;
  wobble: number;
  phase: number;
  blinkOffset: number;
  blinkEvery: number;
  dead: boolean;
}

export interface FruitHalf {
  kind: Pick<Breakable, "inside" | "radius">;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  /** Center of this piece within the fruit, in fruit radii: it turns around it. */
  cx: number;
  cy: number;
  /** The cut, within the fruit. Its distance from the center is in fruit radii. */
  cutAngle: number;
  cutOffset: number;
  side: number;
  spin: number;
  /** Painted when first drawn. */
  image?: HTMLCanvasElement;
}

/** A finger stroke on the giant fruit, in fruit units. `inside` is its length within the fruit. */
export interface Stroke {
  points: Point[];
  inside: number;
}

export interface Pointer {
  x: number;
  y: number;
  trail: { x: number; y: number; time: number }[];
  /** How long the trail stays, in seconds, when it is not the usual time. */
  trailTime?: number;
  color: number;
  /** What the stroke is going through: a flying fruit, or a letter of the title. */
  crossings: { target: object | null; x: number; y: number; length: number }[];
  cuts: number;
  /** Until the finger moves. `explode` is for the fruit, or the word of the title, that was touched. */
  tap: { x: number; y: number; time: number; explode: (() => void) | null } | null;
  stroke: Stroke | null;
}

export interface GiantFruit {
  /** The source fruit, re-rendered at giant size. */
  kind: Fruit;
  source: Fruit;
  x: number;
  y: number;
  angle: number;
  blinkOffset: number;
  blinkEvery: number;
  time: number;
  lastTouched: number;
  lastSound: number;
  strokes: Stroke[];
  /** Time since it arrived: drives the explosion button. */
  buttonTime: number;
  leaving: boolean;
  vy: number;
}

export interface Piece {
  image: HTMLCanvasElement;
  /** Offset from the fruit center. */
  dx: number;
  dy: number;
  /** Center of mass within the image. */
  cx: number;
  cy: number;
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: number;
  /** Its image is used by other explosions. */
  shared?: boolean;
}

/** What can explode: a giant fruit, a flying fruit, or a word of the title. Its pictures are three radii wide. */
export type Breakable = Pick<Fruit, "whole" | "inside" | "outline" | "juice" | "radius">;

export interface Swelling {
  kind: Breakable;
  giant: GiantFruit | null;
  /** Only fruits have a face. */
  face: FaceOwner | null;
  /** From the first crack to the explosion, in seconds. */
  duration: number;
  /** Its images are used by other explosions. */
  shared: boolean;
  time: number;
  progress: number;
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  shakeX: number;
  shakeY: number;
  radius: number;
  lines: Point[][];
  pieces: Piece[];
  /** The cuts and their light. With several stages, they spread from the start of each line. */
  stages: Record<"slit" | "halo" | "core", HTMLCanvasElement>[];
  onBurst: (swelling: Swelling) => void;
}

export interface Mud {
  sprite: number;
  x: number;
  y: number;
  size: number;
  life: number;
  time: number;
}

export interface Particle {
  image?: HTMLCanvasElement;
  color?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  angle: number;
  spin: number;
}

export interface Rocket {
  time: number;
  startX: number;
  endX: number;
  endY: number;
  started: boolean;
  dead: boolean;
}

export interface Firework {
  x: number;
  y: number;
  time: number;
  duration: number;
  colors: string[];
  nightColors: string[];
  sparks: { vx: number; vy: number; color: number; phase: number }[];
  drag: number;
  gravity: number;
  trail: number;
}

export interface Wave {
  count: number;
  rotten: number;
  type: "group" | "burst" | "giant";
}

export interface QueuedFruit {
  delay: number;
  kind: AnyFruit;
  x: number;
  height: number;
  vx: number;
}

/** Everything that changes while playing, shared by all modules. */
export const game = {
  time: 0,
  phase: "home" as Phase,
  phaseTime: 0,

  // Round
  score: 0,
  /** Good fruits in this round. */
  total: 0,
  streak: 0,
  launched: 0,
  plan: [] as Wave[],
  queue: [] as QueuedFruit[],
  waitTime: 0,
  countdown: 0,
  countdownDigit: 0,
  goFlash: 0,

  // Things on screen
  fruits: [] as FlyingFruit[],
  halves: [] as FruitHalf[],
  giant: null as GiantFruit | null,
  swellings: [] as Swelling[],
  pieces: [] as Piece[],
  mud: [] as Mud[],
  particles: [] as Particle[],
  rockets: [] as Rocket[],
  fireworks: [] as Firework[],
  pointers: new Map<number, Pointer>(),
  fadingTrails: [] as Pointer[],

  // Moods
  night: 0,
  /** From 0 (the sun is up) to 1 (the moon is up): one sets, then the other rises. */
  moon: 0,
  rainbow: 0,
  sunJoy: 0,
  disgust: 0,
  shake: 0,
};

/** The share of the good fruits of the round that were cut. */
export function cutShare(): number {
  return game.total ? game.score / game.total : 0;
}
