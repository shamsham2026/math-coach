import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { BuddyPlan, PracticeItem } from "./buddy";

/** Server-only. Answers travel to the browser only as an opaque, encrypted token. */
function key(): Buffer {
  const secret =
    process.env.ANSWER_SEAL_SECRET?.trim() ||
    process.env.GOOGLE_AI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    "local-dev-seal";
  return createHash("sha256").update(`sap-math-coach-seal:${secret}`).digest();
}

export function seal(value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url");
}

export function unseal<T>(token: unknown): T | null {
  if (typeof token !== "string" || token.length < 40 || token.length > 20_000) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const text = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

type ItemSecret = { answer: string; accept: string[] };
type PlanSecret = { answer: string; accept: string[]; why: string };

export function sealPractice(item: PracticeItem): PracticeItem {
  if (!item.answer) return { ...item, answer: "", accept: [] };
  return { prompt: item.prompt, hint: item.hint, answer: "", accept: [], sealed: seal({ answer: item.answer, accept: item.accept }) };
}

export function sealPlan(plan: BuddyPlan): BuddyPlan {
  if (!plan.answer) return { ...plan, accept: [], why: "", practices: plan.practices.map(sealPractice) };
  return {
    ...plan,
    answer: "",
    accept: [],
    why: "",
    practices: plan.practices.map(sealPractice),
    sealed: seal({ answer: plan.answer, accept: plan.accept, why: plan.why }),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Restore the answer from the token. A client-supplied plain answer is ignored. */
export function unsealPractice(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const secret = unseal<ItemSecret>(value.sealed);
  if (!secret) return null;
  return { ...value, answer: secret.answer, accept: secret.accept };
}

export function unsealPlanRecord(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const secret = unseal<PlanSecret>(value.sealed);
  if (!secret) return null;
  const practices = Array.isArray(value.practices) ? value.practices.map(unsealPractice).filter(Boolean) : [];
  return { ...value, answer: secret.answer, accept: secret.accept, why: secret.why, practices };
}
