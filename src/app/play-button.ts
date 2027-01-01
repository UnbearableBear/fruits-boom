import { duration, easeInOut, progress } from "../design/motion.ts";
import { controlSize, stroke } from "../design/sizes.ts";
import { color, playColors } from "../design/tokens.ts";
import { goFullscreen } from "../engine/platform.ts";
import { fit, isWide, view } from "../engine/view.ts";
import { HOME_PAUSE } from "../features/results/timeline.ts";
import { startRound } from "../features/round/round.ts";
import { forgetTitle, restartTitle } from "../features/title/title.ts";
import { type Circle } from "../lib/geometry.ts";
import { Button } from "../ui/button.ts";
import { game } from "../world/state.ts";

export function playButtonPlace(): Circle {
  const { W, H } = view;
  // In proportion with the title, whatever the shape of the screen.
  const { narrow, wide } = controlSize.hero;
  return isWide()
    ? { x: W / 2, y: H * 0.6, r: fit(wide) }
    : { x: W / 2, y: H * 0.7, r: fit(narrow) };
}

/** Back to the first screen, at the end of the fireworks. The day comes back behind it. */
export function goHome(): void {
  game.phase = "home";
  // The time of the first screen starts once the play button comes.
  game.phaseTime = -HOME_PAUSE;
  restartTitle();
}

export function startGame(): void {
  startRound();
  forgetTitle();
}

export const playButton = new Button({
  place: () => (game.phase === "home" && game.phaseTime >= 0 ? playButtonPlace() : null),
  presence: () => easeInOut(progress(game.phaseTime, duration.slow)),
  colors: playColors,
  symbol: (c, r, shadow = color.onAccent) => {
    c.lineWidth = r * stroke.bold;
    c.beginPath();
    c.moveTo(-r * 0.21, -r * 0.35);
    c.lineTo(r * 0.38, 0);
    c.lineTo(-r * 0.21, r * 0.35);
    c.closePath();
    c.strokeStyle = c.fillStyle = shadow;
    c.stroke();
    c.fill();
  },
  onRelease: () => void goFullscreen(),
  onPress: startGame,
});
