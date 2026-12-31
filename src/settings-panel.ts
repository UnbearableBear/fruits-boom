import { play } from "./audio.ts";
import { MAX_LEVEL, difficulty, saveDifficulty } from "./difficulty.ts";
import { drawStill } from "./sprites.ts";
import { game } from "./state.ts";
import {
  type Circle,
  type Context,
  INK,
  TAU,
  clamp,
  easeOutBack,
  fillEllipse,
  inCircle,
} from "./util.ts";
import { g, isPortrait, view } from "./view.ts";

/* The difficulty panel is for grown-ups: the only place in the game with words. */

const AUTO_LABEL = "Adjust automatically";

let open = false;
let openTime = 0;
let dragging: number | null = null;
/** A finger on the icon. It opens the panel once lifted: moving away is a slash, maybe on the fruit behind. */
let iconPress: { id: number; x: number; y: number } | null = null;
let levelBump = 0;
let checkBump = 0;

export function closePanel(): void {
  open = false;
  cancelPanelPress();
}

export function isPanelOpen(): boolean {
  return open;
}

/** Forgets this finger, or any finger. */
export function cancelPanelPress(id?: number): void {
  if (id === undefined || dragging === id) dragging = null;
  if (id === undefined || iconPress?.id === id) iconPress = null;
}

export function settingsIcon(): Circle {
  const { W, H } = view;
  const r = isPortrait() ? W * 0.075 : Math.min(H * 0.088, W * 0.042);
  return { x: W - r * 1.45, y: H - r * 1.4, r };
}

function panelLayout() {
  const { W, H } = view;
  const w = Math.min(W * (isPortrait() ? 0.92 : 0.74), H * 1.55);
  const h = Math.min(H * 0.8, w * 0.72);
  const y = H * 0.46;
  const top = y - h / 2;
  return {
    x: W / 2,
    y,
    w,
    h,
    top,
    sliderLeft: W / 2 - w * 0.39,
    sliderRight: W / 2 + w * 0.39,
    sliderY: top + h * 0.635,
    checkY: top + h * 0.8,
    closeX: W / 2,
    closeY: top + h,
    closeR: Math.min(H * 0.1, w * 0.09),
  };
}

function levelColor(level: number): string {
  return level < 3 ? "#8fd3a0" : level < 6 ? "#f9d36b" : level < 8 ? "#f7b27a" : "#f28b8b";
}

function chooseLevel(x: number): void {
  const p = panelLayout();
  const share = (x - p.sliderLeft) / (p.sliderRight - p.sliderLeft);
  const level = clamp(Math.round(share * MAX_LEVEL), 0, MAX_LEVEL);
  if (level === difficulty.level) return;
  difficulty.level = level;
  levelBump = 1;
  play("pop3", 0, 0.9, 0.5);
  saveDifficulty();
}

type PanelTarget = "icon" | "close" | "outside" | "checkbox" | "slider";

/** What is at this position: the icon when the panel is closed, else a part of the panel. */
function panelTarget(x: number, y: number): PanelTarget | null {
  if (game.phase === "playing") return null;
  if (!open) {
    return inCircle(settingsIcon(), x, y, 1.4) ? "icon" : null;
  }
  const p = panelLayout();
  if (inCircle({ x: p.closeX, y: p.closeY, r: p.closeR }, x, y, 1.25)) return "close";
  if (Math.abs(x - p.x) > p.w * 0.53 || y < p.top - p.h * 0.05 || y > p.top + p.h * 1.05)
    return "outside";
  if (y > p.y + p.h * 0.225) return Math.abs(x - p.x) < p.w * 0.42 ? "checkbox" : null;
  return y > p.y - p.h * 0.2 ? "slider" : null;
}

export function overPanelControl(x: number, y: number): boolean {
  const target = panelTarget(x, y);
  return target !== null && target !== "outside";
}

/** Returns true if the panel handled the press. */
export function pressPanel(id: number, x: number, y: number): boolean {
  if (game.phase === "playing") return false;
  const target = panelTarget(x, y);
  if (!open) {
    if (target === "icon") iconPress = { id, x, y };
    return false;
  }
  if (openTime < 0.2) return true;
  if (target === "close" || target === "outside") {
    open = false;
    play("tap", 0, 1.25, 0.5);
  } else if (target === "checkbox") {
    difficulty.auto = !difficulty.auto;
    checkBump = 1;
    play("tap", 0, difficulty.auto ? 1.2 : 0.95, 0.5);
    saveDifficulty();
  } else if (target === "slider") {
    dragging = id;
    chooseLevel(x);
  }
  return true;
}

/** Returns true if the finger is dragging the slider. */
export function dragPanel(id: number, x: number, y: number): boolean {
  if (iconPress?.id === id) {
    const { x: startX, y: startY } = iconPress;
    if (Math.hypot(x - startX, y - startY) > settingsIcon().r * 0.5) iconPress = null;
  }
  if (dragging !== id) return false;
  chooseLevel(x);
  return true;
}

export function releasePanel(id: number): void {
  if (dragging === id) dragging = null;
  if (iconPress?.id !== id) return;
  iconPress = null;
  open = true;
  openTime = 0;
  play("tap", 0, 1.1, 0.5);
}

export function updatePanel(dt: number): void {
  openTime += dt;
  levelBump = Math.max(0, levelBump - dt * 5);
  checkBump = Math.max(0, checkBump - dt * 5);
}

function drawBars(
  c: Context,
  x: number,
  y: number,
  width: number,
  height: number,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const half = ((width / count) * 0.72) / 2;
    const h = height * (0.28 + (0.72 * (i + 1)) / count);
    const bx = x + ((i - (count - 1) / 2) * width) / count;
    const lit = (i + 0.5) / count < (difficulty.level + 1) / 10;
    const corner = half * 0.84;
    c.fillStyle = lit ? levelColor((i / (count - 1)) * 9) : "#e4dccd";
    c.beginPath();
    c.moveTo(bx - half, y);
    c.lineTo(bx - half, y - h + corner);
    c.quadraticCurveTo(bx - half, y - h, bx, y - h);
    c.quadraticCurveTo(bx + half, y - h, bx + half, y - h + corner);
    c.lineTo(bx + half, y);
    c.closePath();
    c.fill();
  }
}

function drawTurtle(x: number, y: number, size: number): void {
  g.save();
  g.translate(x, y);
  g.scale(size / 50, size / 50);
  fillEllipse(g, "#9bd4a0", -22, 20, 9, 8);
  fillEllipse(g, "#9bd4a0", 20, 20, 9, 8);
  fillEllipse(g, "#9bd4a0", 42, -2, 13, 12);
  fillEllipse(g, INK, 46, -5, 2.4, 3);
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.lineCap = "round";
  g.beginPath();
  g.arc(45, 1, 5, 0.3, 1.9);
  g.stroke();
  g.beginPath();
  g.arc(0, 16, 34, Math.PI, TAU);
  g.closePath();
  g.fillStyle = "#66b37c";
  g.fill();
  fillEllipse(g, "#8dcb95", -14, -1, 8, 6.8);
  fillEllipse(g, "#8dcb95", 8, -6, 9, 7.65);
  fillEllipse(g, "#8dcb95", 21, 6, 6, 5.1);
  g.restore();
}

function drawRabbit(x: number, y: number, size: number): void {
  const fur = "#d9c8ee";
  g.save();
  g.translate(x, y);
  g.scale(size / 50, size / 50);
  fillEllipse(g, "#fffaf0", -32, 8, 9, 9);
  fillEllipse(g, fur, -6, 8, 27, 17);
  fillEllipse(g, fur, -20, 20, 17, 7);
  fillEllipse(g, fur, 18, 22, 12, 5.5);
  fillEllipse(g, "#c5a0dc", 10, -28, 6.5, 20, -0.5);
  fillEllipse(g, fur, 19, -30, 6.5, 20, -0.25);
  fillEllipse(g, fur, 25, -6, 16, 14);
  fillEllipse(g, INK, 30, -9, 2.4, 3.2);
  fillEllipse(g, "#f5a9b8", 40, -4, 3, 2.4);
  g.restore();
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
  const icon = settingsIcon();
  const shown = game.phase === "home" ? 1 : clamp(game.phaseTime / 0.4, 0, 1);
  if (shown <= 0) return;
  const { r } = icon;
  const paint = (c: Context) => {
    fillEllipse(c, "rgba(74,64,102,.3)", 0, r * 0.1, r * 1.05, r * 1.05);
    fillEllipse(c, "#fffaf0", 0, 0, r, r);
    if (shown === 1) drawBars(c, 0, r * 0.46, r * 1.2, r * 0.98, 5);
  };
  g.save();
  g.translate(icon.x, icon.y);
  g.scale(shown, shown);
  drawStill(`settings ${shown === 1 ? difficulty.level : ""}`, 0, 0, r * 1.2, 1, paint);
  g.restore();
}

function drawCheckbox(p: ReturnType<typeof panelLayout>): void {
  const { auto } = difficulty;
  const y = p.checkY;
  const size = p.h * 0.105 * (1 + 0.2 * checkBump);
  g.font = `${p.h * 0.078}px Lilita, sans-serif`;
  g.textAlign = "left";
  const x = p.x - (g.measureText(AUTO_LABEL).width + p.h * 0.17) / 2 + p.h * 0.0575;
  roundedBox(auto ? "#8fd3a0" : "#fff", x - size / 2, y - size / 2, size, size, size * 0.26);
  g.lineWidth = p.h * 0.014;
  g.strokeStyle = INK;
  g.stroke();
  if (auto) {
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
  g.fillStyle = auto ? INK : "#948da6";
  g.fillText(AUTO_LABEL, x + p.h * 0.1125, y);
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
  roundedBox("rgba(50,44,80,.3)", p.x - p.w / 2, p.top + p.h * 0.03, p.w, p.h, p.h * 0.13);
  roundedBox("#fffaf0", p.x - p.w / 2, p.top, p.w, p.h, p.h * 0.13);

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
  drawBars(g, p.x, p.y + p.h * 0.055, ((p.sliderRight - p.sliderLeft) * 10) / 9, p.h * 0.23, 10);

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

  drawCheckbox(p);

  const r = p.closeR;
  fillEllipse(g, "#fffaf0", p.closeX, p.closeY, r * 1.12, r * 1.12);
  fillEllipse(g, "#8fd3a0", p.closeX, p.closeY, r * 0.94, r * 0.94);
  g.strokeStyle = "#fff";
  g.lineWidth = r * 0.22;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(p.closeX - r * 0.38, p.closeY + r * 0.03);
  g.lineTo(p.closeX - r * 0.08, p.closeY + r * 0.32);
  g.lineTo(p.closeX + r * 0.42, p.closeY - r * 0.28);
  g.stroke();
  g.restore();
}
