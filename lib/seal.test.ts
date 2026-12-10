import assert from "node:assert/strict";
import { test } from "node:test";
import { buddyFromModel } from "./buddy";
import { sealPlan, unsealPlanRecord } from "./seal";

test("the plan sent to the browser carries no answer, and the server can restore it", () => {
  const plan = buddyFromModel({
    questionText: "91 ÷ 8 =",
    prompts: ["我見到呢條係 91 ÷ 8，要搵商同餘數。第一個數字係 91，啱唔啱？", "條題想你搵咩？", "下一步可以點？"],
    hints: ["諗吓 8 的幾多倍接近 91。"],
    answer: "11……3",
    accept: ["11餘3"],
    why: "8×11＝88，91−88＝3。",
    practices: [{ prompt: "75 ÷ 6 =", answer: "12……3", accept: ["12餘3"], hint: "諗吓 6 的倍數。" }],
  })!;
  const sent = sealPlan(plan);
  const wire = JSON.stringify(sent);
  assert.equal(/11|餘3|12……3|88/.test(wire.replace(sent.sealed ?? "", "").replace(/"sealed":"[^"]*"/g, "")), false);
  const back = buddyFromModel(unsealPlanRecord(JSON.parse(wire)));
  assert.equal(back?.answer, "11……3");
  assert.equal(back?.practices[0]?.answer, "12……3");
});
