import {
  dedupePractices,
  freshPractice,
  isGuidablePlan,
  localPracticeSet,
  nextBuddyReply,
  nextPracticeReply,
  promptKey,
  type BuddyPlan,
  type BuddyReply,
  type PracticeItem,
  type PracticeReply,
  type PrimaryGrade,
} from "./buddy";

export type ClientTurn = { role: "buddy" | "kid"; text: string };

export async function postBuddyGuide(options: {
  plan: BuddyPlan;
  kidText: string;
  attemptCount: number;
  recentTurns?: ClientTurn[];
}): Promise<BuddyReply> {
  const lastBuddyText = options.recentTurns?.filter((turn) => turn.role === "buddy").at(-1)?.text ?? "";
  const local = nextBuddyReply(options.plan, options.attemptCount, options.kidText, false, lastBuddyText);
  try {
    const response = await fetch("/api/buddy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        plan: options.plan,
        kidText: options.kidText,
        attemptCount: options.attemptCount,
        recentTurns: options.recentTurns,
      }),
    });
    const data = (await response.json()) as Partial<BuddyReply>;
    if (!response.ok || typeof data.reply !== "string" || !data.reply.trim()) return local;
    return { reply: data.reply, reveal: Boolean(data.reveal), correct: Boolean(data.correct) };
  } catch {
    return local;
  }
}

export async function postPitchPlan(plan: BuddyPlan, grade: PrimaryGrade): Promise<BuddyPlan> {
  const fallback: BuddyPlan = { ...plan, grade, gradeConfident: true };
  try {
    const response = await fetch("/api/pitch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan, grade }),
    });
    const data = (await response.json()) as { plan?: BuddyPlan | null };
    if (!response.ok || !data.plan || !isGuidablePlan(data.plan) || data.plan.grade !== grade) return fallback;
    return { ...data.plan, grade, gradeConfident: true, questionText: plan.questionText };
  } catch {
    return fallback;
  }
}

export async function postGeneratePractices(plan: BuddyPlan): Promise<PracticeItem[]> {
  const local = dedupePractices([...(plan.practices ?? []), ...localPracticeSet(plan.questionText, plan.answer)]);
  try {
    const response = await fetch("/api/practice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionText: plan.questionText,
        sealed: plan.sealed,
        grade: plan.grade,
        have: plan.practices,
      }),
    });
    const data = (await response.json()) as { practices?: PracticeItem[] };
    const remote = Array.isArray(data.practices) ? data.practices : [];
    const merged = dedupePractices([...remote, ...local]);
    if (!response.ok || merged.length === 0) return local;
    return merged;
  } catch {
    return local;
  }
}

export async function postAnotherPractice(plan: BuddyPlan, seen: PracticeItem[]): Promise<PracticeItem | null> {
  const local = freshPractice(plan.questionText, plan.answer, [...(plan.practices ?? []), ...seen]);
  const seenKeys = new Set(seen.map((item) => promptKey(item.prompt)));
  try {
    const response = await fetch("/api/practice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionText: plan.questionText,
        sealed: plan.sealed,
        grade: plan.grade,
        have: seen,
        oneMore: true,
      }),
    });
    const data = (await response.json()) as { practices?: PracticeItem[] };
    const remote = Array.isArray(data.practices) ? data.practices : [];
    const fresh = remote.find((item) => item.prompt?.trim() && !seenKeys.has(promptKey(item.prompt)));
    if (response.ok && fresh) return fresh;
    return local;
  } catch {
    return local;
  }
}

export async function postPracticeAnswer(options: {
  item: PracticeItem;
  kidText: string;
  attemptCount: number;
  isLast?: boolean;
  askAnswer?: boolean;
  grade?: PrimaryGrade | null;
  recentTurns?: ClientTurn[];
}): Promise<PracticeReply> {
  const local = nextPracticeReply(options.item, options.attemptCount, options.kidText, Boolean(options.askAnswer), options.isLast);
  try {
    const response = await fetch("/api/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options),
    });
    const data = (await response.json()) as Partial<PracticeReply>;
    if (!response.ok || typeof data.reply !== "string") return local;
    return {
      reply: data.reply,
      reveal: false,
      correct: Boolean(data.correct),
      advance: Boolean(data.advance),
      done: Boolean(data.done),
    };
  } catch {
    return local;
  }
}
