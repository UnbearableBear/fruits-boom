import { mkdirSync } from "node:fs";

import { type Browser, type Page, chromium } from "playwright";

mkdirSync("screenshots", { recursive: true });

/** Uses the installed Google Chrome, so there is no browser to download. */
export function launchChrome(): Promise<Browser> {
  return chromium.launch({ channel: "chrome" });
}

/** Collects the errors of a page, to check that there are none. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}
