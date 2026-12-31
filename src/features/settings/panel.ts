import { duration } from "../../design/motion.ts";
import { isSoundOn, play, setSoundOn } from "../../engine/audio.ts";
import { inCircle } from "../../lib/geometry.ts";
import { clamp } from "../../lib/math.ts";
import { MAX_LEVEL, difficulty, saveDifficulty } from "../../world/difficulty.ts";
import { game } from "../../world/state.ts";
import { panelLayout, settingsIcon } from "./layout.ts";

const GITHUB_URL = "https://github.com/UnbearableBear/fruits-boom";

export let open = false;
export let openTime = 0;
let dragging: number | null = null;
/**
 * A finger on the icon or on the GitHub link: they work once it lifts. Browsers only open a page at that moment, and
 * moving away from the icon is a slash, maybe on the fruit behind.
 */
let press: { id: number; x: number; y: number; target: "icon" | "github" } | null = null;
export let levelBump = 0;
export const checkBumps = { auto: 0, sound: 0 };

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
  levelBump = Math.max(0, levelBump - dt / duration.fast);
  checkBumps.auto = Math.max(0, checkBumps.auto - dt / duration.fast);
  checkBumps.sound = Math.max(0, checkBumps.sound - dt / duration.fast);
}
