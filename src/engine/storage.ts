/* Settings kept in the browser. In private browsing, they may only last until the page is closed. */

/** Returns NaN if nothing was saved. */
export function readNumber(key: string): number {
  try {
    return parseInt(localStorage.getItem(key) ?? "", 10);
  } catch {
    return NaN;
  }
}

export function saveNumber(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Not allowed here.
  }
}
