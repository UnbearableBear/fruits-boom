import { alpha } from "../lib/color.ts";
import { brown, cream, green, lime, orange, red, violet, white, yellow } from "./palette.ts";

/* The colors of the fruits. `skin`, `outline` and `juice` are for all of them. */

export const fruitColors = {
  watermelon: {
    outline: green[600],
    skin: green[300],
    juice: red[300],
    stripe: green[500],
    rind: cream[50],
    flesh: red[300],
    heart: red[200],
    seed: brown[600],
  },
  orange: {
    outline: orange[600],
    skin: orange[200],
    juice: orange[200],
    pores: alpha(orange[700], 0.28),
    segment: orange[200],
    pith: cream[100],
  },
  apple: {
    outline: red[700],
    skin: red[300],
    juice: yellow[100],
    flesh: cream[100],
    core: brown[100],
    seed: brown[500],
  },
  strawberry: {
    outline: red[700],
    skin: red[400],
    juice: red[400],
    seed: yellow[200],
    flesh: red[200],
    heart: red[100],
    core: white,
  },
  banana: {
    outline: yellow[700],
    skin: yellow[300],
    juice: yellow[200],
    ridge: alpha(yellow[700], 0.6),
    tip: brown[400],
    flesh: cream[50],
    seed: yellow[600],
  },
  pineapple: {
    outline: orange[600],
    skin: yellow[500],
    juice: yellow[300],
    scales: alpha(orange[700], 0.45),
    leaf: green[300],
    leafDark: green[400],
    flesh: yellow[300],
    core: yellow[100],
    fibers: yellow[500],
  },
  kiwi: {
    outline: brown[500],
    skin: brown[300],
    juice: lime[400],
    hair: alpha(brown[500], 0.45),
    flesh: lime[400],
    heart: lime[300],
    core: cream[50],
    seed: brown[700],
  },
  pear: {
    outline: lime[600],
    skin: lime[300],
    juice: lime[200],
    spots: alpha(lime[600], 0.55),
    flesh: cream[50],
    core: brown[100],
    seed: brown[500],
  },
  lemon: {
    outline: yellow[700],
    skin: yellow[250],
    juice: yellow[250],
    pores: alpha(yellow[700], 0.4),
    segment: yellow[250],
    pith: cream[50],
  },
  plum: {
    outline: violet[600],
    skin: violet[400],
    juice: violet[300],
    crease: alpha(violet[600], 0.45),
    flesh: yellow[500],
    heart: brown[100],
    stone: brown[400],
    stoneLight: brown[300],
  },
};

/** Parts that several fruits have. */
export const plantColors = {
  leaf: green[300],
  leafOutline: green[600],
  leafBase: green[500],
  stem: brown[300],
  stemOutline: brown[500],
};

export const fruitLight = {
  shade: alpha(violet[600], 0.15),
  shine: alpha(white, 0.2),
  segmentShine: alpha(white, 0.45),
  /** Mixed with the skin, for the cheeks. */
  cheeks: cream[50],
};

export const rottenColors = {
  outline: lime[800],
  juice: lime[800],
  skin: alpha(lime[600], 0.74),
  mold: alpha(brown[700], 0.75),
  moldLight: alpha(lime[200], 0.8),
  stink: alpha(lime[500], 0.36),
  fumes: lime[500],
};
