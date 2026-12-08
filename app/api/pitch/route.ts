import { buddyFromModel, normalizeGrade } from "@/lib/buddy";
import { sealPlan, unsealPlanRecord } from "@/lib/seal";
import { pitchPlanForGrade, visionSettings } from "@/lib/vision-server";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ plan: null });
  }
  if (typeof body !== "object" || body === null) return Response.json({ plan: null });
  const record = body as Record<string, unknown>;
  const grade = normalizeGrade(record.grade);
  const opened = unsealPlanRecord(record.plan);
  if (!grade || !opened) return Response.json({ plan: null });
  const plan = buddyFromModel({ ...opened, grade, gradeConfident: true });
  if (!plan) return Response.json({ plan: null });
  const pitched = await pitchPlanForGrade({
    plan: { ...plan, grade, gradeConfident: true },
    grade,
    settings: visionSettings(),
  });
  return Response.json({ plan: sealPlan(pitched) });
}
