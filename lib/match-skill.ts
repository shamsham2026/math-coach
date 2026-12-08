import type { Keyword, QuestionType, Skill } from "./types";

export type SkillSuggestion = {
  skillId: string;
  reason: string;
};

function matches(keyword: Keyword, text: string): boolean {
  if (!keyword.regex) return text.includes(keyword.text);
  try {
    return new RegExp(keyword.text, "i").test(text);
  } catch {
    return false;
  }
}

export function suggestSkill(text: string, bank: Skill[]): SkillSuggestion | null {
  const source = text.trim();
  if (!source) return null;

  const scored = bank.map((skill) => {
    let score = 0;
    let reason = "";
    let reasonWeight = -1;
    for (const keyword of skill.keywords) {
      if (!matches(keyword, source)) continue;
      score += keyword.weight;
      if (keyword.weight > reasonWeight) {
        reasonWeight = keyword.weight;
        reason = keyword.label ?? keyword.text;
      }
    }
    return { skillId: skill.id, score, reason };
  });

  scored.sort((left, right) => right.score - left.score);
  const top = scored[0];
  const second = scored[1];
  if (!top || top.score < 2) return null;
  if (second && second.score === top.score) return null;
  return { skillId: top.skillId, reason: top.reason };
}

export function suggestQuestionType(text: string): QuestionType | null {
  const source = text.trim();
  if (!source) return null;
  if (/判斷|對／錯|對\/錯/.test(source)) return "judge";
  if (/哪一|下列|選出|邊項|邊個|邊句/.test(source)) return "choice";
  if (/[□＿_]|填上|括號/.test(source)) return "fill";
  if (/多少/.test(source) && /[有買共每盒排]/.test(source) && source.length >= 12) {
    return "word";
  }
  if (/多少|等於|=|＝/.test(source)) return "calculation";
  return null;
}
