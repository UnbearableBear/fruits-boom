import { clamp } from "./util.ts";

/** Levels go from 0 to 9 in the code, and from 1 to 10 on screen. */
export const MAX_LEVEL = 9;
const DEFAULT_LEVEL = 2;

function read(key: string): number {
  try {
    return parseInt(localStorage.getItem(key) ?? "", 10);
  } catch {
    return NaN;
  }
}

const savedLevel = read("level");

export const difficulty = {
  level: savedLevel >= 0 && savedLevel <= MAX_LEVEL ? savedLevel : DEFAULT_LEVEL,
  /** Adjust the level after each round. */
  auto: read("auto") !== 0,
};

export function saveDifficulty(): void {
  try {
    localStorage.setItem("level", String(difficulty.level));
    localStorage.setItem("auto", difficulty.auto ? "1" : "0");
  } catch {
    // Private browsing: the setting lasts until the page is closed.
  }
}

/** The level on a 0-10 scale, as used by the speed and grouping formulas. */
export function hardness(): number {
  return (difficulty.level * 10) / MAX_LEVEL;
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
