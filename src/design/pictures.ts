import { alpha } from "../lib/color.ts";
import {
  brown,
  blue,
  cream,
  earth,
  green,
  lime,
  orange,
  pink,
  red,
  violet,
  vivid,
  white,
  yellow,
} from "./palette.ts";

/* The colors of everything else that is drawn: the title, the faces, the glass, the light and the fireworks. */

/** Of each letter, then of its outline. */
export const LETTER_COLORS = [
  [pink[200], pink[300]],
  [orange[100], orange[300]],
  [yellow[200], yellow[600]],
  [green[100], green[400]],
  [blue[100], blue[200]],
  [violet[100], violet[400]],
];

export const titleColors = {
  border: white,
  /** Of each word, when it opens. */
  juices: [pink[300], orange[400]],
};

export const faceColors = {
  eye: white,
  mouth: brown[600],
  tongue: red[300],
  sickEye: yellow[100],
  eyelid: lime[800],
  drool: lime[500],
  fly: brown[900],
  wing: alpha(white, 0.85),
};

export const mudColors = {
  outline: brown[700],
  mud: earth[400],
  light: alpha(earth[300], 0.85),
  dark: alpha(brown[700], 0.6),
  shine: alpha(cream[100], 0.6),
};

/** From the bottom to the top of the glass. */
export const GLASS_JUICE = [red[400], orange[300], yellow[400]];
export const GLASS_SURFACE = [red[200], orange[100], yellow[200]];

export const glassColors = {
  back: alpha(white, 0.3),
  foot: alpha(white, 0.45),
  edge: alpha(white, 0.95),
  shine: alpha(white, 0.55),
  bubble: alpha(white, 0.4),
};

export const parasolColors = {
  stick: brown[400],
  outline: red[600],
  stripes: [red[300], yellow[100]],
};

export const turtleColors = { skin: green[300], shell: green[500], spots: green[200] };
export const rabbitColors = { fur: violet[100], ear: violet[300], tail: cream[50], nose: red[200] };

/** The light that comes out of the cuts. */
export const lightColors = { edge: yellow[200], core: cream[50] };

/** The symbol of the explosion button, from the outside to the center. */
export const EXPLOSION_COLORS = [red[500], orange[400], yellow[400], cream[50]];

/** Two for each firework: at the start of the trails, and at their heads. */
export const FIREWORKS = [
  [vivid.red, vivid.gold],
  [vivid.orange, yellow[300]],
  [vivid.amber, vivid.pink],
  [vivid.green, vivid.lime],
  [vivid.blue, vivid.sky],
  [vivid.indigo, vivid.magenta],
  [vivid.purple, vivid.gold],
];

export const fireworkColors = {
  willow: [vivid.amber, yellow[200]],
  /** At night, fireworks are lighter: their colors are mixed with this one. */
  night: white,
  headNight: cream[50],
  rocket: vivid.amber,
  rocketNight: yellow[200],
  ember: vivid.gold,
  emberNight: yellow[100],
  flash: alpha(yellow[100], 0.7),
  flashEnd: alpha(yellow[100], 0),
};
