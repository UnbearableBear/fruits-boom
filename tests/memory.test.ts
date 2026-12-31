import type { Browser, Page } from "playwright";
import { type ViteDevServer, createServer } from "vite-plus";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

import { launchChrome } from "./browser.ts";

/* Firefox stays slow for good after too many large images: each one has to be freed, not only forgotten. */

let server: ViteDevServer;
let browser: Browser;

beforeAll(async () => {
  server = await createServer({ server: { port: 0 }, logLevel: "error" });
  await server.listen();
  browser = await launchChrome();
});
afterAll(async () => {
  await browser?.close();
  await server?.close();
});

async function openGame(): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  await page.addInitScript(() => {
    // Time only moves through the driver.
    window.requestAnimationFrame = () => 0;
    const all: HTMLCanvasElement[] = [];
    const create = document.createElement.bind(document);
    document.createElement = ((name: string) => {
      const element = create(name);
      if (element instanceof HTMLCanvasElement) all.push(element);
      return element;
    }) as typeof document.createElement;
    window.megapixels = () => all.reduce((sum, c) => sum + c.width * c.height, 0) / 1e6;
  });
  await page.goto(server.resolvedUrls?.local[0] ?? "");
  await page.addScriptTag({ type: "module", url: "/tests/driver.ts" });
  await page.waitForFunction(() => window.driver, undefined, { polling: 100 });
  return page;
}

test("images are freed when the size of the screen changes", async () => {
  const page = await openGame();
  const sizes: number[] = [];
  for (let i = 0; i < 4; i++) {
    for (const width of [900, 800]) {
      await page.setViewportSize({ width, height: 500 });
      await page.waitForFunction(
        (w) => document.querySelector("canvas")!.width === w,
        width * (await page.evaluate(() => devicePixelRatio)),
        { polling: 50 },
      );
    }
    sizes.push(await page.evaluate(() => (window.driver.advance(0.1), window.megapixels())));
  }
  expect(sizes[3] - sizes[0]).toBeLessThan(0.5);
});

test("giant fruits are freed after each round", async () => {
  const page = await openGame();
  const [once, twice] = await page.evaluate(() => {
    const { driver } = window;
    // All the giant fruits, twice: they share a few small images, like their faces.
    return [1, 2].map(() => {
      for (let i = 0; i < 7; i++) {
        driver.slashGiant([[-1.3, 0, 1.3, 0]]);
        driver.pressExplosion();
        driver.advance(8);
      }
      return window.megapixels();
    });
  });
  expect(twice - once).toBeLessThan(1);
});

declare global {
  interface Window {
    /** Of all the images that are not freed. */
    megapixels: () => number;
  }
}
