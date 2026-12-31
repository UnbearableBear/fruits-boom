import { readNumber, saveNumber } from "../engine/storage.ts";
import { view } from "../engine/view.ts";
import { clamp } from "../lib/math.ts";
import { game } from "./state.ts";

/** Levels go from 0 to 9 in the code, and from 1 to 10 on screen. */
export const MAX_LEVEL = 9;
const DEFAULT_LEVEL = 2;

const savedLevel = readNumber("level");

export const difficulty = {
  level: savedLevel >= 0 && savedLevel <= MAX_LEVEL ? savedLevel : DEFAULT_LEVEL,
  /** Adjust the level after each round. */
  auto: readNumber("auto") !== 0,
};

export function saveDifficulty(): void {
  saveNumber("level", difficulty.level);
  saveNumber("auto", Number(difficulty.auto));
}

/** The first levels, shown in green. */
export const EASY_LEVELS = 3;

const levelsAboveEasy = (level: number) => Math.max(0, level + 1 - EASY_LEVELS);

/** Faster rounds have more fruits, so that they all last about as long. */
export function fruitsPerRound(level = difficulty.level): number {
  return 40 + 4 * level;
}

/** None on the easy levels, then one more on each level. */
export function rottenPerRound(level = difficulty.level): number {
  return levelsAboveEasy(level);
}

/** How scattered the fruits of a wave are, from 0 on the easy levels to 1: a single stroke then misses many. */
export function scatter(level = difficulty.level): number {
  return levelsAboveEasy(level) / levelsAboveEasy(MAX_LEVEL);
}

/** The level on a 0-10 scale, as used by the speed and grouping formulas. */
export function hardness(level = difficulty.level): number {
  return (level * 10) / MAX_LEVEL;
}

/** Share of fruits cut: 95% or more: +2, 75% or more: +1, less than 75%: -1, less than 50%: -3. */
export function levelChange(share: number): number {
  return share >= 0.95 ? 2 : share >= 0.75 ? 1 : share >= 0.5 ? -1 : -3;
}

export function adjustDifficulty(share: number): void {
  if (!difficulty.auto) return;
  difficulty.level = clamp(difficulty.level + levelChange(share), 0, MAX_LEVEL);
  saveDifficulty();
}

/** Gravity: each round starts gently, then speeds up until two thirds of the fruits are out. */
export function fallSpeed(): number {
  const { H, S } = view;
  const u = clamp(game.launched / (game.total * 0.66), 0, 1);
  const slow = 0.33 + 0.014 * hardness();
  const fast = 0.46 + 0.055 * hardness();
  return (slow + (fast - slow) * u) * H * Math.pow(S / H, 0.25);
}
