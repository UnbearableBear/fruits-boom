import type { Fit, ScreenSize } from "../design/sizes.ts";
import { context2d } from "../lib/canvas.ts";

const element = document.querySelector<HTMLCanvasElement>("#game");
if (!element) throw new Error("Missing #game canvas");

export const canvas = element;
export const g = context2d(canvas, { alpha: false });

/**
 * Screen metrics, updated on resize.
 * W, H: screen size, for positions. S: drawing scale (= H in landscape), for sizes and particle speeds.
 * D: canvas pixels per CSS pixel. R: base fruit radius.
 */
export const view = { W: 0, H: 0, S: 0, D: 1, R: 60 };

/** An almost square window can be portrait too: limit sizes by both W and H. */
export function isPortrait(): boolean {
  return view.H > view.W;
}

/** Is there room for the name of the game on one line? */
export function isWide(): boolean {
  return view.W > view.H * 1.7;
}

/** The largest size that fits in the screen. */
export function fit([width, height]: Fit): number {
  return Math.min(view.W * width, view.H * height);
}

export function fitScreen({ portrait, landscape }: ScreenSize): number {
  return fit(isPortrait() ? portrait : landscape);
}

/** Computers get their full resolution, up to 4K. Phones and tablets are capped so that they stay smooth. */
function maxPixels(): number {
  return window.matchMedia("(pointer: fine)").matches ? 8_300_000 : 1_700_000;
}

/** Resizes the canvas to the window. Returns the scale change, or null if nothing changed. */
export function fitToWindow(): { kx: number; ky: number } | null {
  const width = window.innerWidth;
  const height = window.innerHeight;
  if (!width || !height || (width === view.W && height === view.H)) return null;
  const kx = view.W ? width / view.W : 1;
  const ky = view.H ? height / view.H : 1;
  view.W = width;
  view.H = height;
  view.S = Math.min(height, width * 1.15);
  view.D = Math.min(window.devicePixelRatio || 1, Math.sqrt(maxPixels() / (width * height)));
  canvas.width = Math.round(width * view.D);
  canvas.height = Math.round(height * view.D);
  view.R = isPortrait() ? width * 0.142 : Math.min(height * 0.165, width * 0.13);
  return { kx, ky };
}
