import batch from "../content/p3/P3_skills_batch1.json";
import { adaptBatch } from "./adapt-bank";
import { validateBank } from "./bank-schema";
import type { Skill, TeachStep, TestItem } from "./types";

/**
 * Author-wording fixtures kept for grading tests.
 * A photographed question is not matched or rejected against this file.
 * The buddy guides any primary question from P1 through P6.
 */
export const bank: Skill[] = validateBank(adaptBatch(batch));

export function findSkill(skills: Skill[], id: string | null): Skill | null {
  if (!id) return null;
  return skills.find((skill) => skill.id === id) ?? null;
}

export function findItem(skills: Skill[], id: string | null): TestItem | null {
  if (!id) return null;
  for (const skill of skills) {
    const item = skill.items.find((entry) => entry.id === id);
    if (item) return item;
  }
  return null;
}

export function teachingSteps(skill: Skill, mode: "full" | "review"): TeachStep[] {
  return mode === "full" ? skill.steps : skill.reviewSteps;
}
