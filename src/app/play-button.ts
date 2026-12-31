import { color, playColors } from "../design/tokens.ts";
import { goFullscreen } from "../engine/platform.ts";
import { isPortrait, isWide, view } from "../engine/view.ts";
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
    if (isWide()) return { x: W / 2, y: H * 0.6, r: Math.min(H * 0.19, W * 0.095) };
    return { x: W / 2, y: H * 0.7, r: Math.min(W * 0.2, H * 0.105) };
  }
  if (isPortrait()) return { x: W / 2, y: H * 0.66, r: Math.min(W * 0.15, H * 0.085) };
  return { x: W / 2, y: H * 0.75, r: Math.min(H * 0.16, W * 0.1) };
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
    c.lineWidth = r * 0.18;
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
