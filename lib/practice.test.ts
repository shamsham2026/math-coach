import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeAnswer, normalizeAnswer } from "./answers";
import { bank, findItem, teachingSteps } from "./bank";
import { buddyFromModel, CONTINUE_INVITE, GRADE_ASK, PRACTICE_CHEER, SESSION_CLOSE, type BuddyPlan } from "./buddy";
import { createInitialState, transition, visibleUncheckedCount, type SessionEvent, type SessionState } from "./machine";
import { SAMPLE_QUESTIONS } from "./examples";
import { suggestQuestionType, suggestSkill } from "./match-skill";
import { parseSession } from "./session-storage";

const division = buddyFromModel({
  questionText: "計算：23÷4＝？寫出商同餘數。",
  prompts: ["我見到呢條係 23 ÷ 4，要搵商同餘數。第一個數字係 23，啱唔啱？", "條題想你寫出邊兩樣？", "你會先搵商，定先搵餘數？"],
  hints: ["諗吓 4 的幾多倍接近 23，又未超過。"],
  answer: "商 5，餘數 3",
  accept: ["5……3"],
  why: "4×5＝20，23−20＝3。",
  grade: "P3",
  gradeConfident: true,
})!;

function apply(state: SessionState, events: SessionEvent[]): SessionState {
  for (const event of events) {
    state = transition(state, event);
    assert.ok(visibleUncheckedCount(state) <= 1);
  }
  return state;
}

function begin(plan: BuddyPlan = division): SessionState {
  return apply(createInitialState(), [
    { type: "START" },
    { type: "SET_PHOTO", hasPhoto: true, photoName: "question.jpg" },
    { type: "START_BUDDY", plan },
  ]);
}

test("bank is the P3 batch-1 skills, with author wording kept", () => {
  assert.deepEqual(
    bank.map((skill) => skill.id),
    ["p3-div-remainder", "p3-weight-gkg", "p3-parallel-lines"],
  );
  for (const skill of bank) {
    assert.equal(skill.grade, "P3");
    assert.equal(skill.steps.length, 4);
    assert.ok(skill.reviewSteps.length >= 1);
    assert.equal(teachingSteps(skill, "review").length, skill.reviewSteps.length);
    assert.ok(skill.items.length >= 6);
  }
  assert.equal(
    bank[0]?.steps[0]?.body,
    "除法係把一堆平均分成幾份，或每份有幾個。先問：被除數裏面有幾個除數？",
  );
});

test("sample questions suggest the matching skill", () => {
  const expected = ["p3-div-remainder", "p3-weight-gkg", "p3-parallel-lines"];
  const types = ["calculation", "calculation", "choice"] as const;
  SAMPLE_QUESTIONS.forEach((sample, index) => {
    assert.equal(suggestSkill(sample.text, bank)?.skillId, expected[index]);
    assert.equal(suggestQuestionType(sample.text), types[index]);
  });
  assert.equal(suggestSkill("", bank), null);
});

test("grades remainder forms, units, choices, and true or false", () => {
  const remainder = findItem(bank, "div-t1");
  assert.ok(remainder);
  assert.equal(gradeAnswer(remainder, "商 5，餘數 3"), true);
  assert.equal(gradeAnswer(remainder, "5...3"), true);
  assert.equal(gradeAnswer(remainder, "0"), false);
  assert.equal(normalizeAnswer("5...3"), normalizeAnswer("5……3"));

  const grams = findItem(bank, "wt-t1");
  assert.ok(grams);
  assert.equal(gradeAnswer(grams, "3000 g"), true);
  assert.equal(gradeAnswer(grams, "3"), false);

  const choice = findItem(bank, "div-t5");
  assert.ok(choice);
  assert.equal(gradeAnswer(choice, "A"), true);
  assert.equal(gradeAnswer(choice, "B"), false);

  const judge = findItem(bank, "pl-t2");
  assert.ok(judge);
  assert.equal(gradeAnswer(judge, "對"), true);
  assert.equal(gradeAnswer(judge, "錯"), false);
});

test("a photo opens with a thinking question and does not state the answer", () => {
  const state = begin();
  assert.equal(state.phase, "buddy");
  assert.equal(state.confirmedText, division.questionText);
  assert.equal(state.turns[0]?.role, "buddy");
  assert.equal(state.turns[0]?.text, division.prompts[0]);
  assert.equal(state.turns[0]?.text.includes(division.answer), false);
  assert.equal(state.revealed, false);
  assert.equal(visibleUncheckedCount(state), 0);
});

test("one wrong try does not reveal the answer", () => {
  const state = apply(begin(), [{ type: "GUIDE", text: "0" }]);
  assert.equal(state.revealed, false);
  assert.equal(state.attemptCount, 1);
  const last = state.turns.at(-1);
  assert.equal(last?.role, "buddy");
  assert.equal(last?.text.includes(division.answer), false);
});

test("many wrong tries stay on the same question and get shallower", () => {
  let state = begin();
  const misses = Array.from({ length: 10 }, (_, index) => ({ type: "GUIDE" as const, text: String(index) }));
  state = apply(state, misses);
  assert.equal(state.revealed, false);
  assert.equal(state.stage, "guide");
  assert.equal(state.attemptCount, 10);
  assert.equal(state.turns.some((turn) => turn.role === "buddy" && /商 5|餘數 3|答案係|再有困難|遲啲再諗/.test(turn.text)), false);
  const buddyLines = state.turns.filter((turn) => turn.role === "buddy").map((turn) => turn.text);
  for (let index = 1; index < buddyLines.length; index += 1) {
    assert.notEqual(buddyLines[index], buddyLines[index - 1]);
  }
  assert.match(buddyLines.at(-1) ?? "", /問淺少少/);

  const forced = apply(begin(), [
    { type: "GUIDE", text: "0", verdict: { reply: "我哋跳過呢題。答案係商 5，餘數 3。", reveal: true, correct: false } },
  ]);
  assert.equal(forced.revealed, false);
  assert.equal(forced.stage, "guide");
  assert.equal(/商 5|餘數 3|跳過|答案係/.test(forced.turns.at(-1)?.text ?? ""), false);

  const asked = apply(begin(), [{ type: "ASK_ANSWER" }]);
  assert.equal(asked.revealed, false);
  assert.equal(asked.stage, "guide");
  assert.equal(/商 5|餘數 3|答案係/.test(asked.turns.at(-1)?.text ?? ""), false);

  const askedTwice = apply(asked, [{ type: "ASK_ANSWER" }]);
  assert.notEqual(askedTwice.turns.at(-1)?.text, asked.turns.at(-1)?.text);
});

test("a right answer is confirmed without waiting for three tries", () => {
  const state = apply(begin(), [{ type: "GUIDE", text: "5...3" }]);
  assert.equal(state.revealed, true);
  assert.match(state.turns.at(-1)?.text ?? "", /你搵到/);
});

test("an early model answer is not shown", () => {
  const state = apply(begin(), [{ type: "GUIDE", text: "嗯", reply: `所以答案係 ${division.answer}。` }]);
  assert.equal(state.revealed, false);
  assert.equal(state.turns.at(-1)?.text.includes(division.answer), false);
});

test("a plan that cannot guide stays on the upload screen", () => {
  const broken = buddyFromModel({ questionText: "今天天氣很好。", prompts: [], answer: "" });
  assert.equal(broken, null);
  let state = apply(createInitialState(), [{ type: "START" }]);
  state = apply(state, [
    {
      type: "START_BUDDY",
      plan: {
        questionText: "",
        grade: null,
        gradeConfident: false,
        prompts: [],
        hints: [],
        answer: "",
        accept: [],
        why: "",
        practices: [],
      },
    },
  ]);
  assert.equal(state.phase, "upload");
  assert.equal(state.plan, null);
});

test("another photo clears the conversation instead of stacking one", () => {
  let state = apply(begin(), [{ type: "GUIDE", text: "0" }]);
  assert.equal(state.turns.length > 1, true);
  state = apply(state, [{ type: "NEW_QUESTION" }]);
  assert.equal(state.phase, "upload");
  assert.equal(state.plan, null);
  assert.equal(state.turns.length, 0);
  assert.equal(state.revealed, false);
});

test("after the photographed question, two or three similar questions come one at a time", () => {
  const first = {
    prompt: "計算：17÷5＝？寫出商同餘數。",
    answer: "商 3，餘數 2",
    accept: ["3……2"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const second = {
    prompt: "計算：26÷5＝？寫出商同餘數。",
    answer: "商 5，餘數 1",
    accept: ["5……1"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const withPractice = buddyFromModel({
    questionText: division.questionText,
    prompts: division.prompts,
    hints: division.hints,
    answer: division.answer,
    accept: division.accept,
    why: division.why,
    grade: "P3",
    gradeConfident: true,
    practices: [first, second],
  });
  assert.ok(withPractice);
  let state = apply(begin(withPractice), [{ type: "GUIDE", text: "5...3" }]);
  assert.equal(state.stage, "practice");
  assert.equal(visibleUncheckedCount(state), 1);
  assert.equal(state.practice?.prompt, first.prompt);
  assert.equal(state.turns.at(-1)?.text.includes(first.prompt), true);
  assert.equal(state.turns.at(-1)?.text.includes(first.answer), false);
  assert.equal(state.turns.filter((turn) => turn.text.includes(second.prompt)).length, 0);

  state = apply(state, [{ type: "PRACTICE", text: "0" }]);
  assert.equal(state.stage, "practice");
  assert.equal(visibleUncheckedCount(state), 1);
  assert.equal(state.practice?.prompt, first.prompt);
  assert.equal(state.turns.at(-1)?.text.includes(first.answer), false);
  assert.equal(state.turns.at(-1)?.text.includes("再有困難"), false);

  state = apply(state, [{ type: "PRACTICE", text: "3...2" }]);
  assert.equal(state.stage, "practice");
  assert.equal(state.practice?.prompt, second.prompt);
  assert.equal(state.turns.at(-2)?.text, PRACTICE_CHEER);
  assert.equal(state.turns.at(-1)?.text.includes(second.prompt), true);
  assert.equal(state.turns.at(-1)?.text.includes("再有困難"), false);

  state = apply(state, [
    { type: "PRACTICE", text: "5...1", reply: "你真係好叻呀！我哋再講多次點解，然後再出三題俾你，想唔想而家再試？" },
  ]);
  assert.equal(state.stage, "offerMore");
  assert.equal(visibleUncheckedCount(state), 0);
  assert.equal(state.turns.at(-1)?.text, CONTINUE_INVITE);
  assert.match(state.turns.at(-1)?.text ?? "", /再做多一題/);
  assert.match(state.turns.at(-1)?.text ?? "", /影一題/);
  assert.equal(state.turns.at(-1)?.text.includes("再有困難"), false);
  assert.equal(state.turns.filter((turn) => turn.text === CONTINUE_INVITE).length, 1);

  state = apply(state, [{ type: "MORE_PRACTICE" }]);
  assert.equal(state.stage, "needOneMore");
  const third = {
    prompt: "計算：25÷6＝？寫出商同餘數。",
    answer: "商 4，餘數 1",
    accept: ["4……1"],
    hint: "先搵商，再睇剩低幾多。",
  };
  state = apply(state, [{ type: "APPEND_PRACTICE", item: third }]);
  assert.equal(state.stage, "practice");
  assert.equal(state.practice?.prompt, third.prompt);
  assert.equal(state.turns.at(-1)?.text.includes(first.prompt), false);
  assert.equal(state.turns.at(-1)?.text.includes(third.answer), false);
});

test("a stuck practice answer stays on that question without the answer", () => {
  const first = {
    prompt: "計算：17÷5＝？寫出商同餘數。",
    answer: "商 3，餘數 2",
    accept: ["3……2"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const second = {
    prompt: "計算：26÷5＝？寫出商同餘數。",
    answer: "商 5，餘數 1",
    accept: ["5……1"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const withPractice = buddyFromModel({
    questionText: division.questionText,
    prompts: division.prompts,
    hints: division.hints,
    answer: division.answer,
    accept: division.accept,
    why: division.why,
    grade: "P3",
    gradeConfident: true,
    practices: [first, second],
  })!;
  let state = apply(begin(withPractice), [{ type: "GUIDE", text: "5...3" }]);
  assert.equal(state.stage, "practice");
  const misses = Array.from({ length: 10 }, (_, index) => ({ type: "PRACTICE" as const, text: String(index) }));
  state = apply(state, misses);
  assert.equal(state.stage, "practice");
  assert.equal(visibleUncheckedCount(state), 1);
  assert.equal(state.practice?.prompt, first.prompt);
  assert.equal(state.attemptCount, 10);
  const buddyLines = state.turns.filter((turn) => turn.role === "buddy").map((turn) => turn.text);
  assert.equal(/答案係|商 3|3……2|再有困難|遲啲再諗/.test(buddyLines.join("\n")), false);
  assert.equal(state.turns.filter((turn) => turn.text.includes(first.prompt)).length, 1);
  assert.match(buddyLines.at(-1) ?? "", /問淺少少/);
  for (let index = 1; index < buddyLines.length; index += 1) {
    assert.notEqual(buddyLines[index], buddyLines[index - 1]);
  }

  const skipped = apply(state, [
    { type: "PRACTICE", text: "9", verdict: { reply: "唔緊要，下一題。", reveal: false, correct: false, advance: true, done: false } },
  ]);
  assert.equal(skipped.practice?.prompt, first.prompt);
  assert.equal(skipped.stage, "practice");
});

test("an unknown grade is asked before teaching, then the chosen grade is used", () => {
  const raw = buddyFromModel({
    questionText: division.questionText,
    prompts: division.prompts,
    hints: division.hints,
    answer: division.answer,
    accept: division.accept,
    why: division.why,
    grade: "P4",
    gradeConfident: false,
  });
  assert.ok(raw);
  assert.equal(raw.grade, null);
  let state = begin(raw);
  assert.equal(state.stage, "askGrade");
  assert.equal(state.turns[0]?.text, GRADE_ASK);
  assert.equal(state.turns.some((turn) => turn.text === division.prompts[0]), false);

  state = apply(state, [{ type: "BEGIN_GUIDE", plan: { ...raw, grade: "P4", gradeConfident: true } }]);
  assert.equal(state.stage, "guide");
  assert.equal(state.plan?.grade, "P4");
  assert.equal(state.turns.at(-1)?.text, division.prompts[0]);
  assert.equal(state.turns[0]?.text, GRADE_ASK);
});

test("reloading remembers the question text but not the photo itself", () => {
  const saved = begin();
  const restored = parseSession({ ...saved, hasPhoto: true, photoName: "board.jpg" });
  assert.ok(restored);
  assert.equal(restored.hasPhoto, false);
  assert.equal(restored.photoName, null);
  assert.equal(restored.photoMissingAfterReload, true);
  assert.equal(restored.confirmedText, saved.confirmedText);
  assert.equal(JSON.stringify(restored).includes("data:image"), false);
});

test("session close line appears only on bye wording, not during guiding", () => {
  assert.match(SESSION_CLOSE, /再有困難先搵我啦/);
  let state = begin();
  const misses = Array.from({ length: 8 }, (_, index) => ({ type: "GUIDE" as const, text: String(index) }));
  state = apply(state, misses);
  assert.equal(state.stage, "guide");
  assert.equal(state.turns.some((turn) => turn.text.includes("再有困難")), false);
  assert.equal(state.turns.some((turn) => turn.text === SESSION_CLOSE), false);
  assert.equal(CONTINUE_INVITE.includes("再有困難"), false);

  const ignored = apply(state, [{ type: "FINISH_SESSION" }]);
  assert.equal(ignored.stage, "guide");
  assert.equal(ignored.turns.some((turn) => turn.text === SESSION_CLOSE), false);

  const finished = apply(
    apply(begin(), [{ type: "GUIDE", text: "5...3" }, { type: "BEGIN_PRACTICE", items: [] }]),
    [{ type: "FINISH_SESSION" }],
  );
  assert.equal(finished.stage, "bye");
  assert.equal(finished.turns.at(-1)?.text, SESSION_CLOSE);
});
