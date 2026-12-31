import { dirname, relative, resolve, sep } from "node:path";

import { type Context, definePlugin, defineRule } from "vite-plus/lint/plugins";

/* The architecture and the design system of the game, as lint rules. ARCHITECTURE.md explains them. */

/** From the bottom to the top: each layer may only import from itself and from the ones before it. */
const LAYERS = ["lib", "design", "engine", "ui", "world", "features", "app"];
/** The files that belong to no layer. */
const ROOT_FILES = ["main.ts", "service-worker.js"];

const SRC = resolve(import.meta.dirname, "../src");
const PALETTE = "design/palette.ts";

/** The path of a file inside `src/`, or null if it is somewhere else. */
function inSrc(path: string): string | null {
  const inside = relative(SRC, path).split(sep).join("/");
  return inside.startsWith("..") ? null : inside;
}

const here = (context: Context) => inSrc(resolve(context.filename));

/** Says what is wrong with an import, or null. */
export function importProblem(from: string, source: string): string | null {
  if (!source.startsWith("."))
    return `"${source}" is not a file of the game, which has no runtime dependency.`;
  const to = inSrc(resolve(SRC, dirname(from), source));
  if (to === null) return "The game only imports files of src/.";
  const [layer, feature] = from.split("/");
  const [target, other] = to.split("/");
  if (to === PALETTE && layer !== "design")
    return "Only src/design/ uses the palette: import a name that tells what the color is for.";
  if (ROOT_FILES.includes(from) || target === "assets") return null;
  if (!LAYERS.includes(target)) return `${to} is in no layer.`;
  if (LAYERS.indexOf(target) > LAYERS.indexOf(layer))
    return `${layer}/ is under ${target}/, and cannot import from it.`;
  if (layer === "features" && target === layer && feature !== other)
    return `The features "${feature}" and "${other}" cannot know each other: connect them in app/.`;
  return null;
}

const layers = defineRule({
  create(context) {
    const from = here(context);
    if (from === null) return {};
    const check = (node: { source?: { type: string; value?: unknown } | null }) => {
      const { source } = node;
      if (typeof source?.value !== "string") return;
      const message = importProblem(from, source.value);
      if (message) context.report({ node: source as never, message });
    };
    return {
      Program(node) {
        if (!ROOT_FILES.includes(from) && !LAYERS.includes(from.split("/")[0]))
          context.report({ node, message: `Put this file in a layer: ${LAYERS.join(", ")}.` });
      },
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
    };
  },
});

const COLOR =
  /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i;
const STYLES = ["fillStyle", "strokeStyle", "shadowColor"];

const colors = defineRule({
  create(context) {
    const from = here(context);
    // `lib/color.ts` makes colors out of others.
    if (from === null || from === PALETTE || from === "lib/color.ts") return {};
    const message = "No color here: use a name from src/design/, or add one there.";
    return {
      Literal(node) {
        if (typeof node.value === "string" && COLOR.test(node.value))
          context.report({ node, message });
      },
      TemplateElement(node) {
        if (COLOR.test(node.value.raw)) context.report({ node, message });
      },
      AssignmentExpression({ left, right }) {
        if (left.type !== "MemberExpression" || left.property.type !== "Identifier") return;
        const isNamedColor =
          right.type === "Literal" && typeof right.value === "string" && !COLOR.test(right.value);
        if (STYLES.includes(left.property.name) && isNamedColor)
          context.report({ node: right, message });
      },
    };
  },
});

const fonts = defineRule({
  create(context) {
    const from = here(context);
    if (from === null || from === "design/type.ts") return {};
    return {
      AssignmentExpression({ left }) {
        if (left.type !== "MemberExpression" || left.property.type !== "Identifier") return;
        if (left.property.name === "font")
          context.report({ node: left, message: "Use setFont() from src/design/type.ts." });
      },
    };
  },
});

export default definePlugin({
  meta: { name: "game" },
  rules: { layers, colors, fonts },
});
