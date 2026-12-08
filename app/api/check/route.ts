import { nextPracticeReply, practiceFromRecord } from "@/lib/buddy";
import { unsealPractice } from "@/lib/seal";

const MAX_TEXT = 500;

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
  const reply = nextPracticeReply(item, attempts, kidText, record.askAnswer === true, record.isLast === true);
  return Response.json(reply);
}
