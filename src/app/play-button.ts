import { controlSize, stroke } from "../design/sizes.ts";
import { color, playColors } from "../design/tokens.ts";
import { goFullscreen } from "../engine/platform.ts";
import { fit, fitScreen, isPortrait, isWide, view } from "../engine/view.ts";
import { startRound } from "../features/round/round.ts";
import { closePanel } from "../features/settings/panel.ts";
import { forgetTitle } from "../features/title/title.ts";
import { type Circle } from "../lib/geometry.ts";
import { Button } from "../ui/button.ts";
import { game } from "../world/state.ts";

export function playButtonPlace(): Circle {
  const { W, H } = view;
  if (game.phase === "home") {
    // In proportion with the title, whatever the shape of the screen.
    const { narrow, wide } = controlSize.hero;
    return isWide()
      ? { x: W / 2, y: H * 0.6, r: fit(wide) }
      : { x: W / 2, y: H * 0.7, r: fit(narrow) };
  }
  return { x: W / 2, y: H * (isPortrait() ? 0.66 : 0.75), r: fitScreen(controlSize.large) };
}

/** Leaves the first screen, or the results. */
export function startGame(): void {
  closePanel();
  startRound();
  forgetTitle();
}

export const playButton = new Button({
  place: () => (game.phase === "playing" ? null : playButtonPlace()),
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
