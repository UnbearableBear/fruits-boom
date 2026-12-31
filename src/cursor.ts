import { buttons } from "./buttons.ts";
import { overSkyBody } from "./scenery.ts";
import { isPanelOpen, overPanelControl } from "./settings-panel.ts";
import { game } from "./state.ts";
import { explodeWordAt } from "./title.ts";
import { canvas } from "./view.ts";

/* With a mouse, the cursor becomes a hand over whatever reacts to a click. */

let mouse: { x: number; y: number } | null = null;

function overSomething(x: number, y: number): boolean {
  if (overPanelControl(x, y)) return true;
  if (isPanelOpen()) return false;
  if (buttons.some((button) => button.isOver(x, y))) return true;
  // While slashing, a cursor changing over the sun would only distract.
  return game.phase !== "playing" && (overSkyBody(x, y) || explodeWordAt(x, y) !== null);
}

/** Runs on each frame: things also move under a still mouse. */
export function updateCursor(): void {
  const cursor = mouse && overSomething(mouse.x, mouse.y) ? "pointer" : "default";
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
}

export function listenToMouse(): void {
  canvas.addEventListener("pointermove", (e) => {
    mouse = e.pointerType === "touch" ? null : { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener("pointerleave", () => {
    mouse = null;
  });
}
