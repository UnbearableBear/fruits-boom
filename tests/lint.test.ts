import { join } from "node:path";

import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, it } from "vite-plus/test";

import { rules } from "../lint/architecture.ts";

/* The lint rules of the design system, on small pieces of code. The layers are in `design.test.ts`. */

RuleTester.describe = describe;
RuleTester.it = it;

const filename = join(import.meta.dirname, "../src/features/title/title.ts");
const tester = new RuleTester();

function check(name: "colors" | "fonts" | "sizes" | "motion", good: string[], bad: string[]): void {
  tester.run(name, rules[name], {
    valid: good.map((code) => ({ code, filename })),
    invalid: bad.map((code) => ({ code, filename, errors: 1 })),
  });
}

check(
  "colors",
  ["c.fillStyle = color.ink;", 'const id = "#game";', "const key = `disc ${shade}`;"],
  ['const a = "#fff";', 'c.fillStyle = "red";', "const b = `rgba(0,0,0,${x})`;"],
);
check("fonts", ["setFont(c, 12);"], ['c.font = "12px Arial";']);
check(
  "sizes",
  ["c.lineWidth = r * stroke.thin;", "c.lineWidth = size * width;", "Math.min(W * 0.2, size);"],
  ["c.lineWidth = 5;", "c.lineWidth = r * 0.1;", "const r = Math.min(W * 0.2, H * 0.1);"],
);
check(
  "motion",
  ["progress(age, duration.fast);", "clamp(level / count, 0, 1);", "clamp(x / 2, 0, 9);"],
  ["progress(age, 0.3);", "clamp(age / 0.3, 0, 1);"],
);
