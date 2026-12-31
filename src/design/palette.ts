/*
 * The primitive colors: every color of the game is one of these, and none is written anywhere else. Only `src/design/`
 * may import them. The rest of the code uses names that tell what a color is for: see `tokens.ts` and the colors of
 * the pictures. In each scale, a higher number is darker.
 */

export const white = "#ffffff";

export const cream = { 50: "#fffaf0", 100: "#fdf3df", 200: "#e4dccd" };

export const red = {
  100: "#fcd6da",
  200: "#f7a3ae",
  300: "#f28b8b",
  400: "#f0788a",
  500: "#ee5f55",
  600: "#d9687a",
  700: "#b2525f",
};

export const pink = { 200: "#ffb8cb", 300: "#ea8aa8" };

export const clay = { 100: "#f3bfa9", 300: "#e99a86", 400: "#d98775" };

export const orange = {
  100: "#fcc795",
  200: "#f9b36f",
  300: "#f9a662",
  400: "#fb9a3c",
  600: "#c47d3c",
  700: "#aa5a14",
};

export const yellow = {
  100: "#fdf0c4",
  200: "#ffe9a8",
  250: "#fbe98a",
  300: "#f9dd88",
  400: "#ffd35c",
  500: "#f6c86c",
  600: "#e8c455",
  700: "#c4a149",
};

export const lime = {
  200: "#e3edae",
  300: "#cfdf8c",
  400: "#b5db8c",
  500: "#9db663",
  600: "#8d9c51",
  800: "#5f5c33",
};

export const green = {
  100: "#bdeec9",
  200: "#a5e2b3",
  300: "#8fd3a0",
  400: "#74c48b",
  500: "#66b37c",
  600: "#4a9463",
};

/** Softer greens, for the landscape: the fruits have to stand out. */
export const moss = { 200: "#b5dba0", 300: "#9ccfa2", 400: "#83bb7a" };

export const blue = { 50: "#cfeaf3", 100: "#a9d9f0", 200: "#86c5e8" };

export const indigo = {
  50: "#c9d3ea",
  100: "#c3cefa",
  200: "#a5b3ec",
  300: "#8c9ee0",
  500: "#6070b8",
  600: "#5a5c9e",
};

export const violet = {
  50: "#e6dcf0",
  100: "#d8c9ee",
  200: "#c3b0e2",
  300: "#c5a0dc",
  400: "#ad95e0",
  500: "#948da6",
  600: "#6d60ad",
  800: "#4a4066",
  900: "#322c50",
};

/** Colors under the moon. */
export const dusk = {
  100: "#c9b3c4",
  200: "#d5a3c6",
  300: "#b59fb8",
  350: "#a090c8",
  400: "#8f7fb8",
  500: "#7f86b0",
  600: "#a4708c",
  700: "#935f80",
  800: "#6e6080",
};
export const mist = { 200: "#b9d9cf", 400: "#7393a0", 500: "#6d86a0", 600: "#567088" };

export const brown = {
  100: "#f5dbb2",
  300: "#bb9a78",
  400: "#a87850",
  500: "#80654d",
  600: "#6d3f58",
  700: "#5d4a33",
  900: "#241a26",
};

export const earth = { 300: "#b09868", 400: "#94794f" };

/** Bright colors, only for the fireworks: they are thin lines on a light sky. */
export const vivid = {
  red: "#ef5777",
  pink: "#ff7aa2",
  magenta: "#f78fd0",
  orange: "#ff8c42",
  gold: "#ffc857",
  amber: "#e9a820",
  lime: "#c6e86b",
  green: "#2fae6d",
  sky: "#9be7ff",
  blue: "#2f9be0",
  indigo: "#6a6fe8",
  purple: "#b257d6",
};
