import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Browser } from "playwright";
import { type PreviewServer, preview } from "vite-plus";
import { afterAll, beforeAll, expect, it } from "vite-plus/test";
import { launchChrome, watchErrors } from "./browser.ts";

/* Checks the built game: install, sound, Back button and offline mode. */

const outDir = mkdtempSync(join(tmpdir(), "fruits-boum-"));
let server: PreviewServer;
let browser: Browser;

beforeAll(async () => {
  // The real command, without the NODE_ENV=test of the test runner.
  execFileSync("node_modules/.bin/vp", ["build", "--outDir", outDir, "--emptyOutDir"], {
    env: { ...process.env, NODE_ENV: "production" },
  });
  server = await preview({ build: { outDir }, preview: { port: 0 }, logLevel: "error" });
  browser = await launchChrome();
});
afterAll(async () => {
  await browser?.close();
  rmSync(outDir, { recursive: true, force: true });
});

it("works as an installed, offline app", async () => {
  const url = server.resolvedUrls?.local[0] ?? "";
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    const contexts: AudioContext[] = [];
    Object.assign(window, { fullscreenRequests: 0 });
    Element.prototype.requestFullscreen = async () => {
      (window as unknown as { fullscreenRequests: number }).fullscreenRequests++;
    };
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor() {
        super();
        contexts.push(this);
      }
    };
    Object.assign(window, { contexts });
  });
  const audioState = () =>
    page.evaluate(() => (window as unknown as { contexts: AudioContext[] }).contexts[0]?.state);

  await page.goto(url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const session = await context.newCDPSession(page);
  const manifest = await session.send("Page.getAppManifest");
  expect(manifest.url).toMatch(/manifest\.webmanifest$/);
  expect(manifest.errors).toEqual([]);

  // The play button is in the middle of the home screen.
  await page.waitForTimeout(1000);
  await page.touchscreen.tap(195, 422);
  await expect.poll(() => page.evaluate(() => history.state?.playing)).toBe(true);
  await expect.poll(audioState).toBe("running");
  // Asked by the tap on the button itself, not by a later touch in the middle of the round.
  const requests = () =>
    page.evaluate(() => (window as unknown as { fullscreenRequests: number }).fullscreenRequests);
  expect(await requests()).toBe(1);
  await page.screenshot({ path: "screenshots/production.png" });

  await page.evaluate(() => history.back());
  await expect.poll(() => page.evaluate(() => history.state?.playing)).toBe(true);
  expect(page.url()).toBe(url);

  // Really stop the server: Chrome keeps connections open, which would block close().
  const stopped = server.close();
  if ("closeAllConnections" in server.httpServer) server.httpServer.closeAllConnections();
  await stopped;
  await page.reload();
  await page.waitForTimeout(1000);
  await page.touchscreen.tap(195, 422);
  await expect.poll(() => page.evaluate(() => document.fonts.check("40px Lilita"))).toBe(true);
  await expect.poll(audioState).toBe("running");
  await page.screenshot({ path: "screenshots/offline.png" });
  expect(errors).toEqual([]);
});
