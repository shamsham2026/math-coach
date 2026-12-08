import {
  QUESTION_TYPES,
  type Choice,
  type Keyword,
  type QuestionType,
  type Skill,
  type TeachStep,
  type TestItem,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(path: string, message: string): never {
  throw new Error(`題庫 ${path}：${message}`);
}

function readString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    fail(path, "必須是非空白文字");
  }
  return value.trim();
}

function readQuestionType(value: unknown, path: string): QuestionType {
  if (typeof value !== "string" || !QUESTION_TYPES.includes(value as QuestionType)) {
    fail(path, "題型必須是 calculation、fill、choice、word 或 judge");
  }
  return value as QuestionType;
}

function readKeyword(value: unknown, path: string): Keyword {
  if (!isRecord(value)) fail(path, "關鍵字格式不正確");
  const text = readString(value.text, `${path}.text`);
  if (typeof value.weight !== "number" || value.weight <= 0) {
    fail(`${path}.weight`, "必須是大於 0 的數字");
  }
  const keyword: Keyword = { text, weight: value.weight };
  if (value.regex !== undefined) {
    if (typeof value.regex !== "boolean") fail(`${path}.regex`, "必須是布林值");
    keyword.regex = value.regex;
    if (value.regex) {
      try {
        new RegExp(text);
      } catch {
        fail(`${path}.text`, "正規表達式無法使用");
      }
    }
  }
  if (value.label !== undefined) {
    keyword.label = readString(value.label, `${path}.label`);
  }
  return keyword;
}

function readStep(value: unknown, path: string): TeachStep {
  if (!isRecord(value)) fail(path, "教學步驟格式不正確");
  const step: TeachStep = {
    id: readString(value.id, `${path}.id`),
    title: readString(value.title, `${path}.title`),
    body: readString(value.body, `${path}.body`),
  };
  if (value.example !== undefined) {
    step.example = readString(value.example, `${path}.example`);
  }
  return step;
}

function readChoice(value: unknown, path: string): Choice {
  if (!isRecord(value)) fail(path, "選項格式不正確");
  return {
    id: readString(value.id, `${path}.id`),
    label: readString(value.label, `${path}.label`),
  };
}

function readItem(value: unknown, path: string): TestItem {
  if (!isRecord(value)) fail(path, "測試題格式不正確");
  const item: TestItem = {
    id: readString(value.id, `${path}.id`),
    questionType: readQuestionType(value.questionType, `${path}.questionType`),
    prompt: readString(value.prompt, `${path}.prompt`),
    answer: readString(value.answer, `${path}.answer`),
    solution: readString(value.solution, `${path}.solution`),
  };
  if (value.unit !== undefined && value.unit !== "") {
    item.unit = readString(value.unit, `${path}.unit`);
  }
  if (value.accept !== undefined) {
    if (!Array.isArray(value.accept) || value.accept.length === 0) {
      fail(`${path}.accept`, "如果提供，必須是非空陣列");
    }
    item.accept = value.accept.map((entry, index) =>
      readString(entry, `${path}.accept[${index}]`),
    );
  }
  if (item.questionType === "choice" || item.questionType === "judge") {
    if (!Array.isArray(value.choices) || value.choices.length < 2) {
      fail(`${path}.choices`, "選擇題或判斷題至少要有兩個選項");
    }
    item.choices = value.choices.map((entry, index) =>
      readChoice(entry, `${path}.choices[${index}]`),
    );
    const ids = new Set(item.choices.map((choice) => choice.id));
    if (ids.size !== item.choices.length) fail(`${path}.choices`, "選項編號重複");
    if (!item.choices.some((choice) => choice.id === item.answer)) {
      fail(`${path}.answer`, "正確答案必須是其中一個選項編號");
    }
  }
  return item;
}

function readSkill(value: unknown, path: string): Skill {
  if (!isRecord(value)) fail(path, "課題格式不正確");
  if (value.grade !== "P3") fail(`${path}.grade`, "MVP 只接受 P3");
  const steps = Array.isArray(value.steps)
    ? value.steps.map((step, index) => readStep(step, `${path}.steps[${index}]`))
    : fail(`${path}.steps`, "必須是陣列");
  if (steps.length < 2) fail(`${path}.steps`, "至少要有兩步教學");
  const stepIds = new Set(steps.map((step) => step.id));
  if (stepIds.size !== steps.length) fail(`${path}.steps`, "步驟編號重複");
  const reviewSteps = Array.isArray(value.reviewSteps)
    ? value.reviewSteps.map((step, index) => readStep(step, `${path}.reviewSteps[${index}]`))
    : fail(`${path}.reviewSteps`, "必須是陣列");
  if (reviewSteps.length < 1) fail(`${path}.reviewSteps`, "簡短複習至少要有一步");
  const reviewIds = new Set(reviewSteps.map((step) => step.id));
  if (reviewIds.size !== reviewSteps.length) fail(`${path}.reviewSteps`, "步驟編號重複");
  for (const id of reviewIds) {
    if (stepIds.has(id)) fail(`${path}.reviewSteps`, `編號與教學步驟重複：${id}`);
  }
  const items = Array.isArray(value.items)
    ? value.items.map((item, index) => readItem(item, `${path}.items[${index}]`))
    : fail(`${path}.items`, "必須是陣列");
  if (items.length < 5) fail(`${path}.items`, "每個課題至少要有 5 道測試變式");
  const keywords = Array.isArray(value.keywords)
    ? value.keywords.map((keyword, index) => readKeyword(keyword, `${path}.keywords[${index}]`))
    : fail(`${path}.keywords`, "必須是陣列");
  return {
    id: readString(value.id, `${path}.id`),
    grade: "P3",
    strand: readString(value.strand, `${path}.strand`),
    topic: readString(value.topic, `${path}.topic`),
    name: readString(value.name, `${path}.name`),
    summary: readString(value.summary, `${path}.summary`),
    keywords,
    steps,
    reviewSteps,
    items,
  };
}

export function validateBank(input: unknown): Skill[] {
  if (!Array.isArray(input)) fail("root", "必須是陣列");
  if (input.length < 3) fail("root", "至少要有 3 個課題");
  const skills = input.map((skill, index) => readSkill(skill, `[${index}]`));
  const skillIds = new Set(skills.map((skill) => skill.id));
  if (skillIds.size !== skills.length) fail("root", "課題編號重複");
  const itemIds = new Set<string>();
  for (const skill of skills) {
    for (const item of skill.items) {
      if (itemIds.has(item.id)) fail(skill.id, `測試題編號重複：${item.id}`);
      itemIds.add(item.id);
    }
  }
  return skills;
}
