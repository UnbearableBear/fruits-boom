export interface TreeColors {
  dark: string;
  light: string;
  trunk: string;
}

export interface Palette {
  night: boolean;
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
  house: Record<"wall" | "shade" | "roof" | "roofShade" | "door" | "glass", string>;
}

export const DAY: Palette = {
  night: false,
  sky: ["#a9d9f0", "#cfeaf3", "#fdf3df"],
  farHill: "#c9d3ea",
  nearHill: "#b9d9cf",
  greenTree: { dark: "#9ccfa2", light: "#b6dfb4", trunk: "#b3937c" },
  mauveTree: { dark: "#c3b0e2", light: "#d8c9ee", trunk: "#a88a7c" },
  meadow: "#b5dba0",
  fence: "#fff8ea",
  grass: "#a0cf90",
  blade: "#83bb7a",
  petals: ["#fffaf0", "#f5b3cf"],
  flowerCenter: "#f9cf7a",
  house: {
    wall: "#fdeccb",
    shade: "#f5dbb2",
    roof: "#e99a86",
    roofShade: "#d98775",
    door: "#8fb9d8",
    glass: "#bfe1ee",
  },
};

export const NIGHT: Palette = {
  night: true,
  sky: ["#5a5c9e", "#9583bd", "#f3bfa9"],
  farHill: "#8f86bb",
  nearHill: "#7f86b0",
  greenTree: { dark: "#6d86a0", light: "#7c96aa", trunk: "#6e6080" },
  mauveTree: { dark: "#8c7bb4", light: "#9d8dc4", trunk: "#6e6080" },
  meadow: "#7393a0",
  fence: "#cfc4dc",
  grass: "#647f94",
  blade: "#567088",
  petals: ["#e6dcf0", "#d5a3c6"],
  flowerCenter: "#f3d59a",
  house: {
    wall: "#c9b3c4",
    shade: "#b59fb8",
    roof: "#a4708c",
    roofShade: "#935f80",
    door: "#6c76a8",
    glass: "#ffe2a0",
  },
};
