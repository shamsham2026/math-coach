/** The fraction slash the keypad inserts between 分子 and 分母. */
export const FRACTION_SLASH = "⁄";
export const REMAINDER_MARK = "……";

export type MathPiece = { kind: "text"; text: string } | { kind: "fraction"; top: string; bottom: string };

/** Split display text so 3⁄4 can be drawn as a stacked fraction. */
export function mathPieces(value: string): MathPiece[] {
  const pieces: MathPiece[] = [];
  const re = /(\d*)⁄(\d*)/g;
  let last = 0;
  for (const match of value.matchAll(re)) {
    const index = match.index ?? 0;
    if (index > last) pieces.push({ kind: "text", text: value.slice(last, index) });
    pieces.push({ kind: "fraction", top: match[1] ?? "", bottom: match[2] ?? "" });
    last = index + match[0].length;
  }
  if (last < value.length) pieces.push({ kind: "text", text: value.slice(last) });
  return pieces;
}

/** Typed operators shown the school way: x * → ×, - → −. A slash between digits becomes a fraction. */
export function prettyMath(value: string): string {
  return value
    .replace(/(\d)\s*[xX*＊✕]\s*(?=\d)/g, "$1×")
    .replace(/(\d)\s*[/／∕]\s*(?=\d)/g, `$1${FRACTION_SLASH}`)
    .replace(/(\d|\s)-(?=\s*\d)/g, "$1−");
}
