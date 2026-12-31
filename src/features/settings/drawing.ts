import { easeOutBack } from "../../design/motion.ts";
import { INK } from "../../design/tokens.ts";
import { isSoundOn } from "../../engine/audio.ts";
import { drawStill } from "../../engine/sprites.ts";
import { g, view } from "../../engine/view.ts";
import { panelLayout, settingsIcon } from "./layout.ts";
import { checkBumps, levelBump, open, openTime } from "./panel.ts";
import { drawGithubLink, drawRabbit, drawTurtle, paintWrench } from "./pictures.ts";
import { fillEllipse } from "../../lib/canvas.ts";
import { clamp } from "../../lib/math.ts";
import { EASY_LEVELS, MAX_LEVEL, difficulty } from "../../world/difficulty.ts";
import { game } from "../../world/state.ts";

/* The settings panel is for grown-ups: the only place in the game with words. */

const AUTO_LABEL = "Adjust automatically";
const SOUND_LABEL = "Sound";

function levelColor(level: number): string {
  return level < EASY_LEVELS
    ? "#8fd3a0"
    : level < 6
      ? "#f9d36b"
      : level < 8
        ? "#f7b27a"
        : "#f28b8b";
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
    g.fillStyle = lit ? levelColor(i) : "#e4dccd";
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

function roundedBox(
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, radius);
  g.fill();
}

function drawIcon(): void {
  const { x, y, r } = settingsIcon();
  const shown = game.phase === "home" ? 1 : clamp(game.phaseTime / 0.4, 0, 1);
  if (shown <= 0) return;
  g.save();
  g.translate(x, y);
  g.scale(shown, shown);
  drawStill("settings", 0, 0, r * 1.2, 1, (c) => {
    fillEllipse(c, "rgba(74,64,102,.3)", 0, r * 0.1, r * 1.05, r * 1.05);
    fillEllipse(c, "#fffaf0", 0, 0, r, r);
    paintWrench(c, r, "#fffaf0");
  });
  g.restore();
}

function drawCheckbox(
  p: ReturnType<typeof panelLayout>,
  label: string,
  y: number,
  checked: boolean,
  bump: number,
): void {
  const size = p.h * 0.105 * (1 + 0.2 * bump);
  g.font = `${p.h * 0.078}px Lilita, sans-serif`;
  g.textAlign = "left";
  // Both boxes are aligned on the longest label.
  const x = p.x - (g.measureText(AUTO_LABEL).width + p.h * 0.17) / 2 + p.h * 0.0575;
  roundedBox(checked ? "#8fd3a0" : "#fff", x - size / 2, y - size / 2, size, size, size * 0.26);
  g.lineWidth = p.h * 0.014;
  g.strokeStyle = INK;
  g.stroke();
  if (checked) {
    g.strokeStyle = "#fff";
    g.lineWidth = size * 0.17;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(x - size * 0.24, y + size * 0.02);
    g.lineTo(x - size * 0.05, y + size * 0.21);
    g.lineTo(x + size * 0.26, y - size * 0.19);
    g.stroke();
  }
  g.fillStyle = checked ? INK : "#948da6";
  g.fillText(label, x + p.h * 0.1125, y);
}

export function drawSettings(): void {
  if (game.phase === "playing") return;
  if (!open) {
    drawIcon();
    return;
  }
  const { level } = difficulty;
  const p = panelLayout();
  const shown = clamp(openTime / 0.25, 0, 1);
  const pop = easeOutBack(shown);
  g.fillStyle = `rgba(50,44,80,${0.42 * shown})`;
  g.fillRect(0, 0, view.W, view.H);
  g.save();
  g.translate(p.x, p.y);
  g.scale(pop, pop);
  g.translate(-p.x, -p.y);
  roundedBox("rgba(50,44,80,.3)", p.x - p.w / 2, p.top + p.h * 0.03, p.w, p.height, p.h * 0.13);
  roundedBox("#fffaf0", p.x - p.w / 2, p.top, p.w, p.height, p.h * 0.13);

  const headY = p.y - p.h * 0.335;
  const px = p.h * 0.27 * (1 + 0.25 * levelBump);
  g.font = `${px}px Lilita, sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = px * 0.16;
  g.strokeStyle = INK;
  g.strokeText(String(level + 1), p.x, headY);
  g.fillStyle = levelColor(level);
  g.fillText(String(level + 1), p.x, headY);
  drawTurtle(p.sliderLeft + p.w * 0.05, headY, p.h * 0.115);
  drawRabbit(p.sliderRight - p.w * 0.04, p.y - p.h * 0.32, p.h * 0.115);
  drawBars(p.x, p.y + p.h * 0.055, ((p.sliderRight - p.sliderLeft) * 10) / 9, p.h * 0.23);

  const knobX = p.sliderLeft + ((p.sliderRight - p.sliderLeft) * level) / MAX_LEVEL;
  const knobR = p.h * 0.07;
  g.lineCap = "round";
  g.lineWidth = p.h * 0.045;
  for (const [color, end] of [
    ["#e4dccd", p.sliderRight],
    [levelColor(level), knobX],
  ] as const) {
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(p.sliderLeft, p.sliderY);
    g.lineTo(end, p.sliderY);
    g.stroke();
  }
  fillEllipse(g, INK, knobX, p.sliderY, knobR * 1.12, knobR * 1.12);
  fillEllipse(g, "#fff", knobX, p.sliderY, knobR * 0.92, knobR * 0.92);
  fillEllipse(g, levelColor(level), knobX, p.sliderY, knobR * 0.6, knobR * 0.6);

  drawCheckbox(p, AUTO_LABEL, p.autoY, difficulty.auto, checkBumps.auto);
  drawCheckbox(p, SOUND_LABEL, p.soundY, isSoundOn(), checkBumps.sound);
  drawGithubLink(p.github);

  const { x, y, r } = p.close;
  fillEllipse(g, "#fffaf0", x, y, r * 1.12, r * 1.12);
  fillEllipse(g, "#8fd3a0", x, y, r * 0.94, r * 0.94);
  g.strokeStyle = "#fff";
  g.lineWidth = r * 0.22;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - r * 0.38, y + r * 0.03);
  g.lineTo(x - r * 0.08, y + r * 0.32);
  g.lineTo(x + r * 0.42, y - r * 0.28);
  g.stroke();
  g.restore();
}
