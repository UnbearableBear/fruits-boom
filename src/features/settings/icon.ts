import { duration, progress } from "../../design/motion.ts";
import { controlSize } from "../../design/sizes.ts";
import { color } from "../../design/tokens.ts";
import { drawStill } from "../../engine/sprites.ts";
import { fitScreen, g, view } from "../../engine/view.ts";
import { type Circle, inCircle } from "../../lib/geometry.ts";
import { paintFlatButton } from "../../ui/flat-button.ts";
import { game } from "../../world/state.ts";
import { openPanel } from "./panel.ts";
import { paintWrench } from "./pictures.ts";

/** They come a little late: the arrow that skips the fireworks was there, and children tap several times. */
const DELAY = 1.5;

const isThere = () => game.phase === "home" && game.phaseTime >= DELAY;

export function settingsIcon(): Circle {
  const { W, H } = view;
  const r = fitScreen(controlSize.small);
  return { x: W - r * 1.45, y: H - r * 1.4, r };
}

/** What a tap here does. Moving away from the icon is a slash, maybe on the fruit behind. */
export function settingsAt(x: number, y: number): (() => void) | null {
  return isThere() && inCircle(settingsIcon(), x, y, 1.4) ? openPanel : null;
}

export function drawSettingsIcon(): void {
  if (!isThere()) return;
  const { x, y, r } = settingsIcon();
  const shown = progress(game.phaseTime - DELAY, duration.normal);
  g.save();
  g.translate(x, y);
  g.scale(shown, shown);
  drawStill("settings", 0, 0, r * 1.2, 1, (c) => {
    paintFlatButton(c, r);
    paintWrench(c, r, color.surface);
  });
  g.restore();
}
