import type { Browser, Page } from "playwright";
import { type ViteDevServer, createServer } from "vite-plus";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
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

async function openGame(width: number, height: number): Promise<{ page: Page; errors: string[] }> {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = watchErrors(page);
  // Time only moves through the driver.
  await page.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await page.goto(url);
  await page.addScriptTag({ type: "module", url: "/tests/driver.ts" });
  await page.waitForFunction(() => window.driver?.audioStatus().loaded > 0);
  return { page, errors };
}

describe.concurrent.each([
  ["portrait", 390, 844],
  ["landscape", 844, 390],
] as const)("in %s", (name, width, height) => {
  it("loads its sounds and counts down before the first fruit", async () => {
    const { page, errors } = await openGame(width, height);
    await page.waitForFunction(() => {
      const { loaded, expected } = window.driver.audioStatus();
      return loaded === expected;
    });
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

  it("plays a full round, even when the screen rotates", async () => {
    const { page, errors } = await openGame(width, height);
    const result = await page.evaluate(() => window.driver.playRound(4, 0.55));
    expect(result.score).toBeGreaterThanOrEqual(30);
    const phase = await page.evaluate(() => {
      window.driver.advance(5);
      return window.driver.status().phase;
    });
    expect(phase).toBe("results");
    await page.screenshot({ path: `screenshots/results-${name}.png` });

    await page.evaluate(() => window.driver.slashGiant([[-1.3, 0, 1.3, 0]]));
    await page.setViewportSize({ width: height, height: width });
    await page.waitForFunction((w) => window.innerWidth === w, height);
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
