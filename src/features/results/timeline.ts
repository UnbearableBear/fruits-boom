import { cutShare, game } from "../../world/state.ts";

/* After a round: the night falls, the fireworks reward the player, then the day comes back on the first screen. */

/** The sun sets and the moon rises while it gets dark, then the other way around. In seconds. */
export const DUSK = 4;
export const DAWN = 4;

/** Then the first screen waits for a moment, while the arrow leaves and the day starts to come back. */
export const HOME_PAUSE = 1.2;

/** One little rocket, when no fruit was cut. In seconds, like the others. */
const SINGLE_ROCKET = 5;
/** The more fruits, the longer the fireworks. Without the time of the second and third flowers. */
const SHORTEST_SHOW = 10;
const LONGEST_SHOW = 33;

/** Flowers in the sky, one after the other: all those that were reached. They are nowhere else in the show. */
const PRIZES = [
  { share: 0.7, shape: "daisy", size: 0.34 },
  { share: 0.9, shape: "cosmos", size: 0.37 },
  { share: 1, shape: "dahlia", size: 0.39 },
] as const;
export const prizesFor = (share: number) => PRIZES.filter((prize) => share >= prize.share);

/** From one flower to the next, which opens while the first one fades. In seconds, added to the show. */
export const PRIZE_GAP = 3.6;

export function showLength(share = cutShare()): number {
  if (!share) return SINGLE_ROCKET;
  const more = Math.max(0, prizesFor(share).length - 1) * PRIZE_GAP;
  return SHORTEST_SHOW + (LONGEST_SHOW - SHORTEST_SHOW) * share + more;
}

/** From the end of the round to the first light of the day. */
export const nightLength = (): number => DUSK + showLength();

export const isNightOver = (): boolean => game.phaseTime >= nightLength();

export function endNight(): void {
  game.phaseTime = nightLength();
}
