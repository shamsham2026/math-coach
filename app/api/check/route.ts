import { normalizeGrade, practiceFromRecord } from "@/lib/buddy";
import { unsealPractice } from "@/lib/seal";
import { practiceGuideWithModel, visionSettings, type RecentTurn } from "@/lib/vision-server";

const MAX_TEXT = 500;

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

/** Checks a practice answer on the server. The reply never contains the answer. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) return Response.json({ error: "bad request" }, { status: 400 });
  const record = body as Record<string, unknown>;
  const opened = unsealPractice(record.item);
  const item = opened ? practiceFromRecord(opened, "") : null;
  const kidText = typeof record.kidText === "string" ? record.kidText.trim().slice(0, MAX_TEXT) : "";
  if (!item) return Response.json({ error: "bad request" }, { status: 400 });
  const attempts = typeof record.attemptCount === "number" && record.attemptCount >= 0 ? Math.floor(record.attemptCount) : 0;
  const reply = await practiceGuideWithModel({
    item,
    kidText,
    attemptCount: attempts,
    askAnswer: record.askAnswer === true,
    isLast: record.isLast === true,
    grade: normalizeGrade(record.grade),
    recentTurns: asRecentTurns(record.recentTurns),
    settings: visionSettings(),
  });
  return Response.json(reply);
}
