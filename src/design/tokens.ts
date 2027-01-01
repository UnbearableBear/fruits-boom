import { alpha } from "../lib/color.ts";
import { blue, cream, green, indigo, orange, pink, red, violet, white, yellow } from "./palette.ts";

/* What each color is for. This is what the interface is made of. */

export const color = {
  /** Text, outlines and symbols. */
  ink: violet[800],
  inkMuted: violet[500],
  /** On a colored background. */
  onAccent: white,

  /** Panels, the base of the buttons, and outlines that detach things from the landscape. */
  surface: cream[50],
  /** The side of a surface, or an empty track. */
  surfaceSunken: cream[200],
  /** What can be filled in. */
  field: white,
  shadow: alpha(violet[800], 0.3),
  overlay: violet[900],

  /** Checked, or done. */
  positive: green[300],
};

/** A thick button: its face from top to bottom, when up and when down, and its side. */
export interface ButtonColors {
  up: [string, string];
  down: [string, string];
  side: string;
}

export const playColors: ButtonColors = {
  up: [green[200], green[400]],
  down: [green[300], green[500]],
  side: green[600],
};

export const skipColors: ButtonColors = {
  up: [orange[100], orange[300]],
  down: [orange[200], orange[400]],
  side: orange[600],
};

export const explosionColors: ButtonColors = {
  up: [indigo[100], indigo[300]],
  down: [indigo[200], indigo[300]],
  side: indigo[500],
};

/** From the easiest to the hardest. Also the last three seconds of the countdown. */
export const levelColors = {
  easy: green[300],
  medium: yellow[300],
  hard: orange[200],
  hardest: red[300],
};

export const RAINBOW = [
  red[300],
  orange[200],
  yellow[300],
  green[300],
  blue[200],
  indigo[300],
  violet[300],
];

/** Stars and hearts. */
export const CONFETTI = [...RAINBOW, cream[50], pink[200], yellow[100]];
/** The stars that come out of the light. They are confetti too. */
export const SPARKLES = [yellow[300], cream[50], yellow[100]];
