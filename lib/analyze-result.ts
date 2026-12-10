import { buddyFromModel, type BuddyPlan } from "./buddy";

export const VISION_READ_ERROR = "我睇唔清呢張相。再影一次。";
/** Shown when typed text is not a readable maths question. Offers the photo fallback. */
export const TEXT_READ_ERROR = "我睇唔明你打嘅題目。再打清楚啲，或者影相上嚟。";
/** Shown when the model never ran, or the service rejected the call. */
export const SERVICE_UNAVAILABLE = "而家幫你睇唔到。等陣再試，或者叫大人睇吓。";

export type AnalyzeResult = {
  questionText: string;
  plan?: BuddyPlan;
  error?: string;
  /** Clearer note for a parent or the server log. Not the line the child is blamed with. */
  detail?: string;
};

export function extractJsonObject(content: string): unknown {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    throw new Error("vision response was not JSON");
  }
}

export function interpretModelPayload(raw: unknown): AnalyzeResult {
  const plan = buddyFromModel(raw);
  if (!plan) return { questionText: "", error: VISION_READ_ERROR };
  return { questionText: plan.questionText, plan };
}

export function messageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (typeof part === "object" && part !== null && "text" in part && typeof part.text === "string") {
        return part.text;
      }
      return "";
    })
    .join("");
}
