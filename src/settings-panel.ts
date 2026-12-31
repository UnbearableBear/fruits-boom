import { isSoundOn, play, setSoundOn } from "./audio.ts";
import { EASY_LEVELS, MAX_LEVEL, difficulty, saveDifficulty } from "./difficulty.ts";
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

/* The settings panel is for grown-ups: the only place in the game with words. */

const AUTO_LABEL = "Adjust automatically";
const SOUND_LABEL = "Sound";
const GITHUB_URL = "https://github.com/UnbearableBear/fruits-boom";

let open = false;
let openTime = 0;
let dragging: number | null = null;
/**
 * A finger on the icon or on the GitHub link: they work once it lifts. Browsers only open a page at that moment, and
 * moving away from the icon is a slash, maybe on the fruit behind.
 */
let press: { id: number; x: number; y: number; target: "icon" | "github" } | null = null;
let levelBump = 0;
const checkBumps = { auto: 0, sound: 0 };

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
  if (id === undefined || press?.id === id) press = null;
}

export function settingsIcon(): Circle {
  const { W, H } = view;
  const r = isPortrait() ? Math.min(W * 0.075, H * 0.042) : Math.min(H * 0.088, W * 0.042);
  return { x: W - r * 1.45, y: H - r * 1.4, r };
}

/** `h` is the unit for sizes. The panel itself is a bit taller. */
function panelLayout() {
  const { W, H } = view;
  const w = isPortrait() ? Math.min(W * 0.92, H * 0.75) : Math.min(W * 0.74, H * 1.55);
  const h = Math.min(H * 0.7, w * 0.72);
  const height = h * 1.17;
  const top = H * 0.46 - height / 2;
  return {
    x: W / 2,
    y: top + h / 2,
    w,
    h,
    height,
    top,
    sliderLeft: W / 2 - w * 0.39,
    sliderRight: W / 2 + w * 0.39,
    sliderY: top + h * 0.635,
    autoY: top + h * 0.79,
    soundY: top + h * 0.925,
    github: { x: W / 2 + w / 2 - h * 0.13, y: top + height - h * 0.13, r: h * 0.068 },
    close: { x: W / 2, y: top + height, r: Math.min(H * 0.1, w * 0.09) },
  };
}

/** For the tests: where to tap. */
export function panelPlaces() {
  const { x, soundY, github, close } = panelLayout();
  return { sound: { x, y: soundY }, github, close };
}

function levelColor(level: number): string {
  return level < EASY_LEVELS
    ? "#8fd3a0"
    : level < 6
      ? "#f9d36b"
      : level < 8
        ? "#f7b27a"
        : "#f28b8b";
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

type PanelTarget = "icon" | "close" | "outside" | "auto" | "sound" | "github" | "slider";

/** What is at this position: the icon when the panel is closed, else a part of the panel. */
function panelTarget(x: number, y: number): PanelTarget | null {
  if (game.phase === "playing") return null;
  if (!open) {
    return inCircle(settingsIcon(), x, y, 1.4) ? "icon" : null;
  }
  const p = panelLayout();
  if (inCircle(p.close, x, y, 1.25)) return "close";
  if (inCircle(p.github, x, y, 1.4)) return "github";
  if (Math.abs(x - p.x) > p.w * 0.53 || y < p.top - p.h * 0.05 || y > p.top + p.height + p.h * 0.05)
    return "outside";
  if (y > p.y + p.h * 0.225) {
    if (Math.abs(x - p.x) > p.w * 0.42) return null;
    return y < (p.autoY + p.soundY) / 2 ? "auto" : "sound";
  }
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
    if (target === "icon") press = { id, x, y, target };
    return false;
  }
  if (openTime < 0.2) return true;
  if (target === "close" || target === "outside") {
    open = false;
    play("tap", 0, 1.25, 0.5);
  } else if (target === "github") {
    press = { id, x, y, target };
  } else if (target === "sound") {
    setSoundOn(!isSoundOn());
    checkBumps.sound = 1;
    play("tap", 0, 1.2, 0.5);
  } else if (target === "auto") {
    difficulty.auto = !difficulty.auto;
    checkBumps.auto = 1;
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
  if (press?.id === id) {
    if (Math.hypot(x - press.x, y - press.y) > settingsIcon().r * 0.5) press = null;
  }
  if (dragging !== id) return false;
  chooseLevel(x);
  return true;
}

export function releasePanel(id: number): void {
  if (dragging === id) dragging = null;
  if (press?.id !== id) return;
  const { target } = press;
  press = null;
  if (target === "github") {
    window.open(GITHUB_URL, "_blank", "noopener");
    return;
  }
  open = true;
  openTime = 0;
  play("tap", 0, 1.1, 0.5);
}

export function updatePanel(dt: number): void {
  openTime += dt;
  levelBump = Math.max(0, levelBump - dt * 5);
  checkBumps.auto = Math.max(0, checkBumps.auto - dt * 5);
  checkBumps.sound = Math.max(0, checkBumps.sound - dt * 5);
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

/** A wrench, centered on 0,0. `background` shows through its jaw and its hole. */
function paintWrench(c: Context, r: number, background: string): void {
  c.rotate(Math.PI / 4);
  c.lineCap = "round";
  c.strokeStyle = INK;
  c.lineWidth = r * 0.28;
  c.beginPath();
  c.moveTo(0, -r * 0.2);
  c.lineTo(0, r * 0.5);
  c.stroke();
  fillEllipse(c, INK, 0, -r * 0.36, r * 0.33, r * 0.33);
  c.strokeStyle = background;
  c.lineWidth = r * 0.24;
  c.beginPath();
  c.moveTo(0, -r * 0.8);
  c.lineTo(0, -r * 0.42);
  c.stroke();
  fillEllipse(c, background, 0, r * 0.5, r * 0.055, r * 0.055);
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

/** The GitHub logo, 16 units wide. */
const GITHUB_LOGO =
  "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.012 8.012 0 0 0 16 8c0-4.42-3.58-8-8-8z";

function drawGithubLink({ x, y, r }: Circle): void {
  drawStill("github", x, y, r * 1.05, 1, (c) => {
    c.scale(r / 8, r / 8);
    c.translate(-8, -8);
    c.fillStyle = INK;
    c.fill(new Path2D(GITHUB_LOGO));
  });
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
