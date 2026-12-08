import { buddyFromModel } from "@/lib/buddy";
import { unsealPlanRecord } from "@/lib/seal";
import { guideWithModel, visionSettings } from "@/lib/vision-server";

const MAX_TEXT = 500;

function asCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ reply: "你再講一次，你見到條題想你做咩？", reveal: false, correct: false });
  }
  if (typeof body !== "object" || body === null) {
    return Response.json({ reply: "你再講一次，你見到條題想你做咩？", reveal: false, correct: false });
  }
  const record = body as Record<string, unknown>;
  const plan = buddyFromModel(unsealPlanRecord(record.plan));
  const kidText = typeof record.kidText === "string" ? record.kidText.trim().slice(0, MAX_TEXT) : "";
  if (!plan || !kidText) {
    return Response.json({ reply: "你再講一次，你見到條題想你做咩？", reveal: false, correct: false });
  }
  const guided = await guideWithModel({
    plan,
    kidText,
    attemptCount: asCount(record.attemptCount),
    settings: visionSettings(),
  });
  return Response.json(guided);
}
