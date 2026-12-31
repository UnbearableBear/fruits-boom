import { startAudio } from "./audio.ts";

/* Browser features that make the page feel like an app. All optional: the game works without them. */

let playing = false;
let wakeLock: WakeLockSentinel | null = null;

async function keepScreenOn(): Promise<void> {
  if (document.hidden || !("wakeLock" in navigator) || (wakeLock && !wakeLock.released)) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
  } catch {
    // Refused, for example when the battery is low.
  }
}

/** Touch devices only: going full screen on a computer would be surprising. */
export async function goFullscreen(): Promise<void> {
  const root = document.documentElement;
  if (document.fullscreenElement || !document.fullscreenEnabled) return;
  if (!matchMedia("(pointer: coarse)").matches || matchMedia("(display-mode: fullscreen)").matches)
    return;
  try {
    await root.requestFullscreen({ navigationUI: "hide" });
  } catch {
    // Not allowed here.
  }
}

/** Adds a history entry for the Back button to consume. Browsers do not always honor it. */
function holdBackButton(): void {
  if (!history.state?.playing) history.pushState({ playing: true }, "");
}

/** While a round is on, Back should not leave the page. */
export function setPlaying(value: boolean): void {
  playing = value;
  if (playing) holdBackButton();
}

export function initPlatform(): void {
  // Browsers only allow sound and full screen once the finger is lifted.
  window.addEventListener("pointerup", () => {
    startAudio();
    void keepScreenOn();
    if (playing) void goFullscreen();
  });
  document.addEventListener("visibilitychange", () => void keepScreenOn());
  window.addEventListener("popstate", () => {
    if (playing) holdBackButton();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // No offline mode.
    });
  }
}
