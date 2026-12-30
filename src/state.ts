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
  /** Time left giggling after a tap. */
  tickle: number;
  dead: boolean;
}

export interface FruitHalf {
  kind: AnyFruit;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  cutAngle: number;
  side: number;
  spin: number;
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
  color: number;
  crossings: { fruit: FlyingFruit | null; x: number; y: number; length: number }[];
  cuts: number;
  tap: { x: number; y: number; time: number; onFruit: boolean } | null;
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
  /** Time since the first cut: drives the explosion button. */
  buttonTime: number;
  leaving: boolean;
  vy: number;
  cutLayer: HTMLCanvasElement | null;
  cutLayerFresh: boolean;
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
}

export interface Swelling {
  giant: GiantFruit;
  time: number;
  progress: number;
  scale: number;
  x: number;
  y: number;
  shakeX: number;
  shakeY: number;
  radius: number;
  lines: Point[][];
  pieces: Piece[];
  glow: Record<"slit" | "halo" | "core", HTMLCanvasElement>;
  onBurst: () => void;
}

export interface Splat {
  image: HTMLCanvasElement;
  x: number;
  y: number;
  angle: number;
  size: number;
  life: number;
  time: number;
}

export interface Mud {
  sprite: number;
  x: number;
  y: number;
  size: number;
  life: number;
  angle: number;
  time: number;
}

export interface Particle {
  image?: HTMLCanvasElement;
  color?: string;
  leaf?: string;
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
  /** Drawn behind the fruits. */
  behind: boolean;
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
  cuts: [] as Fruit[],
  streak: 0,
  launched: 0,
  plan: [] as Wave[],
  queue: [] as QueuedFruit[],
  waitTime: 0,
  countdown: 0,
  countdownDigit: 0,
  goFlash: 0,
  counted: 0,
  buttonTime: 0,
  partyTime: -99,

  // Things on screen
  fruits: [] as FlyingFruit[],
  halves: [] as FruitHalf[],
  giant: null as GiantFruit | null,
  swelling: null as Swelling | null,
  pieces: [] as Piece[],
  splats: [] as Splat[],
  mud: [] as Mud[],
  particles: [] as Particle[],
  rockets: [] as Rocket[],
  fireworks: [] as Firework[],
  pointers: new Map<number, Pointer>(),
  fadingTrails: [] as Pointer[],

  // Moods
  night: 0,
  rainbow: 0,
  sunJoy: 0,
  disgust: 0,
  joy: 0,
  shake: 0,
};
