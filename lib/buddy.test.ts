import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buddyFromModel,
  closeLine,
  CONTINUE_INVITE,
  freshPractice,
  GUIDE_MODEL_MAX_CHARS,
  guideLeaksAnswer,
  guideLeaksResult,
  localPracticeSet,
  nextBuddyReply,
  nextPracticeReply,
  PRACTICE_CHEER_AFTER_TRIES,
  SAFE_PROMPTS,
  SESSION_CLOSE,
  settleGuide,
  settlePractice,
  successLine,
} from "./buddy";

const division = buddyFromModel({
  questionText: "計算：23÷4＝？寫出商同餘數。",
  prompts: ["我見到呢條係 23 ÷ 4，要搵商同餘數。第一個數字係 23，啱唔啱？", "條題想你寫出邊兩樣？", "你會先搵商，定先搵餘數？"],
  hints: ["諗吓 4 的幾多倍接近 23，又未超過。"],
  answer: "商 5，餘數 3",
  accept: ["5……3"],
  why: "4×5＝20，23−20＝3。",
});

test("a short number already in the question is not treated as giving the answer away", () => {
  assert.equal(guideLeaksAnswer("3 同 4，係咪呢兩個數字？", "3", "3+4＝？"), false);
  assert.equal(guideLeaksAnswer("答案係 3。", "3", "3+4＝？"), true);
});

test("prompts that contain the answer are replaced with thinking questions", () => {
  const plan = buddyFromModel({
    questionText: "計算：23÷4＝？寫出商同餘數。",
    prompts: ["答案係商 5，餘數 3。", "商係 5，餘數係 3。"],
    hints: ["答案係商 5，餘數 3"],
    answer: "商 5，餘數 3",
    accept: [],
    why: "4×5＝20。",
  });
  assert.ok(plan);
  assert.deepEqual(plan.prompts, [...SAFE_PROMPTS]);
  for (const line of [...plan.prompts, ...plan.hints]) {
    assert.equal(line.includes("商 5"), false);
    assert.equal(guideLeaksAnswer(line, plan.answer, plan.questionText), false);
  }
});

test("wrong tries and requests stay questions; the answer is never said", () => {
  assert.ok(division);
  const replies = [];
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const reply = nextBuddyReply(division, attempt, String(attempt), false);
    assert.equal(reply.reveal, false);
    assert.equal(reply.correct, false);
    assert.equal(reply.reply.includes("答案係"), false);
    assert.equal(/商 ?5|餘數 ?3|5……3|再有困難|遲啲再諗/.test(reply.reply), false);
    replies.push(reply.reply);
  }
  for (let index = 1; index < replies.length; index += 1) {
    assert.notEqual(replies[index], replies[index - 1]);
  }
  assert.match(replies[0] ?? "", /邊兩樣/);
  assert.match(replies[6] ?? "", /問淺少少/);
  assert.match(replies[6] ?? "", /點解|被除數|最高位|第一個數字|加、減、乘/);
  assert.equal(replies.every((reply) => !reply.includes("你見到")), true);

  const lost = nextBuddyReply(division, 0, "唔知", false);
  assert.equal(lost.reveal, false);
  assert.equal(lost.correct, false);
  assert.notEqual(lost.reply, replies[0]);
  assert.match(lost.reply, /先搵商|問淺少少|點解|被除數/);
  assert.match(lost.reply, /第二個數字係 4，啱唔啱？/);
  assert.equal(lost.reply.includes("你見到"), false);

  const asked = nextBuddyReply(division, 0, "", true);
  assert.equal(asked.reveal, false);
  assert.equal(asked.reply.includes("答案係"), false);

  const found = nextBuddyReply(division, 9, "5...3", false);
  assert.equal(found.correct, true);
  assert.equal(found.reveal, true);
  assert.match(found.reply, /你搵到/);
  assert.equal(/商 ?5|餘數 ?3|5……3/.test(found.reply), false);
});

test("a practice question that already states its answer is dropped", () => {
  const plan = buddyFromModel({
    questionText: "計算：23÷4＝？寫出商同餘數。",
    prompts: ["我見到呢條係 23 ÷ 4，要搵商同餘數。第一個數字係 23，啱唔啱？", "條題想你寫出邊兩樣？"],
    hints: ["諗吓 4 的幾多倍接近 23。"],
    answer: "商 5，餘數 3",
    accept: [],
    why: "",
    practice: { prompt: "答案係商 6，餘數 1。", answer: "商 6，餘數 1", accept: [], hint: "答案係商 6，餘數 1" },
  });
  assert.ok(plan);
  assert.equal(plan.practices.length, 0);
});

test("a grade is kept only when the photo read is confident", () => {
  const unsure = buddyFromModel({
    questionText: "計算：23÷4＝？寫出商同餘數。",
    prompts: ["我見到呢條係 23 ÷ 4，要搵商同餘數。第一個數字係 23，啱唔啱？", "條題想你寫出邊兩樣？"],
    hints: ["諗吓 4 的幾多倍接近 23。"],
    answer: "商 5，餘數 3",
    accept: [],
    why: "",
    grade: "小三",
    gradeConfident: false,
  });
  assert.equal(unsure?.grade, null);

  const sure = buddyFromModel({
    questionText: "計算：23÷4＝？寫出商同餘數。",
    prompts: ["我見到呢條係 23 ÷ 4，要搵商同餘數。第一個數字係 23，啱唔啱？", "條題想你寫出邊兩樣？"],
    hints: ["諗吓 4 的幾多倍接近 23。"],
    answer: "商 5，餘數 3",
    accept: [],
    why: "",
    grade: "三年級",
    gradeConfident: true,
  });
  assert.equal(sure?.grade, "P3");
  assert.equal(sure?.gradeConfident, true);
});

test("a correct practice answer cheers, and the last one invites another question", () => {
  const line = successLine();
  assert.equal(line.includes("？"), false);
  assert.match(line, /好叻/);
  assert.equal(line.includes("拜拜"), false);
  assert.equal(line.includes("再有困難"), false);
  assert.equal(CONTINUE_INVITE.includes("再有困難"), false);
  assert.match(CONTINUE_INVITE, /再做多一題/);
  assert.match(CONTINUE_INVITE, /影一題/);
  const goodbye = closeLine();
  assert.equal(goodbye, SESSION_CLOSE);
  assert.match(goodbye, /再有困難先搵我啦/);
});

test("ten wrong practice answers never advance or reveal", () => {
  const item = {
    prompt: "計算：17÷5＝？寫出商同餘數。",
    answer: "商 3，餘數 2",
    accept: ["3……2"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const replies: string[] = [];
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const reply = nextPracticeReply(item, attempt, String(attempt), false, true);
    assert.equal(reply.correct, false);
    assert.equal(reply.advance, false);
    assert.equal(reply.done, false);
    assert.equal(reply.reveal, false);
    assert.equal(/商 ?3|餘數 ?2|3……2|再有困難|遲啲再諗/.test(reply.reply), false);
    replies.push(reply.reply);
  }
  for (let index = 1; index < replies.length; index += 1) {
    assert.notEqual(replies[index], replies[index - 1]);
  }
  assert.match(replies[4] ?? "", /問淺少少/);
  const solved = nextPracticeReply(item, 10, "3...2", false, true);
  assert.equal(solved.correct, true);
  assert.equal(solved.advance, true);
  assert.equal(solved.done, true);
  assert.match(solved.reply, /再做多一題/);
});

test("a fresh practice question is not one the child already saw", () => {
  const seen = localPracticeSet("8＋5＝？", "13");
  const extra = freshPractice("8＋5＝？", "13", seen);
  assert.ok(extra);
  assert.equal(seen.some((item) => item.prompt === extra.prompt), false);
  assert.equal(extra.prompt.includes(extra.answer), false);
});

test("offline practice makes two or three questions of the same type", () => {
  const items = localPracticeSet("8＋5＝？", "13");
  assert.equal(items.length >= 2 && items.length <= 3, true);
  assert.equal(new Set(items.map((item) => item.prompt)).size, items.length);
  for (const item of items) {
    assert.equal(item.prompt.includes(item.answer), false);
  }
});

test("an early model answer is replaced with a thinking prompt", () => {
  assert.ok(division);
  const settled = settleGuide(division, 0, "嗯", `答案係 ${division.answer}`);
  assert.equal(settled.reveal, false);
  assert.equal(settled.reply.includes(division.answer), false);
});

test("model text loses LaTeX and markdown, and long division starts from the highest place", async () => {
  const { cleanModelText } = await import("./buddy");
  assert.equal(cleanModelText("話我知 $9$ 除以 $8$ 嘅 **商**"), "話我知 9 除以 8 嘅 商");
  assert.equal(cleanModelText("\\(91 \\div 8\\)"), "91 ÷ 8");
  assert.equal(/由個位/.test(cleanModelText("用直式由個位開始除")), false);
  assert.match(cleanModelText("用直式由個位開始除"), /最高位/);
  assert.equal(cleanModelText("直式由最高位開始——點解唔由個位起？"), "直式由最高位開始——點解唔由個位起？");
  assert.equal(cleanModelText("唔好由個位開始除"), "唔好由個位開始除");
});

test("SESSION_CLOSE is the hard-rule goodbye and CONTINUE_INVITE stays the offer-more line", () => {
  assert.match(SESSION_CLOSE, /再有困難先搵我啦/);
  assert.equal(SESSION_CLOSE.includes("再做多一題"), false);
  assert.match(CONTINUE_INVITE, /再做多一題/);
  assert.equal(CONTINUE_INVITE.includes("再有困難"), false);
  assert.equal(closeLine(), SESSION_CLOSE);
});

test("SAFE_PROMPTS each mention a reason without leaking answer numbers", () => {
  for (const line of SAFE_PROMPTS) {
    assert.match(line, /點解/);
    assert.equal(/商 ?5|餘數 ?3|5……3/.test(line), false);
  }
});

test("settleGuide accepts a why-plus-ask model reply under the new length cap", () => {
  assert.ok(division);
  const model =
    "呢題要用除法把總量分成每份一樣大——點解唔用加減？因為除法係平均分。直式會由最高位開始——點解？因為位值最大要先處理。你會先望邊一位？";
  assert.equal(model.length <= GUIDE_MODEL_MAX_CHARS, true);
  assert.match(model, /[？?]$/);
  const settled = settleGuide(division, 1, "嗯", model);
  assert.equal(settled.correct, false);
  assert.equal(settled.reveal, false);
  assert.equal(settled.reply, model);
  assert.equal(/商 ?5|餘數 ?3/.test(settled.reply), false);
});

test("settleGuide rejects model text that states quotient or remainder not in the question", () => {
  assert.ok(division);
  const leaked = settleGuide(division, 0, "嗯", "商係 5，餘數係 3，啱唔啱？");
  assert.equal(leaked.reveal, false);
  assert.equal(/商 ?5|餘數 ?3/.test(leaked.reply), false);
  assert.equal(guideLeaksResult("商係 5，餘數係 3。", division.answer, division.questionText), true);
});

test("a wrong answer is diagnosed when the slip can be guessed, and near misses are praised", () => {
  assert.ok(division);
  // Copied a number straight from the question instead of calculating.
  const copied = nextBuddyReply(division, 0, "4", false);
  assert.equal(copied.correct, false);
  assert.match(copied.reply, /題目畀你嘅/);

  const addition = buddyFromModel({
    questionText: "8＋5＝？",
    prompts: ["我見到呢條係 8＋5，要將兩個數加埋。第一個數字係 8，啱唔啱？", "條題想你計到咩？", "你覺得第一步可以做咩？"],
    hints: ["兩個數加埋就係答案。"],
    answer: "13",
    accept: [],
    why: "8＋5＝13。",
  });
  assert.ok(addition);
  // Off by exactly one place value (a decimal point slipped one place).
  const tens = buddyFromModel({
    questionText: "10＋15＝？",
    prompts: ["我見到呢條係 10＋15，要將兩個數加埋。第一個數字係 10，啱唔啱？", "條題想你計到咩？", "你覺得第一步可以做咩？"],
    hints: ["兩個數加埋就係答案。"],
    answer: "25",
    accept: [],
    why: "10＋15＝25。",
  });
  assert.ok(tens);
  const place = nextBuddyReply(tens, 0, "2.5", false);
  assert.equal(place.correct, false);
  assert.match(place.reply, /數位差咗一位/);
  // One away from the answer — praised for being close, not just told wrong.
  const close = nextBuddyReply(addition, 0, "12", false);
  assert.equal(close.correct, false);
  assert.match(close.reply, /好接近喇/);
  // A plain wrong number gets the ordinary encouragement lead, no guess.
  const plain = nextBuddyReply(addition, 0, "3", false);
  assert.equal(plain.correct, false);
  assert.match(plain.reply, /肯試已經好叻/);
  assert.equal(/題目畀你嘅|數位差咗一位|好接近喇/.test(plain.reply), false);
});

test("a late miss offers a small example with different numbers, never the answer", () => {
  assert.ok(division);
  const late = nextBuddyReply(division, 9, "9", false);
  assert.equal(late.correct, false);
  assert.match(late.reply, /另一組數字/);
  assert.equal(/商 ?5|餘數 ?3|5……3/.test(late.reply), false);
});

test("saying 我唔識 breaks the question into the smallest steps, and trying again is praised", () => {
  assert.ok(division);
  const lost = nextBuddyReply(division, 0, "我唔識", false);
  assert.equal(lost.correct, false);
  assert.match(lost.reply, /唔識唔緊要/);
  assert.match(lost.reply, /最簡單嗰步/);
  const keptTrying = nextBuddyReply(division, 3, "5...3", false);
  assert.equal(keptTrying.correct, true);
  assert.match(keptTrying.reply, /唔放棄/);
  assert.match(keptTrying.reply, /你搵到/);

  const item = {
    prompt: "計算：17÷5＝？寫出商同餘數。",
    answer: "商 3，餘數 2",
    accept: ["3……2"],
    hint: "先搵商，再睇剩低幾多。",
  };
  const solvedAfterTries = nextPracticeReply(item, 2, "3...2", false, false);
  assert.equal(solvedAfterTries.correct, true);
  assert.equal(solvedAfterTries.reply, PRACTICE_CHEER_AFTER_TRIES);
});

test("settlePractice accepts a why-plus-ask reply and rejects non-questions or leaks", () => {
  const item = {
    prompt: "計算：17÷5＝？寫出商同餘數。",
    answer: "商 3，餘數 2",
    accept: ["3……2"],
    hint: "由最高位試除搵商，再睇餘數細過除數。",
  };
  const valid = "先睇 17 入面有幾個 5——點解？因為除法係平均分，餘數仲要細過除數。你覺得商最接近幾多？";
  const accepted = settlePractice(item, 0, "2", valid, false);
  assert.equal(accepted.correct, false);
  assert.equal(accepted.reply, valid);

  const noQuestion = settlePractice(item, 0, "2", "先搵商，再睇剩低幾多。", false);
  assert.notEqual(noQuestion.reply, "先搵商，再睇剩低幾多。");

  const leaked = settlePractice(item, 0, "2", "商係 3，餘數係 2，明唔明？", false);
  assert.equal(/商 ?3|餘數 ?2/.test(leaked.reply), false);
});

test("guideLeaksResult catches same-number result, Chinese numerals, and split fractions", () => {
  assert.equal(guideLeaksResult("結果等於 5，啱唔啱？", "5", "25 ÷ 5 = ?"), true);
  assert.equal(guideLeaksResult("邊個係除數？係 25 定 5？", "5", "25 ÷ 5 = ?"), false);
  assert.equal(guideLeaksResult("商係五，餘數係三，啱唔啱？", "商 5，餘數 3", "23÷4＝？"), true);
  assert.equal(guideLeaksResult("我哋一齊分步睇。", "商 1，餘數 3", "23÷4＝？"), false);
  assert.equal(guideLeaksResult("分子係 1，分母係 4，明唔明？", "1/4", "3/4 - 1/2 = ?"), true);
});

test("sub-step replies and smaller warm-up examples do not scold or get harder", () => {
  assert.ok(division);
  const conceptReply = nextBuddyReply(division, 0, "除法", false, "呢題係加、減、乘，定除？");
  assert.equal(conceptReply.correct, false);
  assert.equal(/題目畀你嘅|差少少/.test(conceptReply.reply), false);
  assert.match(conceptReply.reply, /線索/);

  const numberSubStep = nextBuddyReply(division, 0, "23", false, "邊個係被除數？");
  assert.equal(/題目畀你嘅/.test(numberSubStep.reply), false);

  const late = nextBuddyReply(division, 9, "9", false);
  assert.match(late.reply, /另一組數字/);
  assert.equal(/27÷4/.test(late.reply), false);
  assert.match(late.reply, /9÷4/);
});
