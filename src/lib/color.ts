/** Mixes two #rrggbb colors; `amount` is the share of the second one. */
export function mixColors(a: string, b: string, amount: number): string {
  const channel = (color: string, i: number) => parseInt(color.slice(1 + i * 2, 3 + i * 2), 16);
  const mixed = [0, 1, 2].map((i) =>
    Math.round(channel(a, i) * (1 - amount) + channel(b, i) * amount),
  );
  return `rgb(${mixed.join(",")})`;
}

/** A see-through #rrggbb color, from 0 to 1. */
export function alpha(color: string, opacity: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return `rgba(${r},${g},${b},${opacity})`;
}
