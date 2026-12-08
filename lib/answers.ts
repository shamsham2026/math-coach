import type { TestItem } from "./types";

function toHalfWidth(input: string): string {
  return input.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0));
}

/**
 * Compare student text with `answer` / `accept`.
 * Units stay in the string: 3000 g and 5 kg are different claims.
 * Ellipses (…… / ... / …) collapse so remainder forms can match.
 */
/** Same meaning, one spelling: × ÷ − ＝ …… and fractions, whether typed or tapped. */
export function canonicalMath(raw: string): string {
  return toHalfWidth(raw)
    .normalize("NFKC")
    .replace(/[⁄∕／]/g, "/")
    .replace(/(\d)\s*[xX*✕✖]\s*(?=\d)/g, "$1×")
    .replace(/[−–—－]/g, "-")
    .replace(/＋/g, "+")
    .replace(/＝/g, "=")
    .replace(/餘數?/g, "…")
    .replace(/[.…]{2,}|…/g, "…");
}

export function normalizeAnswer(raw: string): string {
  const math = canonicalMath(raw);
  const tail = math.slice(math.lastIndexOf("=") + 1);
  const afterEquals = math.includes("=") && /\d/.test(tail) && /\d/.test(math.slice(0, math.lastIndexOf("="))) ? tail : math;
  return afterEquals
    .trim()
    .toLowerCase()
    .replace(/[.…]+/g, "…")
    .replace(/[，,、；;：:\s\u3000]/g, "")
    .replace(/^[＝=]+/, "")
    .replace(/[。．.]+$/, "");
}

function numbersEqual(left: string, right: string): boolean {
  if (!/^-?\d+(\.\d+)?$/.test(left) || !/^-?\d+(\.\d+)?$/.test(right)) return false;
  return Number(left) === Number(right);
}

function matchesExpected(given: string, expectedRaw: string): boolean {
  const expected = normalizeAnswer(expectedRaw);
  return given === expected || numbersEqual(given, expected);
}

export function gradeAnswer(item: TestItem, raw: string): boolean {
  const given = normalizeAnswer(raw);
  if (!given) return false;

  const accepted = [item.answer, ...(item.accept ?? [])];
  if (accepted.some((answer) => matchesExpected(given, answer))) return true;

  if (!item.choices) return false;
  const selected = item.choices.find((choice) => normalizeAnswer(choice.id) === given);
  if (!selected) return false;
  return accepted.some((answer) => normalizeAnswer(answer) === normalizeAnswer(selected.id));
}
