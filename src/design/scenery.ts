import { alpha } from "../lib/color.ts";
import {
  blue,
  brown,
  clay,
  cream,
  dusk,
  indigo,
  mist,
  moss,
  red,
  violet,
  yellow,
  pink,
} from "./palette.ts";

/* The colors of the landscape, by day and by night. */

export interface TreeColors {
  dark: string;
  light: string;
  trunk: string;
}

export interface SceneryColors {
  sky: string[];
  farHill: string;
  nearHill: string;
  greenTree: TreeColors;
  mauveTree: TreeColors;
  meadow: string;
  fence: string;
  grass: string;
  blade: string;
  petals: string[];
  flowerCenter: string;
  house: Record<"wall" | "shade" | "roof" | "roofShade" | "door" | "glass" | "frame", string>;
}

export const DAY: SceneryColors = {
  sky: [blue[100], blue[50], cream[100]],
  farHill: indigo[50],
  nearHill: mist[200],
  greenTree: { dark: moss[300], light: moss[200], trunk: brown[300] },
  mauveTree: { dark: violet[200], light: violet[100], trunk: brown[300] },
  meadow: moss[200],
  fence: cream[50],
  grass: moss[300],
  blade: moss[400],
  petals: [cream[50], pink[200]],
  flowerCenter: yellow[500],
  house: {
    wall: cream[100],
    shade: brown[100],
    roof: clay[300],
    roofShade: clay[400],
    door: blue[200],
    glass: blue[100],
    frame: cream[50],
  },
};

export const NIGHT: SceneryColors = {
  sky: [indigo[600], dusk[400], clay[100]],
  farHill: dusk[400],
  nearHill: dusk[500],
  greenTree: { dark: mist[500], light: mist[400], trunk: dusk[800] },
  mauveTree: { dark: dusk[400], light: dusk[350], trunk: dusk[800] },
  meadow: mist[400],
  fence: violet[50],
  grass: mist[500],
  blade: mist[600],
  petals: [violet[50], dusk[200]],
  flowerCenter: brown[100],
  house: {
    wall: dusk[100],
    shade: dusk[300],
    roof: dusk[600],
    roofShade: dusk[700],
    door: indigo[500],
    glass: yellow[200],
    frame: cream[50],
  },
};

export const skyColors = {
  cloud: cream[50],
  star: cream[100],
  sun: yellow[300],
  sunHalo: alpha(yellow[100], 0.5),
  sunHaloInner: alpha(yellow[200], 0.65),
  sunInk: brown[500],
  moon: cream[100],
  moonShade: violet[100],
  crater: violet[50],
  moonInk: dusk[800],
  halo: alpha(cream[100], 0.13),
  haloInner: alpha(cream[100], 0.2),
  cheeks: alpha(clay[400], 0.5),
  mouth: red[700],
};
