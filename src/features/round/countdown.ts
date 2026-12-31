import { duration, easeOutBack, jelly, progress } from "../../design/motion.ts";
import { countdownSize, stroke, textOutline } from "../../design/sizes.ts";
import { color, levelColors } from "../../design/tokens.ts";
import { drawStill } from "../../engine/sprites.ts";
import { g, view } from "../../engine/view.ts";
import { ellipse, fillEllipse } from "../../lib/canvas.ts";
import { TAU, clamp, rand } from "../../lib/math.ts";
import { outlinedText } from "../../ui/text.ts";
import { addConfetti } from "../../world/particles.ts";
import { sfx } from "../../world/sounds.ts";
import { game } from "../../world/state.ts";
import { heart, star } from "../../world/stickers.ts";

/* Three, two, one, before each round. */

export const COUNTDOWN_BEAT = 0.95;

const currentDigit = () => Math.ceil(game.countdown / COUNTDOWN_BEAT);

export function updateCountdown(dt: number): void {
  const { W, H, S } = view;
  const before = currentDigit();
  game.countdown -= dt;
  const digit = currentDigit();
  if (digit < before && digit > 0) {
    sfx.countdown(digit);
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14;
      addConfetti(
        i % 2 ? star() : heart(),
        W / 2 + Math.cos(a) * S * 0.2,
        H * 0.5 + Math.sin(a) * S * 0.2,
        {
          vx: Math.cos(a) * rand(0.4, 0.75),
          vy: Math.sin(a) * rand(0.4, 0.75),
          life: "short",
          size: "medium",
          gravity: 0.2,
          drag: 1.6,
          spin: 5,
        },
      );
    }
  }
  if (game.countdown <= 0) {
    game.countdown = 0;
    game.goFlash = duration.slow;
    game.waitTime = 0.3;
    game.sunJoy = 1.5;
    sfx.go();
  }
}

/**
 * Draws a digit centered on 0,0, from an image painted once. Large text that changes size on every frame is slow,
 * and flashes as a dark square on some phones.
 */
function drawDigit(digit: string, size: number, shade: string): void {
  drawStill(`digit ${digit}`, 0, 0, size * 0.65, 1, (c) => {
    outlinedText(c, digit, 0, 0, size, shade, [
      [color.surface, textOutline.outer],
      [color.ink, textOutline.inner],
    ]);
  });
}

export function drawCountdown(): void {
  if (game.phase !== "playing") return;
  const { W, H, S } = view;
  if (game.goFlash > 0) {
    const u = 1 - game.goFlash / duration.slow;
    g.globalAlpha = 1 - u;
    g.strokeStyle = color.surface;
    g.lineWidth = S * stroke.thin * (1 - u);
    ellipse(g, W / 2, H * 0.5, S * (0.25 + u * 0.8), S * (0.25 + u * 0.8));
    g.stroke();
    g.globalAlpha = 1;
  }
  const digit = currentDigit();
  if (!game.countdown || digit > 3) return;
  const age = clamp(COUNTDOWN_BEAT * digit - game.countdown, 0, COUNTDOWN_BEAT);
  const entrance = progress(age, duration.normal);
  const exit = progress(age - (COUNTDOWN_BEAT - duration.fast), duration.fast);
  const wobble = jelly(age);
  const scale = (easeOutBack(entrance) + exit * 0.7) * (1 + 0.03 * Math.sin(age * 9));
  const size = S * countdownSize;
  const shade = [levelColors.easy, levelColors.medium, levelColors.hardest][digit - 1];
  const halo = S * (0.3 + age * 0.55);
  g.save();
  g.translate(W / 2, H * 0.52);
  g.globalAlpha = 0.32 * (1 - age / COUNTDOWN_BEAT);
  fillEllipse(g, shade, 0, 0, halo, halo);
  g.globalAlpha = 1 - exit;
  g.rotate((1 - entrance) * -0.5 + wobble * 0.16);
  g.scale(scale * (1 + wobble * 0.14), scale * (1 - wobble * 0.14));
  drawDigit(String(digit), size, shade);
  g.restore();
}
