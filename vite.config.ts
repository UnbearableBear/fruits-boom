import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

import { type Plugin, defineConfig } from "vite-plus";

/** Writes dist/sw.js with the list of built files, so that the game works offline. */
function offline(): Plugin {
  let outDir = "";
  return {
    name: "offline",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const template = readFileSync("src/service-worker.js", "utf8");
      const paths = readdirSync(outDir, { recursive: true, encoding: "utf8" })
        .map((name) => join(outDir, name))
        .filter((path) => statSync(path).isFile() && !path.endsWith("sw.js"))
        .sort();
      const hash = createHash("sha256").update(template);
      for (const path of paths) hash.update(readFileSync(path));
      const files = paths
        .map((path) => relative(outDir, path).split(sep).join("/"))
        .map((name) => (name === "index.html" ? "./" : name));
      const worker = template
        .replace('"__VERSION__"', JSON.stringify(hash.digest("hex").slice(0, 12)))
        .replace('"__FILES__"', JSON.stringify(files));
      writeFileSync(join(outDir, "sw.js"), worker);
    },
  };
}

export default defineConfig({
  // Relative URLs: the game can be hosted in any folder.
  base: "./",
  plugins: [offline()],
  test: {
    include: ["tests/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  staged: {
    "*": "vp check --fix",
  },
  fmt: { sortImports: {} },
  lint: {
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "vite-plus/vitest-matcher-types": "error",
      "import/no-cycle": "error",
      "game/layers": "error",
      "game/colors": "error",
      "game/fonts": "error",
      "game/sizes": "error",
      "game/motion": "error",
    },
    plugins: ["eslint", "typescript", "unicorn", "oxc", "import"],
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      "./lint/architecture.ts",
    ],
    options: { typeAware: true, typeCheck: true },
  },
});
