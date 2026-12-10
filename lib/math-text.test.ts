import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeAnswer } from "./answers";
import { answerMatches, buddyFromModel, nextPracticeReply } from "./buddy";
import { mathPieces, prettyMath } from "./math-text";

test("keypad and typed forms of the same answer match", () => {
  const same = (a: string, b: string) => assert.equal(normalizeAnswer(a), normalizeAnswer(b), `${a} vs ${b}`);
  same("11……3", "11...3");
  same("11……3", "11 餘 3");
  same("91÷8＝11……3", "11……3");
  same("3⁄4", "3/4");
  same("2×3", "2x3");
  same("2×3", "2*3");
  same("5−2", "5-2");
});

test("tapping 11……3 is graded right on a 91÷8 practice item, and the reply has no answer", () => {
  const item = { prompt: "91 ÷ 8 =", answer: "11……3", accept: ["11餘3"], hint: "由最高位開始除。" };
  const right = nextPracticeReply(item, 0, "11……3", false, false);
  assert.equal(right.correct, true);
  const wrong = nextPracticeReply(item, 0, "10……11", false, false);
  assert.equal(wrong.correct, false);
  assert.equal(/11……3|餘3/.test(wrong.reply), false);
  const plan = buddyFromModel({ questionText: "91 ÷ 8 =", prompts: ["我見到呢條係 91 ÷ 8，要搵商同餘數。第一個數字係 91，啱唔啱？", "想搵咩？"], answer: "商 11，餘數 3", accept: ["11……3"] })!;
  assert.equal(answerMatches(plan, "11……3"), true);
});

test("the screen never shows x or / as operators", () => {
  assert.equal(prettyMath("2x3"), "2×3");
  assert.equal(prettyMath("3/4"), "3⁄4");
  assert.deepEqual(mathPieces("1⁄2+1"), [{ kind: "fraction", top: "1", bottom: "2" }, { kind: "text", text: "+1" }]);
});
