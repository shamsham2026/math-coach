import assert from "node:assert/strict";
import { test } from "node:test";
import { demoFromQuestion, VISUAL_ITEM_CAP } from "./visual-demo";

function drawn(demo: ReturnType<typeof demoFromQuestion>): number {
  return demo.groups.reduce((sum, group) => sum + group.count, 0) + demo.leftover;
}

test("remainder division draws lilies in buckets without stating the answer", () => {
  const demo = demoFromQuestion("有 23 朵百合，每 4 朵放一桶。求商和餘數。");
  assert.equal(demo.kind, "share");
  assert.equal(demo.shape, "lily");
  assert.equal(demo.groups.length, 5);
  assert.equal(demo.groups[0]?.count, 4);
  assert.equal(demo.leftover, 3);
  assert.equal(demo.caption.includes("23"), true);
  assert.equal(demo.caption.includes("4"), true);
  assert.equal(demo.caption.includes("答案"), false);
  assert.equal(demo.caption.includes("商"), false);
  assert.equal(demo.caption.includes("餘"), false);
  assert.ok(drawn(demo) <= VISUAL_ITEM_CAP);
});

test("a division sign uses the same grouped picture", () => {
  const demo = demoFromQuestion("23÷4，求商同餘數。");
  assert.equal(demo.kind, "share");
  assert.equal(demo.leftover, 3);
  assert.equal(demo.caption.includes("答案"), false);
});

test("a large division does not draw the remainder as if it were the whole picture", () => {
  const demo = demoFromQuestion("100÷3，求商和餘數。");
  assert.equal(demo.kind, "share");
  assert.equal(demo.leftover, 0);
  assert.ok(drawn(demo) <= VISUAL_ITEM_CAP);
  assert.equal(demo.caption.includes("一部分"), true);
  assert.equal(demo.caption.includes("商"), false);
});

test("addition and fractions get their own pictures", () => {
  const join = demoFromQuestion("8＋5＝？");
  assert.equal(join.kind, "join");
  assert.deepEqual(
    join.groups.map((group) => group.count),
    [8, 5],
  );
  const pies = demoFromQuestion("1/2 + 1/4 = ?");
  assert.equal(pies.kind, "fractions");
  assert.equal(pies.pies.length, 2);
  assert.equal(pies.pies[0]?.parts, 2);
  assert.equal(pies.caption.includes("答案"), false);
});

test("an unknown question still gets a count picture", () => {
  const demo = demoFromQuestion("小明有幾多本書？");
  assert.equal(demo.kind, "count");
  assert.equal(demo.groups[0]?.count, 5);
  assert.equal(demo.caption, "數一數");
});
