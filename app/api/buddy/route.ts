import { buddyFromModel } from "@/lib/buddy";
import { unsealPlanRecord } from "@/lib/seal";
import { guideWithModel, visionSettings, type RecentTurn } from "@/lib/vision-server";

const MAX_TEXT = 500;

function asCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
}

function asRecentTurns(value: unknown): RecentTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: RecentTurn[] = [];
  for (const entry of value.slice(-6)) {
    if (typeof entry !== "object" || entry === null) continue;
    const item = entry as Record<string, unknown>;
    if ((item.role === "buddy" || item.role === "kid") && typeof item.text === "string" && item.text.trim()) {
      turns.push({ role: item.role, text: item.text.trim().slice(0, 200) });
    }
  }
  return turns;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ reply: "我聽唔清楚，你再寫一次你嘅答案，或者撳「我唔識」，我哋一步步嚟。", reveal: false, correct: false });
  }
  if (typeof body !== "object" || body === null) {
    return Response.json({ reply: "我聽唔清楚，你再寫一次你嘅答案，或者撳「我唔識」，我哋一步步嚟。", reveal: false, correct: false });
  }
  const record = body as Record<string, unknown>;
  const plan = buddyFromModel(unsealPlanRecord(record.plan));
  const kidText = typeof record.kidText === "string" ? record.kidText.trim().slice(0, MAX_TEXT) : "";
  if (!plan || !kidText) {
    return Response.json({ reply: "我聽唔清楚，你再寫一次你嘅答案，或者撳「我唔識」，我哋一步步嚟。", reveal: false, correct: false });
  }
  const guided = await guideWithModel({
    plan,
    kidText,
    attemptCount: asCount(record.attemptCount),
    recentTurns: asRecentTurns(record.recentTurns),
    settings: visionSettings(),
  });
  return Response.json(guided);
}
