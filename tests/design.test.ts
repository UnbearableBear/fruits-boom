import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { importProblem } from "../lint/architecture.ts";
import * as palette from "../src/design/palette.ts";
import { DAY } from "../src/design/scenery.ts";
import { color } from "../src/design/tokens.ts";

/* The rules of ARCHITECTURE.md that lint cannot check alone. */

const source = (folder: string) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts"))
    .map((name) => readFileSync(`${folder}/${name}`, "utf8"))
    .join("\n");

const shades = Object.entries(palette).flatMap(([family, value]) =>
  typeof value === "string"
    ? [{ name: family, value }]
    : Object.entries(value).map(([step, color]) => ({
        name: Number(step) ? `${family}[${step}]` : `${family}.${step}`,
        value: color,
      })),
);

/** A color in OKLab, where distances match what the eye sees. */
function lab(color: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(color.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

describe("palette", () => {
  it("has no unused color", () => {
    const uses = source("src/design");
    const unused = shades.filter(({ name }) => !uses.replace(/export const \w+ = /g, "").includes(name)); // prettier-ignore
    expect(unused.map(({ name }) => name)).toEqual([]);
  });

  it("has no two colors that look the same", () => {
    const twins = shades.flatMap((a, i) =>
      shades.slice(i + 1).flatMap((b) => {
        const [p, q] = [lab(a.value), lab(b.value)];
        const distance = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        return distance < 0.018 ? [`${a.name} ${b.name} ${distance.toFixed(3)}`] : [];
      }),
    );
    expect(twins).toEqual([]);
  });

  it("is also used around the canvas", () => {
    const [sky] = DAY.sky;
    const manifest = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(manifest).toMatchObject({ background_color: sky, theme_color: sky });
    expect(readFileSync("index.html", "utf8")).toContain(`name="theme-color" content="${sky}"`);
    expect(readFileSync("src/assets/style.css", "utf8").match(/#[0-9a-f]{6}/g)).toEqual([sky]);
  });

  it("is the only source of colors for the settings", () => {
    const css = readFileSync("src/features/settings/panel.css", "utf8");
    expect(css.match(/#[0-9a-f]{3,8}\b(?=[^{]*;)|\b(?:rgb|hsl|oklch|oklab)a?\(/gi)).toBeNull();
    const names = Object.keys(color);
    const used = [...css.matchAll(/var\(--(\w+)\)/g)].map(([, name]) => name);
    const others = ["width", "font", "entrance", "reaction", "accent", "share", "rank"];
    expect(used.filter((name) => ![...names, ...others].includes(name))).toEqual([]);
  });
});

it("every recording is played", () => {
  const code = source("src");
  const sounds = readdirSync("src/assets/sounds").map((name) => name.replace(".mp3", ""));
  expect(sounds.filter((name) => !code.includes(`"${name}"`))).toEqual([]);
});

describe("layers", () => {
  it.each([
    ["world/state.ts", "../lib/math.ts"],
    ["features/title/title.ts", "./letters.ts"],
    ["features/title/title.ts", "../../world/state.ts"],
    ["design/tokens.ts", "./palette.ts"],
    ["app/loop.ts", "../features/title/title.ts"],
    ["main.ts", "./app/loop.ts"],
  ])("%s may import %s", (from, to) => {
    expect(importProblem(from, to)).toBeNull();
  });

  it.each([
    ["world/state.ts", "../features/title/title.ts", "world/ is under features/"],
    ["ui/button.ts", "../world/state.ts", "ui/ is under world/"],
    ["features/title/title.ts", "../round/round.ts", "cannot know each other"],
    ["features/title/title.ts", "../../design/palette.ts", "Only src/design/"],
    ["main.ts", "./design/palette.ts", "Only src/design/"],
    ["app/loop.ts", "../../tests/driver.ts", "only imports files of src/"],
    ["app/loop.ts", "../main.ts", "is in no layer"],
    ["app/loop.ts", "lodash", "no runtime dependency"],
  ])("%s may not import %s", (from, to, problem) => {
    expect(importProblem(from, to)).toContain(problem);
  });
});
