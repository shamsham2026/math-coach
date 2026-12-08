export const QUESTION_TYPES = ["calculation", "fill", "choice", "word", "judge"] as const;

export type QuestionType = (typeof QUESTION_TYPES)[number];

export type Choice = {
  id: string;
  label: string;
};

export type TestItem = {
  id: string;
  questionType: QuestionType;
  prompt: string;
  answer: string;
  accept?: string[];
  choices?: Choice[];
  solution: string;
  unit?: string;
};

export type TeachStep = {
  id: string;
  title: string;
  body: string;
  example?: string;
};

export type Keyword = {
  text: string;
  weight: number;
  regex?: boolean;
  label?: string;
};

export type Skill = {
  id: string;
  grade: "P3";
  strand: string;
  topic: string;
  name: string;
  summary: string;
  keywords: Keyword[];
  steps: TeachStep[];
  reviewSteps: TeachStep[];
  items: TestItem[];
};

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  calculation: "計算",
  fill: "填充",
  choice: "選擇",
  word: "短應用題",
  judge: "判斷正誤",
};
