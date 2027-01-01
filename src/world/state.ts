import { type Point } from "../lib/geometry.ts";
import { type AnyFruit, type Fruit } from "./fruits/fruits.ts";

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

/** A finger stroke on the giant fruit, in fruit units. `inside` is its length within the fruit. */
export interface Stroke {
  points: Point[];
  inside: number;
}

/** A finger that goes through something. */
export interface Crossing {
  target: object;
  /** The path of the finger, seen from the target: it moves too. In hundredths of its radius. */
  path: Point[];
  /** Inside the target, and seen from it, while the finger is active. In pixels, like `reach`. */
  length: number;
  /**
   * How far the finger itself has gone on the screen, if it was put down on the target: otherwise, this is a tap.
   * Infinite for a finger that came from outside.
   */
  reach: number;
  /** How far these must go for a cut. */
  minCut: number;
  /** The finger has moved since the last frame. */
  moved: boolean;
  /** Goes on to a point of the screen. Returns false once the finger is out of the target. */
  follow: (x: number, y: number) => boolean;
  /** Returns what cuts the target along this path, or null if the path only scratches it. */
  cut: (path: Point[]) => (() => void) | null;
  /** The cut that will be made once the finger lifts or leaves. It shows on the target. */
  plan: (() => void) | null;
  /** How many points the path had when it was last planned, and its length inside the target. */
  plannedPoints: number;
  plannedLength: number;
}

export interface Pointer {
  x: number;
  y: number;
  trail: { x: number; y: number; time: number }[];
  /** How long the trail stays, in seconds, when it is not the usual time. */
  trailTime?: number;
  /** It can cut until this time, and its trail shows it: see `keepActive()`. */
  activeUntil: number;
  color: number;
  /** What the finger is going through: flying fruits, or words of the title. */
  crossings: Crossing[];
  cuts: number;
  /** Until the finger moves. `act` is what the thing that was touched does: a fruit or a word of the title explodes. */
  tap: { x: number; y: number; time: number; phase: Phase; act: (() => void) | null } | null;
  stroke: Stroke | null;
}

/** A finger, or the slash that the title makes by itself. */
export function newPointer(x: number, y: number, color: number): Pointer {
  return {
    x,
    y,
    trail: [],
    activeUntil: -1,
    color,
    crossings: [],
    cuts: 0,
    tap: null,
    stroke: null,
  };
}

export interface GiantFruit {
  /** The source fruit, re-rendered at giant size. */
  kind: Fruit;
  x: number;
  y: number;
  angle: number;
  blinkOffset: number;
  blinkEvery: number;
  time: number;
  lastTouched: number;
  lastSound: number;
  strokes: Stroke[];
  /** Of its strokes, and of those being made. The explosion goes on with them. */
  cuts: CutPictures;
  /** Changes with the strokes: the pictures are only painted again when needed. */
  paintedCuts: string;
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
}

/** What can explode: a giant fruit, a flying fruit, or a word of the title. Its pictures are three radii wide. */
export type Breakable = Pick<Fruit, "whole" | "outline" | "juice" | "radius">;

/** Cuts, and the light that comes out of them. */
export type CutPictures = Partial<Record<"slit" | "halo" | "core", HTMLCanvasElement>>;

/** A connected part of a fruit once it is cut, on the grid of the split. */
export interface Region {
  id: number;
  count: number;
  sumX: number;
  sumY: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** How a fruit breaks. `extensions` are the short cuts added to reach its edge. */
export interface Split {
  labels: Int16Array;
  regions: Region[];
  extensions: Point[][];
}

export interface Swelling {
  kind: Breakable;
  /** The giant fruit: the round waits for its explosion. */
  giant: boolean;
  /** Cracks from the inside, or cuts made by a finger. */
  cause: "cracks" | "cut";
  /** Only fruits have a face. */
  drawFace: ((progress: number) => void) | null;
  /** Until the explosion, in seconds. */
  duration: number;
  /** A flying fruit makes less noise. */
  small: boolean;
  time: number;
  progress: number;
  scale: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  lines: Point[][];
  /** Along these lines, if it is already known: it is slow to compute. */
  split: Split | null;
  pieces: Piece[];
  /** The cuts and their light. With several stages, they spread from the start of each line. */
  stages: CutPictures[];
  stageCount: number;
  /** Makes the stages, then the pieces. Null once it is over. */
  work: Generator<void, void> | null;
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

/** Flowers, from the simplest to the most beautiful, and the hearts beside the last one. */
export type Prize = "daisy" | "cosmos" | "dahlia" | "heart";

export type FireworkShape =
  | "peony"
  | "double"
  | "saturn"
  | "palm"
  | "willow"
  | "chameleon"
  | "glitter"
  | "cluster"
  | Prize;

export interface Rocket {
  shape: FireworkShape;
  /** Radius once open, as a share of the scale of the drawing. */
  size: number;
  colors: string[];
  /** Negative until it leaves. */
  time: number;
  startX: number;
  endX: number;
  endY: number;
}

export interface Firework {
  /** Large dots of one color, that stay lit: a prize, or sparks by day. */
  isBold: boolean;
  /** Its sparks turn to the second color one after the other, or blink where they are. */
  effect?: "chameleon" | "glitter";
  isBehindSun: boolean;
  /** Size of the light when it opens: 1 for a whole firework. */
  flash: number;
  x: number;
  y: number;
  /** Negative until it opens. */
  time: number;
  duration: number;
  colors: string[];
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
  /** The fruits before the giant one were skipped: the level stays. */
  skipped: false,
  plan: [] as Wave[],
  queue: [] as QueuedFruit[],
  waitTime: 0,
  countdown: 0,
  goFlash: 0,

  // Things on screen
  fruits: [] as FlyingFruit[],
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
  /** From 0 (the sun is up) to 1 (the moon is up): one sets, then the other rises. */
  moon: 0,
  sunJoy: 0,
  disgust: 0,
  shake: 0,
};

/** The share of the good fruits of the round that were cut. */
export function cutShare(): number {
  return game.total ? game.score / game.total : 0;
}
