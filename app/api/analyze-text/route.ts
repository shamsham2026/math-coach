import { analyzeQuestionText, visionSettings } from "@/lib/vision-server";
import { sealPlan } from "@/lib/seal";
import { TEXT_READ_ERROR, type AnalyzeResult } from "@/lib/analyze-result";

const MAX_TEXT = 500;

function json(result: AnalyzeResult) {
  return Response.json(result);
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ questionText: "", error: TEXT_READ_ERROR });
  }
  const record = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const questionText = typeof record.questionText === "string" ? record.questionText.trim() : "";
  if (!questionText || questionText.length > MAX_TEXT) {
    return json({ questionText: "", error: TEXT_READ_ERROR });
  }
  const result = await analyzeQuestionText({ questionText, settings: visionSettings() });
  return json(result.plan ? { ...result, plan: sealPlan(result.plan) } : result);
}
