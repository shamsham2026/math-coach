import type { Choice, TestItem } from "./types";

export type LessonStep = {
  id: string;
  title: string;
  body: string;
};

export type LessonItem = {
  id: string;
  prompt: string;
  answer: string;
  accept?: string[];
  explain: string;
  choices?: Choice[];
};

/** A lesson written for one photographed question. Not a catalog skill. */
export type Lesson = {
  questionText: string;
  steps: LessonStep[];
  reviewSteps: LessonStep[];
  items: LessonItem[];
};

const CHOICE_LINE = /^([A-Da-d])[.．、]\s*(.+)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, limit: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, limit);
}

function splitChoiceLines(prompt: string): { prompt: string; choices: Choice[] } {
  const stem: string[] = [];
  const choices: Choice[] = [];
  for (const line of prompt.split("\n")) {
    const match = line.trim().match(CHOICE_LINE);
    if (!match) {
      stem.push(line);
      continue;
    }
    const id = match[1].toUpperCase();
    choices.push({ id, label: `${id}. ${match[2].trim()}` });
  }
  return { prompt: stem.join("\n").trim(), choices };
}

function readChoices(value: unknown): Choice[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const choices: Choice[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const id = text(entry.id, 8);
    const label = text(entry.label, 200);
    if (!id || !label) continue;
    choices.push({ id, label });
  }
  return choices.length >= 2 ? choices : undefined;
}

function readSteps(value: unknown, prefix: string): LessonStep[] {
  if (!Array.isArray(value)) return [];
  const steps: LessonStep[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || steps.length >= 6) continue;
    const title = text(entry.title, 40);
    const body = text(entry.body, 800);
    if (!title || !body) continue;
    steps.push({ id: `${prefix}-${steps.length + 1}`, title, body });
  }
  return steps;
}

function readItems(value: unknown): LessonItem[] {
  if (!Array.isArray(value)) return [];
  const items: LessonItem[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || items.length >= 6) continue;
    const answer = text(entry.answer, 200);
    const explain = text(entry.explain, 500) || "對一對你張相嗰題嘅做法。";
    let prompt = text(entry.prompt, 800);
    if (!prompt || !answer) continue;
    let choices = readChoices(entry.choices);
    if (!choices) {
      const parsed = splitChoiceLines(prompt);
      if (parsed.choices.length >= 2) {
        prompt = parsed.prompt || prompt;
        choices = parsed.choices;
      }
    }
    const item: LessonItem = {
      id: `item-${items.length + 1}`,
      prompt,
      answer,
      explain,
    };
    if (choices) item.choices = choices;
    if (Array.isArray(entry.accept)) {
      const accept = entry.accept.map((option) => text(option, 200)).filter(Boolean);
      if (accept.length > 0) item.accept = accept;
    }
    items.push(item);
  }
  return items;
}

export function lessonFromModel(raw: unknown): Lesson | null {
  if (!isRecord(raw)) return null;
  const questionText = text(raw.questionText, 2000);
  const steps = readSteps(raw.steps, "step");
  if (!questionText || steps.length < 2) return null;
  let reviewSteps = readSteps(raw.reviewSteps, "review");
  if (reviewSteps.length === 0) {
    reviewSteps = [
      {
        id: "review-1",
        title: "再睇一次",
        body: steps.map((step) => `${step.title}：${step.body}`).join("\n").slice(0, 800),
      },
    ];
  }
  const items = readItems(raw.items);
  if (items.length < 1) return null;
  return { questionText, steps, reviewSteps, items };
}

export function isTeachableLesson(lesson: Lesson | null): lesson is Lesson {
  return Boolean(
    lesson &&
      lesson.questionText.trim() &&
      lesson.steps.length >= 2 &&
      lesson.reviewSteps.length >= 1 &&
      lesson.items.length >= 1 &&
      lesson.items.every((item) => item.prompt.trim() && item.answer.trim()),
  );
}

export function lessonSteps(lesson: Lesson, mode: "full" | "review"): LessonStep[] {
  return mode === "full" ? lesson.steps : lesson.reviewSteps;
}

export function findLessonItem(lesson: Lesson | null, id: string | null): LessonItem | null {
  if (!lesson || !id) return null;
  return lesson.items.find((item) => item.id === id) ?? null;
}

export function asTestItem(item: LessonItem): TestItem {
  const choice = Boolean(item.choices && item.choices.length >= 2);
  return {
    id: item.id,
    questionType: choice ? "choice" : "word",
    prompt: item.prompt,
    answer: item.answer,
    accept: item.accept,
    choices: item.choices,
    solution: item.explain,
  };
}
