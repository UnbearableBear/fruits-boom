import { readdirSync } from "node:fs";

import type { Browser, Locator, Page } from "playwright";
import { type ViteDevServer, createServer } from "vite-plus";
import { afterAll, beforeAll, describe, expect, it, test } from "vite-plus/test";

import { launchChrome, watchErrors } from "./browser.ts";

type Line = [number, number, number, number];

let server: ViteDevServer;
let browser: Browser;
let url: string;

beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: "error" });
  await server.listen();
  url = server.resolvedUrls?.local[0] ?? "";
  browser = await launchChrome();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

/** By default, Playwright checks again on each animation frame, but openGame() stops them. */
const POLLING = { polling: 100 };

/** Loads the driver in the page, and waits for the game. */
async function loadDriver(page: Page): Promise<void> {
  await page.addScriptTag({ type: "module", url: "/tests/driver.ts" });
  await page.waitForFunction(() => window.driver?.audioStatus().loaded > 0, undefined, POLLING);
}

async function waitForSounds(page: Page): Promise<void> {
  await page.waitForFunction(
    () => window.driver.audioStatus().loaded === window.driver.audioStatus().expected,
    undefined,
    POLLING,
  );
}

/** Browsers only allow sounds after a touch. */
async function startMusic(page: Page): Promise<void> {
  // In the sky, away from the buttons.
  await page.mouse.click(40, 60);
  await page.waitForFunction(
    () => {
      window.driver.advance(0.05);
      const { state, music } = window.driver.audioStatus();
      return state === "running" && music;
    },
    undefined,
    POLLING,
  );
}

/** The letters of the title, once they have landed. */
const landedLetters = (page: Page) =>
  page.evaluate(() => {
    window.driver.advance(2);
    return window.driver.titleLetters();
  });

async function openGame(
  width: number,
  height: number,
  hasTouch = false,
): Promise<{ page: Page; errors: string[] }> {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch });
  const errors = watchErrors(page);
  // Time only moves through the driver.
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await page.goto(url);
  await loadDriver(page);
  return { page, errors };
}

describe.concurrent.each([
  ["portrait", 390, 844],
  ["landscape", 844, 390],
] as const)("in %s", (name, width, height) => {
  it("loads its sounds and counts down before the first fruit", async () => {
    const { page, errors } = await openGame(width, height);
    await waitForSounds(page);
    const status = await page.evaluate(() => {
      window.driver.advance(1);
      window.driver.pressPlay();
      window.driver.advance(0.5);
      return window.driver.status();
    });
    expect(status).toMatchObject({ phase: "playing", fruits: 0 });
    expect(status.countdown).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  it("splits a fruit where it was cut", async () => {
    const { page, errors } = await openGame(width, height);
    await page.evaluate(() => window.driver.startRound());
    for (const [i, height] of [-0.5, 0, 0.5].entries()) {
      const x = (width * (i + 1)) / 4;
      const cut = await page.evaluate(([h, at]) => window.driver.cutFruitAt("orange", h, at), [height, x]); // prettier-ignore
      expect(cut.cuts).toBe(1);
      for (const y of cut.heights) expect(y).toBeCloseTo(height);
      expect(cut.pieces).toHaveLength(2);
      expect(cut.pieces[0]).toBeLessThan(height);
      expect(cut.pieces[1]).toBeGreaterThan(height);
    }
    await page.screenshot({ path: `screenshots/cuts-${name}.png` });
    // A scratch does nothing: the fruit can still be cut.
    const scratches = await page.evaluate(() => [
      window.driver.scratchFruit("banana", 0.9),
      window.driver.scratchFruit("lemon", 0.75),
    ]);
    expect(scratches).toEqual(Array(2).fill({ flying: 1, swelling: false, cutAfter: true }));
    expect(errors).toEqual([]);
  });

  it("cuts a moving fruit along the path of the finger", async () => {
    const { page, errors } = await openGame(width, height);
    const { cut, pieces } = await page.evaluate(() => {
      window.driver.startRound();
      return window.driver.cutRisingFruit();
    });
    await page.screenshot({ path: `screenshots/wave-${name}.png` });
    expect(pieces).toBe(2);
    // The path starts at the edge. The finger went down, then up, while the fruit rose: the cut also goes down.
    const heightAt = (x: number) =>
      cut.reduce((best, p) => (Math.abs(p[0] - x) < Math.abs(best[0] - x) ? p : best))[1];
    expect(heightAt(-70) - heightAt(-130)).toBeGreaterThan(15);
    expect(heightAt(65) - heightAt(-65)).toBeLessThan(20);
    expect(heightAt(130) - heightAt(-130)).toBeGreaterThan(25);
    expect(errors).toEqual([]);
  });

  it("splits the giant fruit exactly along the strokes", async () => {
    const { page, errors } = await openGame(width, height);
    const cases: [label: string, lines: Line[], pieces: number][] = [
      ["one stroke", [[-1.3, -0.2, 1.3, 0.2]], 2],
      ["a cross", [[-1.3, 0, 1.3, 0], [0, -1.3, 0, 1.3]], 4], // prettier-ignore
      ["a grid", [[-1.3, -0.4, 1.3, -0.3], [-1.3, 0.3, 1.3, 0.45], [-0.3, -1.3, -0.2, 1.3], [0.4, -1.3, 0.35, 1.3]], 9], // prettier-ignore
    ];
    for (const [label, lines, pieces] of cases) {
      const before = await page.evaluate((l) => {
        window.driver.slashGiant(l);
        window.driver.advance(3);
        return window.driver.status();
      }, lines);
      expect(before, `${label}: nothing explodes without the button`).toMatchObject({
        giant: true,
        pieces: 0,
      });
      await page.screenshot({ path: `screenshots/giant-${name}.png` });
      const after = await page.evaluate(() => {
        window.driver.pressExplosion();
        window.driver.advance(1.3);
        return window.driver.status();
      });
      expect(after.pieces, label).toBe(pieces);
    }
    expect(errors).toEqual([]);
  });

  it("keeps the look of the cuts when the giant fruit starts to explode, then lights them", async () => {
    const { page, errors } = await openGame(width, height);
    const [before, after, lit] = await page.evaluate(() => {
      const { driver } = window;
      driver.slashGiant([[-1.3, 0.1, 1.3, 0.1]]);
      // Time for the trail of the finger to fade.
      driver.advance(1);
      const { x, y, r } = driver.giantPlace()!;
      const look = () =>
        [0, 0.03, 0.08, 0.14].map((d) => driver.colorAt(x - r * 0.75, y + r * (0.1 + d)));
      const open = look();
      // No sparkles: one could hide the cut.
      Math.random = () => 0.999;
      driver.pressExplosion();
      driver.advance(0.01);
      const start = look();
      driver.advance(0.5);
      return [open, start, look()];
    });
    before.forEach((color, i) =>
      color.forEach((value, k) => expect(Math.abs(value - after[i][k])).toBeLessThan(12)),
    );
    // The color of the juice, then light.
    expect(Math.min(...before[0])).toBeLessThan(170);
    expect(Math.min(...lit[0])).toBeGreaterThan(200);
    expect(errors).toEqual([]);
  });

  it("cracks the giant fruit by itself when it was not cut", async () => {
    const { page, errors } = await openGame(width, height);
    const results = await page.evaluate(() => {
      const { driver } = window;
      return Array.from({ length: 7 }, () => {
        driver.slashGiant([]);
        const button = driver.explosionButton() !== null;
        driver.pressExplosion();
        driver.advance(0.4);
        const { swelling } = driver.status();
        driver.advance(0.9);
        const { pieces, score } = driver.status();
        return { button, swelling, pieces, score };
      });
    });
    for (const { pieces, ...rest } of results) {
      expect(rest).toEqual({ button: true, swelling: true, score: 1 });
      expect(pieces).toBeGreaterThan(3);
    }
    expect(errors).toEqual([]);
  });

  it("draws open cuts inside the fruits", async () => {
    const { page, errors } = await openGame(width, height);
    const outside = await page.evaluate(() => window.driver.cutPaintOutside());
    expect(outside).toHaveLength(10);
    // In hundredths of what is painted: only the soft edges of the picture.
    for (const { name, share } of outside) expect(share, name).toBeLessThan(0.5);
    expect(errors).toEqual([]);
  });

  it("keeps the cuts made on the leaves, and always breaks the giant fruit", async () => {
    const { page, errors } = await openGame(width, height);
    const results = await page.evaluate(() => {
      const { driver } = window;
      // Each of the 7 giant fruits: the crown of the pineapple, then a stroke at the top of all of them.
      return [-1.05, -0.95].map((y) =>
        Array.from({ length: 7 }, () => {
          driver.slashGiant([[-1.4, y, 1.4, y - 0.03]]);
          const { name, cuts } = driver.giantCuts();
          driver.pressExplosion();
          driver.advance(1.3);
          return { name, cuts, pieces: driver.status().pieces };
        }),
      );
    });
    const [crown, top] = results;
    expect(crown.filter(({ cuts }) => cuts)).toEqual([{ name: "pineapple", cuts: 1, pieces: 2 }]);
    // Only a scratch on the round ones: it does not count, and they crack by themselves.
    expect(top.find(({ name }) => name === "watermelon")?.cuts).toBe(0);
    for (const { name, pieces } of top) expect(pieces, name).toBeGreaterThan(1);
    expect(errors).toEqual([]);
  });

  it("shows the name of the game in an arc, away from the buttons", async () => {
    const { page, errors } = await openGame(width, height);
    await page.evaluate(() => window.driver.advance(2));
    await page.screenshot({ path: `screenshots/title-${name}.png` });
    const { letters, buttons } = await page.evaluate(() => ({
      letters: window.driver.titleLetters(),
      buttons: [window.driver.playButton(), window.driver.settingsIcon()],
    }));
    expect(letters.length).toBe("FRUITSBOOM".length);
    // The first letter is lower than those in the middle of its line.
    expect(letters[0].y).toBeGreaterThan(letters[3].y);
    for (const { x, y, r } of letters) {
      expect(Math.min(x, width - x, y, height - y)).toBeGreaterThan(r);
      for (const button of buttons)
        expect(Math.hypot(x - button.x, y - button.y)).toBeGreaterThan(r + button.r * 1.1);
    }
    expect(errors).toEqual([]);
  });

  it("shows a hand over what can be clicked", async () => {
    const { page, errors } = await openGame(width, height);
    const cursorAt = async ({ x, y }: { x: number; y: number }) => {
      await page.mouse.move(x, y);
      return page.evaluate(() => window.driver.cursor());
    };
    const play = await page.evaluate(() => {
      window.driver.advance(1);
      return window.driver.playButton();
    });
    expect(await cursorAt(play)).toBe("pointer");
    expect(await cursorAt({ x: play.x, y: play.y + play.r * 1.3 })).toBe("default");
    // The button goes down with the mouse, and works once released. Sliding away cancels.
    const phaseAfter = () =>
      page.evaluate(() => {
        window.driver.advance(0.2);
        return window.driver.status().phase;
      });
    await page.mouse.move(play.x, play.y);
    await page.mouse.down();
    expect(await phaseAfter()).toBe("home");
    await page.screenshot({ path: `screenshots/button-down-${name}.png` });
    await page.mouse.move(play.x + play.r * 2, play.y);
    await page.mouse.up();
    expect(await phaseAfter()).toBe("home");
    await page.screenshot({ path: `screenshots/button-up-${name}.png` });
    await page.mouse.move(play.x, play.y);
    await page.mouse.down();
    // The system ignoring another touch, such as a palm, does not lose the press.
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 99 }))); // prettier-ignore
    await page.mouse.up();
    expect(await phaseAfter()).toBe("playing");
    const explosion = await page.evaluate(() => {
      window.driver.slashGiant([[-1.3, 0, 1.3, 0]]);
      return window.driver.explosionButton();
    });
    if (!explosion) throw new Error("No explosion button");
    expect(await cursorAt(explosion)).toBe("pointer");
    // Where the play button was, above the explosion button.
    expect(await cursorAt({ x: play.x, y: play.y - play.r * 0.6 })).toBe("default");
    expect(errors).toEqual([]);
  });

  it("changes the settings with real touches", async () => {
    const { page, errors } = await openGame(width, height, true);
    const settings = page.getByRole("dialog", { name: "Settings" });
    const touch = async (target: Locator, share = 0.5) => {
      const box = await target.boundingBox();
      if (!box) throw new Error("Not on the screen");
      await page.touchscreen.tap(box.x + box.width * share, box.y + box.height / 2);
    };
    const icon = await page.evaluate(() => {
      window.driver.advance(3);
      return window.driver.settingsIcon();
    });
    await page.touchscreen.tap(icon.x, icon.y);
    await settings.waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `screenshots/settings-${name}.png` });

    const slider = settings.getByRole("slider", { name: "Difficulty" });
    // The easiest level, which adapts.
    expect(await slider.inputValue()).toBe("1");
    expect(await settings.getByRole("checkbox", { name: "Adjust automatically" }).isChecked()).toBe(true); // prettier-ignore
    await touch(slider, 0.95);
    expect(await slider.inputValue()).toBe("10");
    await touch(settings.getByText("Adjust automatically"));
    await touch(settings.getByText("Sound"));
    await page.screenshot({ path: `screenshots/settings-changed-${name}.png` });
    const saved = () => page.evaluate(() => ["level", "auto", "sound"].map((key) => localStorage.getItem(key))); // prettier-ignore
    expect(await saved()).toEqual(["9", "0", "0"]);
    const github = settings.getByRole("link", { name: "Source code on GitHub" });
    expect(await github.getAttribute("href")).toBe("https://github.com/UnbearableBear/fruits-boom");

    // Everything fits in the screen, and the panel does not scroll.
    for (const part of [settings, settings.getByRole("button", { name: "Close" }), github]) {
      const box = await part.boundingBox();
      if (!box) throw new Error("Not on the screen");
      expect(Math.min(box.x, box.y)).toBeGreaterThan(0);
      expect(box.x + box.width).toBeLessThan(width);
      expect(box.y + box.height).toBeLessThan(height);
    }
    await touch(settings.getByRole("button", { name: "Close" }));
    expect(await page.evaluate(() => window.driver.isPanelOpen())).toBe(false);

    // The choices are kept for the next visit.
    await page.reload();
    await loadDriver(page);
    expect(await page.evaluate(() => window.driver.audioStatus().volume)).toBe(0);
    expect(errors).toEqual([]);
  });

  it("plays a full round, even when the screen rotates", async () => {
    const { page, errors } = await openGame(width, height);
    const result = await page.evaluate(() => window.driver.playRound(4, 0.55));
    expect(result.score).toBeGreaterThanOrEqual(30);
    expect(result.pause).toBeCloseTo(2, 1);
    // There is no play button during the fireworks.
    const replay = await page.evaluate(() => {
      window.driver.advance(0.1);
      window.driver.pressPlay();
      window.driver.advance(0.2);
      const early = window.driver.status().phase;
      window.driver.skipShow();
      window.driver.advance(1.5);
      window.driver.pressPlay();
      window.driver.advance(0.2);
      return { early, phase: window.driver.status().phase };
    });
    expect(replay).toEqual({ early: "results", phase: "playing" });
    await page.evaluate(() => window.driver.playRound(4, 0.55));
    await page.evaluate(() => window.driver.advance(0.35));
    await page.screenshot({ path: `screenshots/sunset-${name}.png` });
    const night = await page.evaluate(() => {
      window.driver.advance(4.65);
      return window.driver.status();
    });
    expect(night).toMatchObject({ phase: "results", moon: 1 });
    expect(night.fireworks).toBeGreaterThan(10);
    await page.screenshot({ path: `screenshots/fireworks-${name}.png` });
    const day = await page.evaluate(() => {
      window.driver.waitForHome();
      window.driver.advance(1.5);
      const early = window.driver.status().moon;
      window.driver.advance(3.5);
      return { ...window.driver.status(), early };
    });
    // The day comes back behind the title.
    expect(day.early).toBeGreaterThan(0.5);
    expect(day).toMatchObject({ phase: "home", moon: 0, fireworks: 0 });
    await page.screenshot({ path: `screenshots/home-again-${name}.png` });
    // Only a tap opens the panel, not a stroke from the settings icon.
    const settings = await page.evaluate(() => {
      const { driver } = window;
      const { x, y } = driver.settingsIcon();
      driver.stroke(x, y, x * 0.5, y * 0.5);
      const slashed = driver.isPanelOpen();
      driver.tap(x, y);
      return { slashed, tapped: driver.isPanelOpen() };
    });
    expect(settings).toEqual({ slashed: false, tapped: true });
    // A click around the panel closes it, but not the second one of a double click on the icon.
    const isOpen = () => page.evaluate(() => window.driver.isPanelOpen());
    await page.mouse.click(5, 5);
    expect(await isOpen()).toBe(true);
    await page.waitForTimeout(400);
    await page.mouse.click(width / 2, height / 2);
    expect(await isOpen()).toBe(true);
    await page.mouse.click(5, 5);
    expect(await isOpen()).toBe(false);
    await page.evaluate(() => window.driver.slashGiant([[-1.3, 0, 1.3, 0]]));
    // A rotation sends several resize events, but everything is repainted only once.
    await page.evaluate(
      ([w, h]) => {
        window.repaints = 0;
        const count = (changes: MutationRecord[]) => (window.repaints += changes.length);
        new MutationObserver(count).observe(document.querySelector("#game")!, {
          attributeFilter: ["width"],
        });
        for (const share of [0.3, 0.6, 1]) {
          const innerWidth = Math.round(w + (h - w) * share);
          const innerHeight = Math.round(h + (w - h) * share);
          for (const [key, value] of Object.entries({ innerWidth, innerHeight }))
            Object.defineProperty(window, key, { value, configurable: true });
          window.dispatchEvent(new Event("resize"));
        }
      },
      [width, height],
    );
    await page.waitForFunction(() => window.repaints > 0, undefined, POLLING);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.repaints)).toBe(1);
    const rotated = await page.evaluate(() => {
      window.driver.advance(0.2);
      window.driver.pressExplosion();
      window.driver.advance(1.3);
      return window.driver.status();
    });
    expect(rotated.pieces).toBe(2);
    expect(errors).toEqual([]);
  });
});

test("fireworks come at night, and grow with the share of the fruits", async () => {
  const { page, errors } = await openGame(390, 844);
  const shows = await page.evaluate(() =>
    [0, 1, 20, 28, 36, 39, 40].map((score) => {
      window.driver.showResults(score, 40);
      const seen = window.driver.waitForHome();
      // Until the day is back.
      window.driver.advance(4.5);
      return seen;
    }),
  );
  for (const { dark, show, fireworksByDay } of shows) {
    expect(dark).toBeCloseTo(4, 0);
    expect(show).toBeLessThan(40.3);
    expect(fireworksByDay).toBe(false);
  }
  // One little rocket, then more and more.
  const rockets = shows.map((show) => show.rockets);
  expect(rockets[0]).toBe(1);
  expect(rockets[2]).toBeGreaterThan(rockets[1] * 2);
  expect(rockets[6]).toBeGreaterThan(rockets[2] * 1.2);
  expect(shows[6].show).toBeGreaterThan(shows[2].show + 3);
  const prizes = shows.map(({ shapes }) =>
    shapes.filter((s) => /daisy|cosmos|dahlia|heart/.test(s)).join(),
  );
  expect(prizes).toEqual([
    "",
    "",
    "",
    "daisy",
    "daisy,cosmos",
    "daisy,cosmos",
    "daisy,cosmos,dahlia,heart",
  ]);
  expect(errors).toEqual([]);
});

test("the hearts beside the last flower touch neither it nor the sides of the screen", async () => {
  const { page, errors } = await openGame(390, 844);
  const sizes = [[280, 653], [320, 568], [390, 844], [430, 932], [600, 960], [768, 1024], [800, 820], [820, 800], [1024, 768], [568, 320], [844, 390], [1400, 600], [1920, 1080]]; // prettier-ignore
  for (const [width, height] of sizes) {
    // The screen also changes once the show is planned.
    await page.evaluate(() => window.driver.planLastFlower());
    await page.setViewportSize({ width, height });
    await page.waitForFunction(
      (w) => document.querySelector<HTMLCanvasElement>("#game")?.clientWidth === w,
      width,
      POLLING,
    );
    await page.waitForTimeout(300);
    const { flower, hearts } = await page.evaluate(() => window.driver.openLastFlower());
    const label = `${width}x${height}`;
    const side = Math.min(width, height);
    expect(hearts.length, label).toBe(2);
    for (const [x, y] of hearts.flat()) {
      expect(Math.min(x, width - x), label).toBeGreaterThan(side * 0.01);
      const gap = Math.min(...flower.map(([a, b]) => Math.hypot(x - a, y - b)));
      expect(gap, label).toBeGreaterThan(side * 0.02);
    }
  }
  expect(errors).toEqual([]);
});

test("the sky is empty when the flowers come", async () => {
  const { page, errors } = await openGame(390, 844);
  // Each show is different.
  const calm = await page.evaluate(() =>
    Array.from({ length: 20 }, () => window.driver.calmBeforeFlowers()),
  );
  expect(Math.min(...calm)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("an arrow skips the fireworks, and the title comes again", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    // A word leaves late on the first screen, just before the round.
    driver.advance(30);
    driver.slashLetter(0);
    driver.showResults(36, 40);
    driver.advance(8);
    const before = driver.status();
    driver.skipShow();
    const after = driver.status();
    // A second tap at the same place does nothing, even if the settings come there.
    driver.skipShow();
    const { phase } = driver.status();
    const isPanelOpen = driver.isPanelOpen();
    // Both words are back, before one of them leaves by itself.
    driver.advance(3.1);
    const still = driver.status().swelling;
    driver.slashLetter(0);
    const { cuts } = driver.status();
    driver.advance(3);
    return { before, after, phase, isPanelOpen, still, cuts, end: driver.status() };
  });
  expect(seen.before).toMatchObject({ phase: "results", moon: 1 });
  // What was already open fades, and nothing else comes.
  expect(seen.after.phase).toBe("home");
  expect(seen.after.fireworks).toBeLessThan(seen.before.fireworks);
  expect(seen).toMatchObject({ phase: "home", isPanelOpen: false, still: false, cuts: 1 });
  expect(seen.end).toMatchObject({ phase: "home", moon: 0, fireworks: 0 });
  expect(errors).toEqual([]);
});

test("there are no fireworks during a round", async () => {
  const { page, errors } = await openGame(390, 844);
  const most = await page.evaluate(() => {
    const { driver } = window;
    let most = 0;
    for (let i = 0; i < 4; i++) {
      // Streaks, then a giant fruit.
      driver.tapFruits(Array(7).fill("orange"));
      driver.advance(0.5);
      most = Math.max(most, driver.status().fireworks);
      driver.slashGiant([[-1.3, 0, 1.3, 0]]);
      driver.pressExplosion();
      driver.advance(1.4);
      most = Math.max(most, driver.status().fireworks);
    }
    return most;
  });
  expect(most).toBe(0);
  expect(errors).toEqual([]);
});

test("the words of the title explode or get cut by themselves, again and again", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const seen = { explosions: 0, cuts: 0, slashes: 0, calm: 0 };
    let before = driver.status();
    for (let i = 0; i < 480; i++) {
      driver.advance(0.25);
      const now = driver.status();
      if (now.swelling && !before.swelling && !now.cuts) seen.explosions++;
      if (now.cuts > before.cuts) seen.cuts++;
      if (now.fingers > before.fingers) seen.slashes++;
      if (!now.swelling && !now.pieces) seen.calm++;
      before = now;
    }
    return seen;
  });
  // About one show every 8 seconds, for two minutes.
  expect(seen.explosions).toBeGreaterThan(1);
  expect(seen.cuts).toBeGreaterThan(1);
  // A slow slash shows how each cut is made. The last one may not be over.
  expect(seen.slashes - seen.cuts).toBeGreaterThanOrEqual(0);
  expect(seen.slashes - seen.cuts).toBeLessThan(2);
  expect(seen.explosions + seen.cuts).toBeGreaterThan(10);
  expect(seen.explosions + seen.cuts).toBeLessThan(18);
  expect(seen.calm).toBeGreaterThan(140);
  expect(errors).toEqual([]);
});

test("the player can explode or cut the words of the title", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const [f] = driver.titleLetters();
    driver.advance(0.2);
    // Not there yet.
    driver.tap(f.x, f.y);
    const early = driver.status();
    // All the letters have landed, and nothing has started by itself.
    driver.advance(1.8);
    driver.tap(f.x, f.y);
    driver.slashLetter(7);
    const both = driver.status();
    // Both are gone.
    driver.tap(f.x, f.y);
    driver.slashLetter(7);
    const twice = driver.status();
    // Even the pieces that flew the highest have fallen.
    driver.advance(6.5);
    const back = driver.status();
    driver.slashLetter(0);
    return { early, both, twice, back, again: driver.status() };
  });
  expect(seen.early).toMatchObject({ swelling: false });
  expect(seen.both).toMatchObject({ swelling: true, cuts: 1, phase: "home", score: 0 });
  expect(seen.twice.cuts).toBe(1);
  expect(seen.back).toMatchObject({ swelling: false, pieces: 0 });
  expect(seen.again).toMatchObject({ swelling: true, cuts: 1 });
  expect(errors).toEqual([]);
});

test("a cut through a word is only over when the finger lifts or leaves it", async () => {
  const { page, errors } = await openGame(390, 844);
  const [f, , u, , , s] = await landedLetters(page);
  const cuts = () =>
    page.evaluate(() => {
      window.driver.advance(0.05);
      return window.driver.status().cuts;
    });
  await page.mouse.move(f.x, f.y - f.r * 1.6);
  await page.mouse.down();
  // Back and forth, then a pause that is longer than the time before a show.
  for (const { x, y } of [s, f, s, f, u]) await page.mouse.move(x, y, { steps: 8 });
  expect(await cuts()).toBe(0);
  await page.evaluate(() => window.driver.advance(2));
  expect(await cuts()).toBe(0);
  await page.mouse.up();
  expect(await cuts()).toBe(1);
  expect(errors).toEqual([]);
});

test("a finger that lifts after the start of a round does not cut the title", async () => {
  const { page, errors } = await openGame(390, 844);
  const [f, , u] = await landedLetters(page);
  await page.mouse.move(f.x, f.y - f.r * 1.6);
  await page.mouse.down();
  await page.mouse.move(u.x, u.y, { steps: 8 });
  await page.evaluate(() => window.driver.startRound());
  await page.mouse.up();
  expect(await page.evaluate(() => window.driver.status().cuts)).toBe(0);
  expect(errors).toEqual([]);
});

test("starting a round stops the explosion of the title", async () => {
  const other = await openGame(390, 844);
  const after = await other.page.evaluate(() => {
    window.driver.advance(2);
    const { x, y } = window.driver.titleLetters()[8];
    window.driver.tap(x, y);
    const before = window.driver.status().swelling;
    window.driver.pressPlay();
    window.driver.advance(0.3);
    return { before, ...window.driver.status() };
  });
  expect(after).toMatchObject({ before: true, swelling: false, pieces: 0, phase: "playing" });
  expect(other.errors).toEqual([]);
});

test("fruits explode quickly when they are touched", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    driver.tapFruits(["orange", "kiwi"]);
    driver.advance(0.1);
    const touched = driver.status();
    driver.advance(0.4);
    const exploded = driver.status();
    // Its images are used again: the second explosion must be complete too.
    driver.advance(3);
    driver.tapFruits(["orange"]);
    driver.advance(0.5);
    const again = driver.status();
    driver.tapFruits(["rotten"]);
    driver.advance(0.5);
    return { touched, exploded, again, rotten: driver.status() };
  });
  expect(seen.touched).toMatchObject({ swelling: true, score: 2, pieces: 0, fruits: 0 });
  expect(seen.exploded).toMatchObject({ swelling: false, score: 2, mud: 0 });
  expect(seen.exploded.pieces).toBeGreaterThan(5);
  expect(seen.again.pieces).toBeGreaterThan(2);
  expect(seen.rotten).toMatchObject({ swelling: false, score: 0 });
  expect(seen.rotten.mud).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("a quick or a slow touch on a visible fruit makes it explode", async () => {
  const { page, errors } = await openGame(390, 844);
  const scores = await page.evaluate(() => {
    const { driver } = window;
    /** Touches a still fruit at this height, for this time. */
    const touch = (y: number, seconds: number, end: "pointerUp" | "pointerCancel") => {
      const fruit = driver.flyFruit(y, 0);
      driver.pointerDown(1, fruit.x, Math.min(y, 840));
      if (seconds) driver.advance(seconds);
      driver[end](1);
      return driver.status().score;
    };
    /** Presses a rising fruit without lifting the finger, which slides this far in 0.15 seconds, in fruit radii. */
    const hold = (slide: number) => {
      const { x, y, r } = driver.flyFruit(400, -100);
      driver.pointerDown(1, x, y);
      driver.advance(0.2);
      driver.drag(x, y, x + slide * r, y, 9);
      driver.advance(0.15);
      const { score, cuts } = driver.status();
      driver.pointerUp(1);
      return { score, cuts, after: driver.status().score };
    };
    const { r } = driver.flyFruit(400, 0);
    return {
      held: hold(0),
      wobbly: hold(0.35),
      quick: touch(400, 0.1, "pointerUp"),
      long: touch(400, 0.6, "pointerUp"),
      cancelled: touch(400, 0.1, "pointerCancel"),
      hidden: touch(844 + r, 0, "pointerUp"),
    };
  });
  expect(scores).toEqual({
    held: { score: 1, cuts: 0, after: 1 },
    wobbly: { score: 1, cuts: 0, after: 1 },
    quick: 1,
    long: 1,
    cancelled: 0,
    hidden: 0,
  });
  expect(errors).toEqual([]);
});

test("five quick taps on the sun end the round with the whole show, and keep the level", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const tapSun = (times: number, gap: number) => {
      for (let i = 0; i < times; i++) {
        const { x, y } = driver.sun();
        driver.tap(x, y);
        driver.advance(gap);
      }
      return driver.status().phase;
    };
    driver.difficulty.level = 5;
    driver.pressPlay();
    driver.advance(0.2);
    // During the countdown, then with a giant fruit there.
    const slow = tapSun(7, 1.1);
    const four = tapSun(4, 0.2);
    driver.advance(1.1);
    driver.slashGiant([[-1.3, 0, 1.3, 0]]);
    const five = tapSun(5, 0.2);
    const { giant, countdown } = driver.status();
    const { level } = driver.difficulty;
    // The sun is back.
    const { shapes } = driver.waitForHome();
    driver.advance(4);
    driver.pressPlay();
    driver.advance(0.2);
    const again = driver.status();
    const early = tapSun(5, 0.2);
    return { slow, four, five, best: shapes.includes("dahlia"), giant, countdown, level, again: again.phase, fruits: again.fruits, early }; // prettier-ignore
  });
  expect(seen).toEqual({
    slow: "playing",
    four: "playing",
    five: "results",
    best: true,
    giant: false,
    countdown: 0,
    level: 5,
    again: "playing",
    fruits: 0,
    early: "results",
  });
  expect(errors).toEqual([]);
});

test("four quick taps on the sun bring the giant fruit, once a fifth can no longer come", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const tapSun = (times: number) => {
      for (let i = 0; i < times; i++) {
        const { x, y } = driver.sun();
        driver.tap(x, y);
        if (i < times - 1) driver.advance(0.2);
      }
    };
    const status = () => {
      const { phase, giant } = driver.status();
      return { phase, giant };
    };
    driver.difficulty.level = 5;
    driver.pressPlay();
    driver.advance(0.2);
    tapSun(3);
    driver.advance(1.1);
    const three = status();
    tapSun(4);
    driver.advance(0.9);
    const waiting = status();
    driver.advance(0.2);
    const four = status();
    const { countdown } = driver.status();
    // Cuts it, and goes to the results.
    driver.advance(1);
    const place = driver.giantPlace();
    if (place) driver.stroke(place.x - place.r * 1.3, place.y, place.x + place.r * 1.3, place.y);
    driver.pressExplosion();
    driver.advance(8);
    const end = status();
    const { level } = driver.difficulty;
    // A late fifth tap ends the round, and no giant fruit comes.
    driver.skipShow();
    driver.advance(1.5);
    driver.pressPlay();
    driver.advance(4);
    tapSun(4);
    driver.advance(0.9);
    tapSun(1);
    const five = status();
    driver.advance(1.5);
    return { three, waiting, four, countdown, end, level, five, after: status() };
  });
  const playing = { phase: "playing", giant: false };
  const results = { phase: "results", giant: false };
  expect(seen).toEqual({
    three: playing,
    waiting: playing,
    four: { phase: "playing", giant: true },
    countdown: 0,
    end: results,
    level: 5,
    five: results,
    after: results,
  });
  expect(errors).toEqual([]);
});

test("the settings work with the keyboard", async () => {
  const { page, errors } = await openGame(844, 390);
  await page.evaluate(() => {
    window.driver.advance(2);
    const { x, y } = window.driver.settingsIcon();
    window.driver.tap(x, y);
  });
  await page.keyboard.press("Tab");
  const focused = () => page.evaluate(() => document.activeElement?.ariaLabel);
  expect(await focused()).toBe("Difficulty");
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => localStorage.getItem("level"))).toBe("1");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  expect(await page.evaluate(() => localStorage.getItem("auto"))).toBe("0");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.driver.isPanelOpen())).toBe(false);
  expect(errors).toEqual([]);
});

test("a cancelled slash cuts nothing", async () => {
  const { page, errors } = await openGame(390, 844);
  const cuts = await page.evaluate(() => {
    const { driver } = window;
    return (["pointerUp", "pointerCancel"] as const).map((end) => {
      const { x, y, r } = driver.flyFruit(400, 0);
      driver.pointerDown(1, x - r * 1.3, y);
      for (let i = 1; i <= 10; i++) driver.pointerMove(1, x - r * 1.3 + i * r * 0.2, y);
      driver[end](1);
      return driver.status().cuts;
    });
  });
  expect(cuts).toEqual([1, 0]);
  expect(errors).toEqual([]);
});

test("a fruit that flies past a finger is only cut if the finger is fast enough", async () => {
  const { page, errors } = await openGame(390, 844);
  const cuts = await page.evaluate(() => {
    const { driver } = window;
    /** Waits just above a rising fruit, then moves as it arrives. Places are in fruit radii. */
    const pass = (place: (frame: number) => [x: number, y: number]) => {
      const { x, y, r } = driver.flyFruit(500, -300);
      const top = y - r * 1.4;
      const [startX, startY] = place(0);
      driver.pointerDown(1, x + startX * r, top + startY * r);
      driver.advance((r * 0.6) / 300);
      let cuts = 0;
      for (let i = 1; i <= 60; i++) {
        const [dx, dy] = place(i);
        driver.pointerMove(1, x + dx * r, top + dy * r);
        driver.advance(1 / 60);
        cuts = Math.max(cuts, driver.status().cuts);
      }
      driver.pointerUp(1);
      return cuts;
    };
    return {
      still: pass((i) => [i ? 0.08 : 0, 0]),
      shaking: pass((i) => [i % 2 ? 0.1 : -0.1, 0]),
      drifting: pass((i) => [i * 0.01, 0]),
      // 2 then 4 radii per second.
      slow: pass((i) => [i / 30 - 0.35, 0]),
      quick: pass((i) => [i / 15 - 0.7, 0]),
      // Towards the fruit.
      down: pass((i) => [0, i / 15]),
      across: pass((i) => [i * 0.15, 0]),
    };
  });
  expect(cuts).toEqual({
    still: 0,
    shaking: 0,
    drifting: 0,
    slow: 0,
    quick: 1,
    down: 1,
    across: 1,
  });
  expect(errors).toEqual([]);
});

test("a cut shows on a fruit exactly when lifting the finger would make it", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    /** Lifts the finger after each step of a slash, at this height in fruit radii. */
    const slash = (height: number) =>
      Array.from({ length: 24 }, (_, steps) => {
        const { x, y, r } = driver.flyFruit(400, 0);
        const at = (i: number) => [x + (i * 0.1 - 1.3) * r, y + height * r] as const;
        driver.pointerDown(1, ...at(0));
        for (let i = 1; i <= steps; i++) {
          driver.pointerMove(1, ...at(i));
          driver.advance(1 / 60);
        }
        const shown = driver.openCuts();
        driver.pointerUp(1);
        return { shown, cut: driver.status().cuts };
      });
    return { center: slash(0), side: slash(0.5), scratch: slash(0.9) };
  });
  for (const steps of Object.values(seen))
    for (const { shown, cut } of steps) expect(shown).toBe(cut);
  const total = (steps: { cut: number }[]) => steps.reduce((sum, { cut }) => sum + cut, 0);
  expect(total(seen.center)).toBeGreaterThan(5);
  expect(total(seen.center)).toBeLessThan(21);
  expect(total(seen.scratch)).toBe(0);
  expect(errors).toEqual([]);
});

test("the trail shows a finger that is fast enough to cut, and for half a second more", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const { r } = driver.flyFruit(-500, 0);
    let x = 20;
    driver.pointerDown(1, x, 300);
    /** Moves in the empty sky, in radii per second. Returns the frames where the trail shows. */
    const move = (speed: number, seconds: number) => {
      let shown = 0;
      for (let i = 0; i < Math.round(seconds * 60); i++) {
        driver.pointerMove(1, (x += (speed * r) / 60), 300);
        driver.advance(1 / 60);
        if (driver.trail() > 0) shown++;
      }
      return shown;
    };
    const slow = move(2, 0.5);
    const fast = move(5, 0.5);
    const around = [move(2, 0.3), move(4, 0.2), move(2, 0.3)];
    move(2, 0.6);
    return { slow, fast, around, after: move(2, 0.2) };
  });
  expect(seen.slow).toBe(0);
  expect(seen.fast).toBeGreaterThan(24);
  expect(seen.around).toEqual([18, 12, 18]);
  expect(seen.after).toBe(0);
  expect(errors).toEqual([]);
});

test("a cut that has started goes on with its trail, even slowly", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    /** Goes to the edge of a still fruit at this speed, then slowly through it. In radii per second. */
    const cross = (speed: number) => {
      const { x, y, r } = driver.flyFruit(400, 0);
      let at = -2;
      let [frames, shown] = [0, 0];
      const move = (by: number) => {
        at += by / 60;
        driver.pointerMove(1, x + at * r, y);
        driver.advance(1 / 60);
      };
      driver.pointerDown(1, x + at * r, y);
      while (at < -0.8) move(speed);
      while (at < 1) {
        move(1);
        frames++;
        if (driver.trail() > 0) shown++;
      }
      driver.pointerUp(1);
      return { hidden: frames - shown, shown, cuts: driver.status().cuts };
    };
    return { fast: cross(6), slow: cross(1) };
  });
  // Almost two seconds: much longer than a finger stays active by itself.
  expect(seen.fast).toMatchObject({ hidden: 0, cuts: 1 });
  expect(seen.slow).toMatchObject({ shown: 0, cuts: 0 });
  expect(errors).toEqual([]);
});

test("a fruit with a cut is cut, and never explodes like a touched one", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    /** From the center of a still fruit, this far in 3 frames, then waits. In fruit radii and seconds. */
    const flick = (distance: number, wait: number) => {
      const { x, y, r } = driver.flyFruit(400, 0);
      driver.pointerDown(1, x, y);
      driver.drag(x, y, x + distance * r, y, 3);
      driver.advance(wait);
      const open = driver.openCuts();
      const before = driver.status().score;
      driver.pointerUp(1);
      const { score, cuts } = driver.status();
      return { open, before, score, cuts };
    };
    return { quick: flick(0.4, 0), held: flick(0.4, 0.6), tremble: flick(0.1, 0) };
  });
  expect(seen).toEqual({
    quick: { open: 1, before: 0, score: 1, cuts: 1 },
    held: { open: 1, before: 0, score: 1, cuts: 1 },
    // Too short: a tap.
    tremble: { open: 0, before: 0, score: 1, cuts: 0 },
  });
  expect(errors).toEqual([]);
});

test("the trail shrinks to a dot while a finger rests in a cut, and disappears elsewhere", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    /** Slashes to this place, in radii from the center, then rests. */
    const rest = ({ x, y, r }: { x: number; y: number; r: number }, end: number) => {
      const start = -1.4;
      driver.pointerDown(1, x + start * r, y);
      driver.drag(x + start * r, y, x + end * r, y, 12);
      const moving = driver.trail();
      let least = moving;
      for (let i = 0; i < 120; i++) {
        driver.advance(1 / 60);
        least = Math.min(least, driver.trail());
      }
      return { moving, least };
    };
    const inside = rest(driver.flyFruit(400, 0), 0.3);
    driver.pointerUp(1);
    const { cuts } = driver.status();
    const outside = rest(driver.flyFruit(400, 0), 2);
    driver.pointerUp(1);
    driver.slashGiant([]);
    const giant = rest(driver.giantPlace()!, 0.3);
    driver.pointerUp(1);
    return { inside, cuts, outside, giant };
  });
  expect(seen.inside.moving).toBeGreaterThan(5);
  expect(seen.inside.least).toBe(1);
  expect(seen.cuts).toBe(1);
  expect(seen.outside.least).toBe(0);
  expect(seen.giant.moving).toBeGreaterThan(5);
  expect(seen.giant.least).toBe(1);
  expect(errors).toEqual([]);
});

test("a finger with a trail always cuts the fruit that it goes through, at any speed", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    /** Crosses the way of a fruit. Speeds are in radii per second. */
    const cross = (speed: number, rising: number, height: number, startsFast: boolean) => {
      const { r } = driver.flyFruit(-500, 0);
      const { x, y } = driver.flyFruit(400, -rising * r);
      // They meet at the center of the fruit, or at this height.
      const meeting = 1.6 / speed;
      const line = 400 - rising * r * meeting + height * r;
      let at = -1.6;
      let lit = false;
      driver.pointerDown(1, x + (at - (startsFast ? 1 : 0)) * r, line);
      if (startsFast) driver.pointerMove(1, x + at * r, line);
      for (let time = 1 / 60; at < 1.6; time += 1 / 60) {
        at += speed / 60;
        driver.pointerMove(1, x + at * r, line);
        driver.advance(1 / 60);
        const { score } = driver.status();
        const distance = Math.hypot(at * r, line - (y - rising * r * time));
        if (!score && distance < r * 0.6 && driver.trail() > 0) lit = true;
      }
      driver.pointerUp(1);
      return { lit, cut: driver.status().cuts + driver.status().score > 0 };
    };
    const results = [];
    for (const speed of [1, 2, 2.6, 2.9, 3, 3.1, 3.3, 3.6, 4, 5, 7, 10])
      for (const rising of [0, 2, 5])
        for (const height of [-0.4, 0, 0.4])
          for (const startsFast of [false, true])
            results.push({ speed, rising, height, startsFast, ...cross(speed, rising, height, startsFast) }); // prettier-ignore
    return results;
  });
  expect(seen.filter(({ lit, cut }) => lit && !cut)).toEqual([]);
  // Both happen, and a finger that was never fast does nothing.
  expect(seen.filter(({ lit }) => lit).length).toBeGreaterThan(60);
  const slow = seen.filter(({ speed, startsFast }) => speed <= 2 && !startsFast);
  expect(slow.filter(({ lit, cut }) => lit || cut)).toEqual([]);
  expect(errors).toEqual([]);
});

test("a finger that rests in a fruit is no longer active once another finger breaks it", async () => {
  const { page, errors } = await openGame(390, 844);
  const seen = await page.evaluate(() => {
    const { driver } = window;
    const { x, y, r } = driver.flyFruit(400, 0);
    driver.pointerDown(1, x - r * 1.4, y);
    driver.drag(x - r * 1.4, y, x, y, 8);
    driver.advance(1);
    const resting = driver.trail();
    driver.pointerDown(3, x, y);
    driver.pointerUp(3);
    const { score } = driver.status();
    driver.advance(0.6);
    return { resting, score, after: driver.trail() };
  });
  expect(seen).toEqual({ resting: 1, score: 1, after: 0 });
  expect(errors).toEqual([]);
});

test("a fast slash swishes, however many moves come between two frames", async () => {
  const { page, errors } = await openGame(390, 844);
  const swishes = await page.evaluate(() => {
    const { driver } = window;
    driver.advance(1);
    /** A finger that goes this far on each frame, in this many moves. */
    const slash = (distance: number, moves: number) => {
      driver.flyFruit(-500, 0);
      const before = driver.swishes();
      driver.pointerDown(1, 20, 300);
      for (let i = 1; i <= 8 * moves; i++) {
        driver.pointerMove(1, 20 + (i * distance) / moves, 300);
        if (i % moves === 0) driver.advance(1 / 60);
      }
      driver.pointerUp(1);
      driver.advance(0.5);
      return driver.swishes() - before;
    };
    return { few: slash(40, 1) > 0, many: slash(40, 8) > 0, slow: slash(8, 1) > 0 };
  });
  expect(swishes).toEqual({ few: true, many: true, slow: false });
  expect(errors).toEqual([]);
});

test("a mouse shows a hand over the words of the title", async () => {
  const { page, errors } = await openGame(390, 844);
  const [f] = await landedLetters(page);
  await page.mouse.move(f.x, f.y);
  expect(await page.evaluate(() => window.driver.cursor())).toBe("pointer");
  await page.mouse.move(20, 700);
  expect(await page.evaluate(() => window.driver.cursor())).toBe("default");
  expect(errors).toEqual([]);
});

test("no recording is almost silent", async () => {
  const { page } = await openGame(390, 844);
  const names = readdirSync("src/assets/sounds");
  const quiet = await page.evaluate(async (names) => {
    const audio = new OfflineAudioContext(1, 1, 44100);
    const peaks = await Promise.all(
      names.map(async (name) => {
        const response = await fetch(`/src/assets/sounds/${name}`);
        const samples = (await audio.decodeAudioData(await response.arrayBuffer())).getChannelData(
          0,
        );
        return {
          name,
          peak: samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0),
        };
      }),
    );
    return peaks.filter(({ peak }) => peak < 0.2);
  }, names);
  expect(quiet).toEqual([]);
});

test("the music plays on the first screen after a touch, and stops when a round starts", async () => {
  const { page, errors } = await openGame(390, 844);
  await waitForSounds(page);
  await startMusic(page);
  const status = await page.evaluate(() => {
    window.driver.pressPlay();
    window.driver.advance(0.3);
    return { ...window.driver.status(), ...window.driver.audioStatus() };
  });
  expect(status).toMatchObject({ phase: "playing", music: false });
  expect(errors).toEqual([]);
});

test("after a round, the music waits for the first screen", async () => {
  const { page, errors } = await openGame(390, 844);
  await waitForSounds(page);
  await startMusic(page);
  const music = await page.evaluate(() => {
    const { driver } = window;
    driver.showResults(40, 40);
    driver.advance(43.5);
    const night = driver.audioStatus().music;
    driver.advance(1.5);
    return { night, day: driver.audioStatus().music };
  });
  expect(music).toEqual({ night: false, day: true });
  expect(errors).toEqual([]);
});

test("the music loops without a gap", async () => {
  const { page } = await openGame(390, 844);
  await waitForSounds(page);
  await startMusic(page);
  expect(await page.evaluate(() => window.driver.loopLikeness())).toBeGreaterThan(0.95);
});

test("nothing is too large or overlaps, on almost square screens too", async () => {
  const sizes = [[390, 844], [844, 390], [768, 1024], [800, 900], [819, 820], [820, 820], [900, 820], [1024, 768]]; // prettier-ignore
  await Promise.all(
    sizes.map(async ([width, height]) => {
      const { page } = await openGame(width, height);
      const { icon, skip, home, giant, explosion } = await page.evaluate(() => {
        const { driver } = window;
        const [icon, home] = [driver.settingsIcon(), driver.playButton()];
        driver.slashGiant([]);
        const [giant, explosion] = [driver.giantPlace(), driver.explosionButton()];
        driver.showResults(20, 24);
        const skip = driver.skipPlace();
        return { icon, skip, home, giant, explosion };
      });
      const label = `${width}x${height}`;
      if (!giant || !explosion) throw new Error(`No giant fruit on ${label}`);
      const side = Math.min(width, height);
      // Buttons take a larger share of a phone.
      const [small, large] = side < 500 ? [0.09, 0.21] : [0.06, 0.15];
      expect(icon.r / side, label).toBeLessThan(small);
      for (const button of [home, explosion]) expect(button.r / side, label).toBeLessThan(large);
      // The arrow is not where the play button will be.
      expect(Math.hypot(skip.x - home.x, skip.y - home.y), label).toBeGreaterThan(
        (skip.r + home.r) * 1.12,
      );
      const distance = Math.hypot(giant.x - explosion.x, giant.y - explosion.y);
      expect(distance, label).toBeGreaterThan(giant.r + explosion.r);
      await page.close();
    }),
  );
});

test("the title stays in proportion with the play button on any screen", async () => {
  const sizes = [[360, 800], [768, 1024], [800, 820], [1024, 768], [1280, 800], [1920, 1080], [1400, 600]]; // prettier-ignore
  await Promise.all(
    sizes.map(async ([width, height]) => {
      const { page } = await openGame(width, height);
      const { letters, button } = await page.evaluate(() => ({
        letters: window.driver.titleLetters(),
        button: window.driver.playButton(),
      }));
      const label = `${width}x${height}`;
      expect((letters[0].r * 2) / button.r, label).toBeGreaterThan(0.9);
      for (const { x, y, r } of letters) {
        expect(Math.min(x, width - x, y, height - y), label).toBeGreaterThan(r);
        expect(Math.hypot(x - button.x, y - button.y), label).toBeGreaterThan(r + button.r * 1.1);
      }
      await page.close();
    }),
  );
});
