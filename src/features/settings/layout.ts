import { isPortrait, view } from "../../engine/view.ts";
import { type Circle } from "../../lib/geometry.ts";

export function settingsIcon(): Circle {
  const { W, H } = view;
  const r = isPortrait() ? Math.min(W * 0.075, H * 0.042) : Math.min(H * 0.088, W * 0.042);
  return { x: W - r * 1.45, y: H - r * 1.4, r };
}

/** `h` is the unit for sizes. The panel itself is a bit taller. */
export function panelLayout() {
  const { W, H } = view;
  const w = isPortrait() ? Math.min(W * 0.92, H * 0.75) : Math.min(W * 0.74, H * 1.55);
  const h = Math.min(H * 0.7, w * 0.72);
  const height = h * 1.17;
  const top = H * 0.46 - height / 2;
  return {
    x: W / 2,
    y: top + h / 2,
    w,
    h,
    height,
    top,
    sliderLeft: W / 2 - w * 0.39,
    sliderRight: W / 2 + w * 0.39,
    sliderY: top + h * 0.635,
    autoY: top + h * 0.79,
    soundY: top + h * 0.925,
    github: { x: W / 2 + w / 2 - h * 0.13, y: top + height - h * 0.13, r: h * 0.068 },
    close: { x: W / 2, y: top + height, r: Math.min(H * 0.1, w * 0.09) },
  };
}

/** For the tests: where to tap. */
export function panelPlaces() {
  const { x, soundY, github, close } = panelLayout();
  return { sound: { x, y: soundY }, github, close };
}
