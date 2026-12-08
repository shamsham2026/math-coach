import { normalizeGrade, practiceFromRecord } from "@/lib/buddy";
import { sealPractice, unseal, unsealPractice } from "@/lib/seal";
import { generateOneMore, generatePracticeSet, visionSettings } from "@/lib/vision-server";

const MAX_TEXT = 500;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ practices: [] });
  }
  if (typeof body !== "object" || body === null) return Response.json({ practices: [] });
  const record = body as Record<string, unknown>;
  const questionText = typeof record.questionText === "string" ? record.questionText.trim().slice(0, MAX_TEXT) : "";
  const secret = unseal<{ answer: string }>(record.sealed);
  const answer = secret?.answer?.trim().slice(0, MAX_TEXT) ?? "";
  if (!questionText || !answer) return Response.json({ practices: [] });
  const have = Array.isArray(record.have)
    ? record.have.flatMap((entry) => {
        const item = practiceFromRecord(unsealPractice(entry), questionText);
        return item ? [item] : [];
      })
    : [];
  const grade = normalizeGrade(record.grade);
  if (record.oneMore === true) {
    const item = await generateOneMore({ questionText, answer, grade, have, settings: visionSettings() });
    return Response.json({ practices: item ? [sealPractice(item)] : [] });
  }
  const practices = await generatePracticeSet({
    questionText,
    answer,
    grade,
    have,
    settings: visionSettings(),
  });
  return Response.json({ practices: practices.map(sealPractice) });
}
