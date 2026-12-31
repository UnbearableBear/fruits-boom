import { rainbowSize } from "../../design/sizes.ts";
import { RAINBOW } from "../../design/tokens.ts";
import { sizedSprite } from "../../engine/sprites.ts";
import { fitScreen, g, isPortrait, view } from "../../engine/view.ts";
import { type Context, context2d, makeCanvas } from "../../lib/canvas.ts";
import { game } from "../../world/state.ts";

/** Paints the rainbow, grown from 0 to 1, for a context in screen units. */
function paintRainbow(c: Context, grown: number): void {
  const { W, H } = view;
  const portrait = isPortrait();
  const radius = fitScreen(rainbowSize);
  const band = radius * 0.045;
  c.save();
  c.translate(W / 2, portrait ? H * 0.88 : H * 1.02);
  c.scale(1, portrait ? 1 : Math.min(1, (H * 0.84) / radius));
  c.lineWidth = band + 0.8;
  c.globalAlpha = 0.8;
  RAINBOW.forEach((color, i) => {
    c.strokeStyle = color;
    c.beginPath();
    c.arc(0, 0, radius - (i + 0.5) * band, Math.PI, Math.PI + Math.PI * grown);
    c.stroke();
  });
  c.restore();
}

export function drawRainbow(): void {
  const { W, H, D } = view;
  if (game.rainbow <= 0.01) return;
  if (game.rainbow < 0.99) {
    paintRainbow(g, game.rainbow);
    return;
  }
  // Fully grown, it no longer moves. Its feet are behind the hills.
  const top = Math.floor(isPortrait() ? H * 0.88 - W * 0.75 : H * 0.17);
  const height = Math.ceil(H * 0.88) - top;
  const image = sizedSprite("rainbow", () => {
    const canvas = makeCanvas(W * D, height * D);
    const c = context2d(canvas);
    c.scale(D, D);
    c.translate(0, -top);
    paintRainbow(c, 1);
    return canvas;
  });
  g.drawImage(image, 0, top, image.width / D, image.height / D);
}
