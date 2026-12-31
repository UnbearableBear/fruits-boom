/* How large things are, and how thick their lines. */

/** The largest size that fits: a share of the width of the screen, and a share of its height. */
export type Fit = readonly [width: number, height: number];
export interface ScreenSize {
  portrait: Fit;
  landscape: Fit;
}

/** Radius of the round controls. */
export const controlSize = {
  /** The play button of the first screen, in proportion with the title. */
  hero: { narrow: [0.2, 0.105], wide: [0.095, 0.19] },
  large: { portrait: [0.16, 0.085], landscape: [0.1, 0.17] },
  /** For grown-ups. */
  small: { portrait: [0.075, 0.042], landscape: [0.042, 0.088] },
} as const;

/** Of the letters. */
export const titleSize = { narrow: [0.25, 0.142], wide: [0.095, 0.19] } as const;

/** Radius of the giant fruit, and of the sun and the moon. */
export const giantSize: ScreenSize = { portrait: [0.35, 0.22], landscape: [0.25, 0.36] };
export const skySize: ScreenSize = { portrait: [0.095, 0.065], landscape: [0.075, 0.105] };

/** Height of the glass, and radius of the rainbow. */
export const glassSize: ScreenSize = { portrait: [0.85, 0.33], landscape: [Infinity, 0.41] };
export const rainbowSize: ScreenSize = { portrait: [0.74, Infinity], landscape: [0.46, 0.98] };

/** Width of the settings panel. */
export const panelSize: ScreenSize = { portrait: [0.92, 0.75], landscape: [0.74, 1.55] };

/** Text, as shares of the height of the panel, then of the screen for the countdown. */
export const textSize = { label: 0.078, number: 0.27, countdown: 0.66 };

/** Outlines of large text, as shares of its size: dark, then light around it. */
export const textOutline = { inner: 0.1, outer: 0.24 };

/** Rounded corners, as shares of the height. */
export const corner = { panel: 0.13, control: 0.26 };

/** Lines of the controls and symbols, as shares of their size. */
export const stroke = { hairline: 0.05, thin: 0.1, bold: 0.18, heavy: 0.27 };

/** Lines of the pictures, which are all drawn in the same units: a radius of about 100 for a fruit. */
export const pen = { fine: 3, medium: 5, bold: 6.5, thick: 15 };

/** Stars and hearts: their size in fruit radii, and their life in seconds. Each one is between the two. */
export const confettiSize = {
  small: [0.2, 0.35],
  medium: [0.3, 0.5],
  large: [0.35, 0.6],
} as const;
export const confettiLife = { short: [0.5, 0.9], medium: [0.9, 1.5], long: [1.2, 2] } as const;
