import * as fruitTokens from "../src/design/fruits.ts";
import { duration, easeOutBack, progress } from "../src/design/motion.ts";
import * as palette from "../src/design/palette.ts";
import * as pictures from "../src/design/pictures.ts";
import { DAY, NIGHT, skyColors } from "../src/design/scenery.ts";
import { confettiSize, pen, stroke, textOutline } from "../src/design/sizes.ts";
import * as tokens from "../src/design/tokens.ts";
import { FONT } from "../src/design/type.ts";
import { canvas, fitToWindow, g, view } from "../src/engine/view.ts";
import { type Expression, drawFace, drawSickFace } from "../src/features/round/faces.ts";
import type { Context } from "../src/lib/canvas.ts";
import { Button } from "../src/ui/button.ts";
import { checkMark, drawCheckbox } from "../src/ui/checkbox.ts";
import { paintFlatButton } from "../src/ui/flat-button.ts";
import { drawSlider } from "../src/ui/slider.ts";
import { outlinedText } from "../src/ui/text.ts";
import { FRUITS, ROTTEN, buildFruitSprites } from "../src/world/fruits/fruits.ts";
import { buildStickers, heart, star } from "../src/world/stickers.ts";

/* Everything that the game is made of, drawn by the code of the game. Only for development: it is never built. */

const { color, playColors, explosionColors, levelColors } = tokens;

document.body.style.setProperty("--ink", color.ink);
document.body.style.setProperty("--surface", color.surface);
document.body.style.setProperty("--shadow", color.shadow);
document.body.style.setProperty("--positive", color.positive);

function add<K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  parent.append(element);
  return element;
}

const main = document.querySelector("main")!;
add(main, "h1", "Fruits Boom: style guide");

function section(title: string): HTMLElement {
  const element = add(main, "section");
  add(element, "h2", title);
  return add(element, "div");
}

function swatches(title: string, colors: object): void {
  const parent = section(title);
  const show = (name: string, value: unknown) => {
    if (typeof value === "object" && value)
      for (const [key, inner] of Object.entries(value)) show(`${name} ${key}`.trim(), inner);
    if (typeof value !== "string") return;
    const figure = add(parent, "figure");
    const swatch = add(figure, "div");
    swatch.className = "swatch";
    swatch.style.background = value;
    add(figure, "figcaption", name);
  };
  show("", colors);
}

/** Draws in a box of this size, around its center. */
function specimen(parent: Element, name: string, w: number, h: number, draw: () => void): void {
  const { D } = view;
  g.setTransform(D, 0, 0, D, 0, 0);
  g.fillStyle = DAY.sky[1];
  g.fillRect(0, 0, w, h);
  g.translate(w / 2, h / 2);
  draw();
  const figure = add(parent, "figure");
  const copy = add(figure, "canvas");
  copy.width = w * D;
  copy.height = h * D;
  copy.style.width = `${w}px`;
  copy.getContext("2d")?.drawImage(canvas, 0, 0);
  add(figure, "figcaption", name);
}

await document.fonts.load(`40px ${FONT}`);
fitToWindow();
view.R = 60;
buildFruitSprites();
buildStickers();

const buttons = section("Buttons: thick for children, flat for grown-ups");
const symbol = (c: Context, r: number, shadow?: string) => {
  c.fillStyle = shadow ?? color.onAccent;
  c.beginPath();
  c.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  c.fill();
};
for (const [name, colors] of Object.entries({ play: playColors, explosion: explosionColors })) {
  for (const down of [false, true]) {
    // Buttons are placed on the screen, not around the center of the box.
    const place = () => ({ x: 0, y: 0, r: 50 });
    const button = new Button({ place, colors, symbol, onPress: () => {} });
    if (down) {
      button.press(1, 0, 0);
      button.update(1);
    }
    specimen(buttons, `${name}${down ? ", down" : ""}`, 130, 130, () => button.draw());
  }
}
specimen(buttons, "flat", 130, 130, () => paintFlatButton(g, 36));
specimen(buttons, "flat, positive", 130, 130, () => {
  paintFlatButton(g, 36, color.positive);
  checkMark(g, 0, 0, 51);
});

const controls = section("Controls and text");
for (const checked of [true, false])
  specimen(controls, checked ? "checked" : "unchecked", 160, 80, () =>
    drawCheckbox(g, { label: "Sound", x: -50, y: 0, size: 22, checked, bump: 0 }),
  );
for (const [name, accent] of Object.entries(levelColors)) {
  specimen(controls, `slider, ${name}`, 220, 80, () =>
    drawSlider(g, { left: -80, right: 80, y: 0, share: 0.6, r: 18, accent }),
  );
  specimen(controls, `text, ${name}`, 80, 80, () =>
    outlinedText(g, "3", 0, 0, 56, accent, [
      [color.surface, textOutline.outer],
      [color.ink, textOutline.inner],
    ]),
  );
}

const fruits = section("Fruits");
for (const kind of [...FRUITS, ...ROTTEN]) {
  const size = kind.radius * 3;
  const name = kind.rotten ? `rotten ${kind.source.name}` : kind.name;
  for (const side of ["whole", "inside"] as const)
    specimen(fruits, side === "whole" ? name : "", 180, 200, () => {
      g.drawImage(kind[side], -size / 2, -size / 2, size, size);
      if (side === "inside") return;
      if (kind.rotten) drawSickFace(kind);
      else drawFace({ kind, x: 0, y: 0, angle: 0, blinkOffset: 1, blinkEvery: 3 }, "smile");
    });
}

const faces = section("Expressions");
const expressions: Expression[] = ["smile", "wow", "laugh"];
for (const expression of expressions)
  specimen(faces, expression, 180, 180, () => {
    const [kind] = FRUITS;
    g.drawImage(kind.whole, -100, -100, 200, 200);
    drawFace({ kind, x: 0, y: 0, angle: 0, blinkOffset: 1, blinkEvery: 3 }, expression);
  });

const stickers = section("Stars and hearts");
tokens.CONFETTI.forEach((shade) =>
  specimen(stickers, "", 60, 60, () => g.drawImage(star(shade), -24, -24)),
);
specimen(stickers, "", 60, 60, () => g.drawImage(heart(), -24, -24));

for (const [name, range] of Object.entries(confettiSize))
  specimen(stickers, `${name}: from ${range.join(" to ")}`, 100, 60, () =>
    range.forEach((size, i) => {
      const side = size * view.R;
      g.drawImage(star(), (i ? 22 : -22) - side / 2, -side / 2, side, side);
    }),
  );

const lines = section("Lines: of controls and symbols, then of pictures");
const line = (width: number) => {
  g.strokeStyle = color.ink;
  g.lineWidth = width;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(-34, 0);
  g.lineTo(34, 0);
  g.stroke();
};
for (const [name, share] of Object.entries(stroke))
  specimen(lines, `stroke ${name}`, 110, 50, () => line(share * 50));
for (const [name, width] of Object.entries(pen))
  specimen(lines, `pen ${name}`, 110, 50, () => line(width));

const motions = section("Durations, with the pop of everything that appears");
const balls = Object.entries(duration).map(([name, time]) => {
  const figure = add(motions, "figure");
  const ball = add(figure, "div");
  ball.className = "ball";
  add(figure, "figcaption", `${name}: ${time} s`);
  return { ball, time };
});
function animate(now: number): void {
  requestAnimationFrame(animate);
  const age = (now / 1000) % 1.5;
  for (const { ball, time } of balls)
    ball.style.transform = `scale(${easeOutBack(progress(age, time))})`;
}
requestAnimationFrame(animate);

swatches("Tokens", tokens);
swatches("Landscape", { day: DAY, night: NIGHT, sky: skyColors });
swatches("Fruit colors", fruitTokens);
swatches("Picture colors", pictures);
swatches("Primitive palette: only for src/design/", palette);
