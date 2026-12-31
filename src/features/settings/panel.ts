import "./panel.css";
import { duration } from "../../design/motion.ts";
import { color, levelColors } from "../../design/tokens.ts";
import { FONT } from "../../design/type.ts";
import { isSoundOn, play, setSoundOn } from "../../engine/audio.ts";
import { EASY_LEVELS, MAX_LEVEL, difficulty, saveDifficulty } from "../../world/difficulty.ts";
import { GITHUB, RABBIT, TURTLE } from "./pictures.ts";

/*
 * The settings are for grown-ups: the only place in the game with words, and the only one in HTML. The browser brings
 * the keyboard, the focus and the screen readers. The game goes on behind, but gets no touch.
 */

/** The settings, to put in the page. */
export const panel = document.createElement("dialog");
panel.id = "settings";
panel.ariaLabel = "Settings";
panel.tabIndex = -1;
panel.innerHTML = `
  <form method="dialog">
    <div class="level">${TURTLE}<output></output>${RABBIT}</div>
    <div class="bars">${Array.from({ length: MAX_LEVEL + 1 }, (_, i) => `<i style="--rank: ${i + 1}"></i>`).join("")}</div>
    <input type="range" min="1" max="${MAX_LEVEL + 1}" aria-label="Difficulty" />
    <div class="choices">
      <label><input type="checkbox" name="auto" />Adjust automatically</label>
      <label><input type="checkbox" name="sound" />Sound</label>
    </div>
    <a href="https://github.com/UnbearableBear/fruits-boom" target="_blank" rel="noopener" aria-label="Source code on GitHub">${GITHUB}</a>
    <button aria-label="Close"></button>
  </form>`;

function find<T extends Element>(selector: string): T {
  const element = panel.querySelector<T>(selector);
  if (!element) throw new Error(`Missing in the settings: ${selector}`);
  return element;
}

const number = find<HTMLOutputElement>("output");
const slider = find<HTMLInputElement>("[type=range]");
const auto = find<HTMLInputElement>("[name=auto]");
const sound = find<HTMLInputElement>("[name=sound]");
const bars = [...panel.querySelectorAll<HTMLElement>(".bars i")];

for (const [name, value] of Object.entries({
  ...color,
  font: FONT,
  entrance: `${duration.normal}s`,
  reaction: `${duration.fast}s`,
}))
  panel.style.setProperty(`--${name}`, value);

function levelColor(level: number): string {
  if (level < EASY_LEVELS) return levelColors.easy;
  return level < 6 ? levelColors.medium : level < 8 ? levelColors.hard : levelColors.hardest;
}

function showLevel(): void {
  const { level } = difficulty;
  number.value = String(level + 1);
  slider.value = number.value;
  panel.style.setProperty("--accent", levelColor(level));
  panel.style.setProperty("--share", String(level / MAX_LEVEL));
  bars.forEach((bar, i) => {
    bar.style.background = i <= level ? levelColor(i) : color.surfaceSunken;
  });
}

/** The level also changes after each round. */
export function refreshPanel(): void {
  showLevel();
  auto.checked = difficulty.auto;
  sound.checked = isSoundOn();
}

export function openPanel(): void {
  refreshPanel();
  if (!panel.isConnected) document.body.append(panel);
  panel.showModal();
  // Rather than the slider: a ring around it would only distract from a touch.
  panel.focus();
  play("tap", 0, 1.1, 0.5);
}

slider.addEventListener("input", () => {
  difficulty.level = Number(slider.value) - 1;
  saveDifficulty();
  showLevel();
  number.animate({ scale: [1.25, 1] }, duration.fast * 1000);
  play("pop3", 0, 0.9, 0.5);
});
auto.addEventListener("change", () => {
  difficulty.auto = auto.checked;
  saveDifficulty();
  play("tap", 0, auto.checked ? 1.2 : 0.95, 0.5);
});
sound.addEventListener("change", () => {
  setSoundOn(sound.checked);
  play("tap", 0, 1.2, 0.5);
});
panel.addEventListener("click", (e) => {
  // Around the panel. Not while it appears: it could be the second half of a double click on the icon.
  if (e.target === panel && !panel.getAnimations().length) panel.close();
});
panel.addEventListener("close", () => play("tap", 0, 1.25, 0.5));
