import { alpha } from "../lib/color.ts";
import {
  brown,
  blue,
  cream,
  earth,
  green,
  indigo,
  lime,
  orange,
  pink,
  red,
  violet,
  white,
  yellow,
} from "./palette.ts";

/* The colors of everything else that is drawn: the title, the faces, the light and the fireworks. */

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

export const turtleColors = { skin: green[300], shell: green[500], spots: green[200] };
export const rabbitColors = { fur: violet[100], ear: violet[300], tail: cream[50], nose: red[200] };

/** The light that comes out of the cuts. */
export const lightColors = { edge: yellow[200], core: cream[50] };

/** The symbol of the explosion button, from the outside to the center. */
export const EXPLOSION_COLORS = [red[500], orange[400], yellow[400], cream[50]];

/** Two for each firework. */
export const FIREWORKS = [
  [red[400], yellow[200]],
  [orange[300], yellow[200]],
  [pink[300], pink[200]],
  [green[400], green[100]],
  [blue[200], cream[50]],
  [indigo[300], pink[200]],
  [violet[400], yellow[200]],
];

/** Of the flowers drawn in the sky: the stem, the heart, then the petals from the outside. */
export const prizeColors = {
  daisy: [green[500], yellow[200], violet[50]],
  cosmos: [green[300], yellow[400], pink[300], pink[200]],
  heart: [red[400], pink[200]],
  dahlia: [green[300], yellow[400], red[400], orange[300], yellow[200], blue[200]],
};

export const fireworkColors = {
  gold: [orange[200], yellow[200]],
  /** Around the sun. */
  day: [orange[400], yellow[400]],
  /** All are mixed with this one, to shine in the night. */
  light: white,
  /** Of the sparks. */
  head: cream[50],
  rocket: yellow[200],
  ember: yellow[100],
  flash: alpha(yellow[100], 0.7),
  flashEnd: alpha(yellow[100], 0),
};
