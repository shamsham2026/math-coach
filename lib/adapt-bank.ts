import type { Choice, Keyword, QuestionType, Skill, TeachStep, TestItem } from "./types";

const QUESTION_TYPE_FROM_ZH: Record<string, QuestionType> = {
  計算: "calculation",
  填充: "fill",
  選擇: "choice",
  短應用題: "word",
  判斷正誤: "judge",
};

const CHOICE_LINE = /^([A-Da-d])[.．、]\s*(.+)$/;

const SKILL_EXTRAS: Record<string, { summary: string; keywords: Keyword[] }> = {
  "p3-div-remainder": {
    summary: "商是完整份數，餘數是剩下的，而且要比除數小。",
    keywords: [
      { text: "餘數", weight: 5, label: "餘數" },
      { text: "有餘", weight: 4, label: "有餘數" },
      { text: "÷", weight: 4, label: "除法" },
      { text: "除以", weight: 4, label: "除以" },
      { text: "商", weight: 3, label: "商" },
    ],
  },
  "p3-weight-gkg": {
    summary: "1 kg＝1000 g，比較前先換成同一單位。",
    keywords: [
      { text: "千克", weight: 5, label: "千克" },
      { text: "公斤", weight: 5, label: "千克" },
      { text: "kg", weight: 4, regex: true, label: "千克" },
      { text: "重量", weight: 4, label: "重量" },
      { text: "較重", weight: 4, label: "比較重量" },
      { text: "克", weight: 2, label: "克" },
    ],
  },
  "p3-parallel-lines": {
    summary: "延長後不相交的直線就是平行線。",
    keywords: [
      { text: "平行", weight: 5, label: "平行線" },
      { text: "箭嘴", weight: 4, label: "箭嘴" },
      { text: "相交", weight: 3, label: "相交" },
    ],
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new Error(`教材 ${path}：${message}`);
}

function readString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") fail(path, "必須是非空白文字");
  return value;
}

function readSteps(value: unknown, path: string, idPrefix: string): TeachStep[] {
  if (!Array.isArray(value) || value.length === 0) fail(path, "必須是非空陣列");
  return value.map((entry, index) => {
    if (!isRecord(entry)) fail(`${path}[${index}]`, "步驟格式不正確");
    const stepNo = entry.step;
    if (typeof stepNo !== "number" || !Number.isInteger(stepNo) || stepNo < 1) {
      fail(`${path}[${index}].step`, "必須是正整數");
    }
    return {
      id: `${idPrefix}-${stepNo}`,
      title: readString(entry.title, `${path}[${index}].title`),
      body: readString(entry.body, `${path}[${index}].body`),
    };
  });
}

function parseChoices(prompt: string): { prompt: string; choices: Choice[] } {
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

const JUDGE_CHOICES: Choice[] = [
  { id: "對", label: "對" },
  { id: "錯", label: "錯" },
];

function readItem(value: unknown, path: string): TestItem {
  if (!isRecord(value)) fail(path, "測試題格式不正確");
  const zhType = readString(value.questionType, `${path}.questionType`).trim();
  const questionType = QUESTION_TYPE_FROM_ZH[zhType];
  if (!questionType) fail(`${path}.questionType`, `未能對應題型「${zhType}」`);
  const originalPrompt = readString(value.prompt, `${path}.prompt`);
  let prompt = originalPrompt;
  let choices: Choice[] | undefined;

  if (questionType === "choice") {
    const parsed = parseChoices(originalPrompt);
    if (parsed.choices.length < 2) fail(path, "選擇題至少要有兩個選項");
    prompt = parsed.prompt || originalPrompt;
    choices = parsed.choices;
  } else if (questionType === "judge") {
    choices = JUDGE_CHOICES;
  }

  const item: TestItem = {
    id: readString(value.id, `${path}.id`).trim(),
    questionType,
    prompt,
    answer: readString(value.answer, `${path}.answer`).trim(),
    solution: readString(value.explain, `${path}.explain`),
  };
  if (choices) item.choices = choices;
  if (value.accept !== undefined) {
    if (!Array.isArray(value.accept) || value.accept.length === 0) {
      fail(`${path}.accept`, "如果提供，必須是非空陣列");
    }
    item.accept = value.accept.map((entry, index) => readString(entry, `${path}.accept[${index}]`).trim());
  }
  return item;
}

function readSkill(value: unknown, path: string): Skill {
  if (!isRecord(value)) fail(path, "課題格式不正確");
  if (value.grade !== "P3") fail(`${path}.grade`, "MVP 只接受 P3");
  const id = readString(value.id, `${path}.id`).trim();
  const extra = SKILL_EXTRAS[id];
  if (!extra) fail(path, `尚未設定課題「${id}」的配對關鍵字`);
  return {
    id,
    grade: "P3",
    strand: readString(value.strand, `${path}.strand`).trim(),
    topic: readString(value.topic, `${path}.topic`).trim(),
    name: readString(value.skill, `${path}.skill`).trim(),
    summary: extra.summary,
    keywords: extra.keywords,
    steps: readSteps(value.teachSteps, `${path}.teachSteps`, `${id}-step`),
    reviewSteps: readSteps(value.reviewStepsShort, `${path}.reviewStepsShort`, `${id}-review`),
    items: Array.isArray(value.testItems)
      ? value.testItems.map((item, index) => readItem(item, `${path}.testItems[${index}]`))
      : fail(`${path}.testItems`, "必須是陣列"),
  };
}

export function adaptBatch(input: unknown): Skill[] {
  if (!isRecord(input) || !Array.isArray(input.skills)) fail("root", "必須包含 skills 陣列");
  if (input.failLimit !== undefined && input.failLimit !== 3) {
    fail("failLimit", "未通過上限必須是 3");
  }
  return input.skills.map((skill, index) => readSkill(skill, `skills[${index}]`));
}
