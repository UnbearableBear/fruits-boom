export const TAU = Math.PI * 2;

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function shuffled<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Gives them all in a random order before any comes back. */
export function bag<T>(items: readonly T[]): () => T {
  let left: T[] = [];
  return () => {
    if (!left.length) left = shuffled(items);
    return left.pop() ?? pick(items);
  };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
