import type { TestItem } from "./types";

export function correctAnswerLabel(item: TestItem): string {
  if (item.questionType === "choice" || item.questionType === "judge") {
    return item.choices?.find((choice) => choice.id === item.answer)?.label ?? item.answer;
  }
  return item.unit ? `${item.answer} ${item.unit}` : item.answer;
}

export function givenAnswerLabel(item: TestItem, raw: string): string {
  if (item.questionType === "choice" || item.questionType === "judge") {
    return item.choices?.find((choice) => choice.id === raw)?.label ?? raw;
  }
  return raw;
}
