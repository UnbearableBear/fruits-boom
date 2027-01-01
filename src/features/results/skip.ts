import { duration, easeInOut, progress } from "../../design/motion.ts";
import { controlSize, stroke } from "../../design/sizes.ts";
import { color, skipColors } from "../../design/tokens.ts";
import { fitScreen, view } from "../../engine/view.ts";
import { type Circle } from "../../lib/geometry.ts";
import { Button } from "../../ui/button.ts";
import { game } from "../../world/state.ts";
import { HOME_PAUSE, endNight } from "./timeline.ts";

/* An arrow to go back to the first screen without waiting for the end of the fireworks. */

/** In the corner of the settings, which are not there during the fireworks. */
export function skipPlace(): Circle {
  const r = fitScreen(controlSize.medium);
  return { x: view.W - r * 1.35, y: view.H - r * 1.35, r };
}

/** At the start of the first screen, before the play button comes. */
const isLeaving = () => game.phase === "home" && game.phaseTime < 0;

function skip(): void {
  if (game.phase !== "results") return;
  // Those that are already open fade by themselves.
  game.rockets = [];
  game.sunJoy = Math.min(game.sunJoy, 1);
  endNight();
}

export const skipButton = new Button({
  place: () => (game.phase === "results" || isLeaving() ? skipPlace() : null),
  presence: () =>
    easeInOut(
      isLeaving()
        ? 1 - progress(game.phaseTime + HOME_PAUSE, duration.slow)
        : progress(game.phaseTime, duration.slow),
    ),
  colors: skipColors,
  symbol: (c, r, shadow = color.onAccent) => {
    c.strokeStyle = shadow;
    c.lineWidth = r * stroke.bold;
    c.beginPath();
    c.moveTo(-r * 0.38, 0);
    c.lineTo(r * 0.38, 0);
    c.moveTo(r * 0.06, -r * 0.32);
    c.lineTo(r * 0.38, 0);
    c.lineTo(r * 0.06, r * 0.32);
    c.stroke();
  },
  onPress: skip,
});
