import { duration, easeOutBack, progress } from "../../design/motion.ts";
import { corner, textOutline, textSize } from "../../design/sizes.ts";
import { color, levelColors } from "../../design/tokens.ts";
import { setFont } from "../../design/type.ts";
import { isSoundOn } from "../../engine/audio.ts";
import { drawStill } from "../../engine/sprites.ts";
import { g, view } from "../../engine/view.ts";
import { alpha } from "../../lib/color.ts";
import { roundedBox } from "../../ui/box.ts";
import { checkMark, drawCheckbox } from "../../ui/checkbox.ts";
import { paintFlatButton } from "../../ui/flat-button.ts";
import { drawSlider } from "../../ui/slider.ts";
import { outlinedText } from "../../ui/text.ts";
import { EASY_LEVELS, MAX_LEVEL, difficulty } from "../../world/difficulty.ts";
import { game } from "../../world/state.ts";
import { panelLayout, settingsIcon } from "./layout.ts";
import { checkBumps, levelBump, open, openTime } from "./panel.ts";
import { drawGithubLink, drawRabbit, drawTurtle, paintWrench } from "./pictures.ts";

/* The settings panel is for grown-ups: the only place in the game with words. */

const AUTO_LABEL = "Adjust automatically";
const SOUND_LABEL = "Sound";

function levelColor(level: number): string {
  if (level < EASY_LEVELS) return levelColors.easy;
  return level < 6 ? levelColors.medium : level < 8 ? levelColors.hard : levelColors.hardest;
}

/** The levels, as bars that get taller. */
function drawBars(x: number, y: number, width: number, height: number): void {
  const count = MAX_LEVEL + 1;
  for (let i = 0; i < count; i++) {
    const half = ((width / count) * 0.72) / 2;
    const h = height * (0.28 + (0.72 * (i + 1)) / count);
    const bx = x + ((i - (count - 1) / 2) * width) / count;
    const lit = i <= difficulty.level;
    const corner = half * 0.84;
    g.fillStyle = lit ? levelColor(i) : color.surfaceSunken;
    g.beginPath();
    g.moveTo(bx - half, y);
    g.lineTo(bx - half, y - h + corner);
    g.quadraticCurveTo(bx - half, y - h, bx, y - h);
    g.quadraticCurveTo(bx + half, y - h, bx + half, y - h + corner);
    g.lineTo(bx + half, y);
    g.closePath();
    g.fill();
  }
}

function drawIcon(): void {
  const { x, y, r } = settingsIcon();
  const shown = game.phase === "home" ? 1 : progress(game.phaseTime, duration.slow);
  if (shown <= 0) return;
  g.save();
  g.translate(x, y);
  g.scale(shown, shown);
  drawStill("settings", 0, 0, r * 1.2, 1, (c) => {
    paintFlatButton(c, r);
    paintWrench(c, r, color.surface);
  });
  g.restore();
}

export function drawSettings(): void {
  if (game.phase === "playing") return;
  if (!open) {
    drawIcon();
    return;
  }
  const { level } = difficulty;
  const accent = levelColor(level);
  const p = panelLayout();
  const shown = progress(openTime, duration.normal);
  const pop = easeOutBack(shown);
  g.fillStyle = alpha(color.overlay, 0.42 * shown);
  g.fillRect(0, 0, view.W, view.H);
  g.save();
  g.translate(p.x, p.y);
  g.scale(pop, pop);
  g.translate(-p.x, -p.y);
  const rounded = p.h * corner.panel;
  roundedBox(g, color.shadow, p.x - p.w / 2, p.top + p.h * 0.03, p.w, p.height, rounded);
  roundedBox(g, color.surface, p.x - p.w / 2, p.top, p.w, p.height, rounded);

  const headY = p.y - p.h * 0.335;
  const size = p.h * textSize.number * (1 + 0.25 * levelBump);
  outlinedText(g, String(level + 1), p.x, headY, size, accent, [[color.ink, textOutline.inner]]);
  drawTurtle(p.sliderLeft + p.w * 0.05, headY, p.h * 0.115);
  drawRabbit(p.sliderRight - p.w * 0.04, p.y - p.h * 0.32, p.h * 0.115);
  drawBars(p.x, p.y + p.h * 0.055, ((p.sliderRight - p.sliderLeft) * 10) / 9, p.h * 0.23);
  const { sliderLeft: left, sliderRight: right, sliderY } = p;
  drawSlider(g, { left, right, y: sliderY, share: level / MAX_LEVEL, r: p.h * 0.07, accent });

  // Both boxes are aligned on the longest label.
  const text = p.h * textSize.label;
  setFont(g, text, "left");
  const x = p.x - (g.measureText(AUTO_LABEL).width + p.h * 0.17) / 2 + p.h * 0.0575;
  const { auto, sound } = checkBumps;
  const box = { x, size: text };
  drawCheckbox(g, { ...box, label: AUTO_LABEL, y: p.autoY, checked: difficulty.auto, bump: auto });
  drawCheckbox(g, { ...box, label: SOUND_LABEL, y: p.soundY, checked: isSoundOn(), bump: sound });
  drawGithubLink(p.github);

  const { close } = p;
  g.translate(close.x, close.y);
  paintFlatButton(g, close.r * 1.12, color.positive);
  checkMark(g, 0, 0, close.r * 1.6);
  g.restore();
}
