import assert from "node:assert/strict";
import { test } from "node:test";
import { SERVICE_UNAVAILABLE, TEXT_READ_ERROR, VISION_READ_ERROR } from "./analyze-result";
import { analyzeQuestionImage, analyzeQuestionText, buddyTextPrompt, buddyVisionPrompt, generatePracticeItem, guidePrompt, guideWithModel, normalizeMediaType, practiceGuidePrompt, practiceGuideWithModel, practiceOneMorePrompt, practiceSetPrompt, visionSettings } from "./vision-server";
import { buddyFromModel, GUIDE_MODEL_MAX_ATTEMPT } from "./buddy";

const settings = { apiKey: "test-key", baseUrl: "https://vision.example", model: "test-model" };
const png = Uint8Array.from([1, 2, 3, 4]);

const fraction = {
  questionText: "1/2 + 1/4 = ?",
  prompts: ["我見到呢條係 1/2 + 1/4，要將兩個分數加埋。第一個分數係 1/2，啱唔啱？", "條題想你計到咩？", "你覺得第一步可以做咩？"],
  hints: ["兩個分數嘅分母唔同。", "可以將 1/2 變成同 1/4 一樣嘅分母。"],
  answer: "3/4",
  accept: ["0.75"],
  why: "1/2 等於 2/4，加 1/4 就係 3/4。",
  practice: {
    prompt: "1/3 + 1/6 = ?",
    answer: "1/2",
    accept: ["3/6"],
    hint: "先變成同分母。",
  },
};

test("gateway key and the vision alias call the AI Gateway", () => {
  const gateway = visionSettings({
    AI_GATEWAY_API_KEY: "gw-test",
    MATH_VISION_API_KEY: "other-key",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(gateway.apiKey, "gw-test");
  assert.equal(gateway.baseUrl, "https://ai-gateway.vercel.sh/v1");
  assert.equal(gateway.model, "openai/gpt-4o-mini");
  assert.equal(gateway.model.includes("/"), true);

  const alias = visionSettings({
    MATH_VISION_API_KEY: "vision-key",
    MATH_VISION_BASE_URL: "https://api.openai.com/v1",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(alias.apiKey, "vision-key");
  assert.equal(alias.baseUrl, "https://ai-gateway.vercel.sh/v1");
  assert.equal(alias.model, "openai/gpt-4o-mini");

  const missing = visionSettings({} as unknown as NodeJS.ProcessEnv);
  assert.equal(missing.apiKey, "");
});

test("a photo becomes thinking prompts, not a lecture or a skill match", async () => {
  let called = 0;
  const result = await analyzeQuestionImage({
    bytes: png,
    mediaType: "image/png",
    settings,
    fetchImpl: async (input, init) => {
      called += 1;
      assert.equal(String(input), "https://vision.example/chat/completions");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer test-key");
      const body = String(init?.body);
      assert.equal(body.includes("test-key"), false);
      assert.equal(body.includes("有餘除法"), false);
      assert.equal(body.includes("唔好寫答案") || body.includes("一定唔出答案") || body.includes("唔好寫最終答案"), true);
      assert.equal(body.includes("同結構"), true);
      assert.equal(buddyVisionPrompt().includes("課題"), false);
      return Response.json({
        choices: [{ message: { content: JSON.stringify(fraction) } }],
      });
    },
  });

  assert.equal(called, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.questionText, "1/2 + 1/4 = ?");
  assert.equal(result.plan?.prompts[0], "我見到呢條係 1/2 + 1/4，要將兩個分數加埋。第一個分數係 1/2，啱唔啱？");
  assert.equal(result.plan?.prompts[0]?.includes("3/4"), false);
  assert.equal(result.plan?.grade, null);
  assert.equal(result.plan?.practices[0]?.prompt, "1/3 + 1/6 = ?");
  assert.equal(result.plan?.practices[0]?.prompt.includes("1/2"), false);
  assert.equal(buddyVisionPrompt().includes("直式"), true);
  assert.equal(buddyVisionPrompt().includes("教育局"), true);
  assert.equal(buddyVisionPrompt().includes("點解") || buddyVisionPrompt().includes("做咩"), true);
  assert.equal(buddyVisionPrompt().includes("專家"), true);
  assert.equal(buddyVisionPrompt().includes("唔好寫答案") || buddyVisionPrompt().includes("一定唔出答案"), true);
  assert.equal("skillId" in result, false);
  assert.equal("lesson" in result, false);
});

test("typed text becomes thinking prompts without a photo", async () => {
  let called = 0;
  const result = await analyzeQuestionText({
    questionText: "1/2 + 1/4 = ?",
    settings,
    fetchImpl: async (input, init) => {
      called += 1;
      assert.equal(String(input), "https://vision.example/chat/completions");
      const body = String(init?.body);
      assert.equal(body.includes("1/2 + 1/4"), true);
      assert.equal(body.includes("有餘除法"), false);
      assert.equal(body.includes("唔好寫答案") || body.includes("一定唔出答案") || body.includes("唔好寫最終答案"), true);
      assert.equal(buddyTextPrompt("1/2 + 1/4 = ?").includes("課題"), false);
      assert.equal(buddyTextPrompt("1/2 + 1/4 = ?").includes("數學小伙伴"), true);
      return Response.json({
        choices: [{ message: { content: JSON.stringify(fraction) } }],
      });
    },
  });

  assert.equal(called, 1);
  assert.equal(result.error, undefined);
  assert.equal(result.questionText, "1/2 + 1/4 = ?");
  assert.equal(result.plan?.questionText, "1/2 + 1/4 = ?");
  assert.equal(result.plan?.prompts[0], "我見到呢條係 1/2 + 1/4，要將兩個分數加埋。第一個分數係 1/2，啱唔啱？");
  assert.equal(result.plan?.prompts[0]?.includes("3/4"), false);
});

test("typed text that is not a question is a retry, not a photo error", async () => {
  const result = await analyzeQuestionText({
    questionText: "今天天氣很好。",
    settings,
    fetchImpl: async () =>
      Response.json({
        choices: [{ message: { content: '{"questionText":"今天天氣很好。","skillId":"p6-algebra"}' } }],
      }),
  });
  assert.equal(result.plan, undefined);
  assert.equal(result.error, TEXT_READ_ERROR);
  assert.equal(result.error?.includes("影相"), true);
});

test("text without a question to think about is a retake", async () => {
  const result = await analyzeQuestionImage({
    bytes: png,
    mediaType: "image/jpeg",
    settings,
    fetchImpl: async () =>
      Response.json({
        choices: [{ message: { content: '{"questionText":"今天天氣很好。","skillId":"p6-algebra"}' } }],
      }),
  });
  assert.equal(result.plan, undefined);
  assert.equal(result.error, VISION_READ_ERROR);
});

test("missing vision key fails without calling the model", async () => {
  let called = 0;
  const result = await analyzeQuestionImage({
    bytes: png,
    mediaType: "image/png",
    settings: { apiKey: "", baseUrl: "https://vision.example", model: "test-model" },
    fetchImpl: async () => {
      called += 1;
      return Response.json({});
    },
  });
  assert.equal(called, 0);
  assert.equal(result.error, SERVICE_UNAVAILABLE);
  assert.match(result.detail ?? "", /沒有執行/);
  assert.equal(result.error?.includes("睇唔清"), false);
  assert.equal(result.questionText, "");
});

test("gemini is preferred over the gateway", () => {
  const gemini = visionSettings({
    GEMINI_API_KEY: "gem-test",
    AI_GATEWAY_API_KEY: "gw-test",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(gemini.provider, "gemini");
  assert.equal(gemini.apiKey, "gem-test");
  assert.equal(gemini.baseUrl, "https://generativelanguage.googleapis.com/v1beta");
  assert.equal(gemini.model, "gemini-3.5-flash-lite");

  const alias = visionSettings({
    GOOGLE_GENERATIVE_AI_API_KEY: "google-test",
    AI_GATEWAY_API_KEY: "gw-test",
  } as unknown as NodeJS.ProcessEnv);
  assert.equal(alias.provider, "gemini");
  assert.equal(alias.apiKey, "google-test");
});

test("a gemini photo uses generateContent and does not put the key in the body", async () => {
  const result = await analyzeQuestionImage({
    bytes: png,
    mediaType: "image/png",
    settings: {
      provider: "gemini",
      apiKey: "gem-secret",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta",
      model: "gemini-3.5-flash-lite",
    },
    fetchImpl: async (input, init) => {
      assert.equal(
        String(input),
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
      );
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("x-goog-api-key"), "gem-secret");
      const body = String(init?.body);
      assert.equal(body.includes("gem-secret"), false);
      assert.equal(body.includes("inline_data"), true);
      assert.equal(body.includes("小一至小六"), true);
      assert.equal(body.includes("只教小三"), false);
      assert.equal(body.includes("課題"), false);
      return Response.json({
        candidates: [{ content: { parts: [{ text: JSON.stringify(fraction) }] } }],
      });
    },
  });
  assert.equal(result.questionText, "1/2 + 1/4 = ?");
  assert.equal(result.plan?.prompts[0], "我見到呢條係 1/2 + 1/4，要將兩個分數加埋。第一個分數係 1/2，啱唔啱？");
});

test("gateway billing failure is not described as an unclear photo", async () => {
  const result = await analyzeQuestionImage({
    bytes: png,
    mediaType: "image/png",
    settings: {
      provider: "gateway",
      apiKey: "gw-test",
      baseUrl: "https://ai-gateway.vercel.sh/v1",
      model: "openai/gpt-4o-mini",
    },
    fetchImpl: async () => new Response(JSON.stringify({ error: { code: "customer_verification_required" } }), { status: 403 }),
  });
  assert.equal(result.error, SERVICE_UNAVAILABLE);
  assert.match(result.detail ?? "", /信用卡/);
  assert.match(result.detail ?? "", /沒有執行/);
  assert.equal(result.error?.includes("睇唔清"), false);
});

test("an empty photo is still a retake", async () => {
  let called = 0;
  const result = await analyzeQuestionImage({
    bytes: new Uint8Array(),
    mediaType: "image/png",
    settings,
    fetchImpl: async () => {
      called += 1;
      return Response.json({});
    },
  });
  assert.equal(called, 0);
  assert.equal(result.error, VISION_READ_ERROR);
  assert.equal(result.detail, undefined);
});

test("a follow-up without a key stays local and does not fetch", async () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  let called = 0;
  const guided = await guideWithModel({
    plan,
    kidText: "1/2",
    attemptCount: 0,
    settings: { apiKey: "", baseUrl: "https://ai-gateway.vercel.sh/v1", model: "openai/gpt-4o-mini" },
    fetchImpl: async () => {
      called += 1;
      return Response.json({});
    },
  });
  assert.equal(called, 0);
  assert.equal(guided.reveal, false);
  assert.equal(guided.reply.includes("3/4"), false);
});

test("a follow-up that blurts the answer is replaced", async () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  let model = "";
  const guided = await guideWithModel({
    plan,
    kidText: "唔知",
    attemptCount: 0,
    settings,
    fetchImpl: async (_input, init) => {
      model = String(init?.body);
      return Response.json({
        choices: [{ message: { content: "答案係 3/4。" } }],
      });
    },
  });
  assert.equal(model.includes("test-key"), false);
  assert.equal(model.includes("openai/gpt-4o-mini") || model.includes("test-model"), true);
  assert.equal(guided.reveal, false);
  assert.equal(guided.reply.includes("3/4"), false);
});

test("a similar question is generated on the gateway, or locally when there is no key", async () => {
  let called = 0;
  const generated = await generatePracticeItem({
    questionText: "8＋5＝？",
    answer: "13",
    settings,
    fetchImpl: async (input, init) => {
      called += 1;
      assert.equal(String(input), "https://vision.example/chat/completions");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("Authorization"), "Bearer test-key");
      const body = String(init?.body);
      assert.equal(body.includes("test-key"), false);
      assert.equal(body.includes("同一種結構"), true);
      return Response.json({
        choices: [{ message: { content: '{"prompt":"9＋6＝？","answer":"15","accept":[],"hint":"兩個數加埋。"}' } }],
      });
    },
  });
  assert.equal(called, 1);
  assert.equal(generated?.prompt, "9＋6＝？");
  assert.equal(generated?.prompt.includes("15"), false);

  let localCalls = 0;
  const local = await generatePracticeItem({
    questionText: "8＋5＝？",
    answer: "13",
    settings: { apiKey: "", baseUrl: "https://ai-gateway.vercel.sh/v1", model: "openai/gpt-4o-mini" },
    fetchImpl: async () => {
      localCalls += 1;
      return Response.json({});
    },
  });
  assert.equal(localCalls, 0);
  assert.equal(local?.prompt, "9＋7＝？");
  assert.equal(local?.answer, "16");
});

test("a photo read retries once after a network error", async () => {
  const { analyzeQuestionImage } = await import("./vision-server");
  let calls = 0;
  const body = JSON.stringify({
    candidates: [{ content: { parts: [{ text: JSON.stringify({ questionText: "91 ÷ 8 =", prompts: ["我見到呢條係 91 ÷ 8，要搵商同餘數。第一個數字係 91，啱唔啱？", "條題想搵咩？", "下一步點？"], hints: ["由最高位開始。"], answer: "11……3", accept: [], why: "" }) }] } }],
  });
  const fetchImpl = (async () => {
    calls += 1;
    if (calls === 1) throw new Error("timeout");
    return new Response(body, { status: 200 });
  }) as unknown as typeof fetch;
  const result = await analyzeQuestionImage({
    bytes: new Uint8Array([1, 2, 3]),
    mediaType: "image/png",
    settings: { provider: "gemini", apiKey: "test", baseUrl: "https://example.invalid", model: "m" },
    fetchImpl,
  });
  assert.equal(calls, 2);
  assert.equal(result.questionText, "91 ÷ 8 =");
});

test("buddyVisionPrompt requires do-plus-why structure and forbids answer leakage", () => {
  const prompt = buddyVisionPrompt();
  assert.match(prompt, /做咩/);
  assert.match(prompt, /點解/);
  assert.match(prompt, /專家/);
  assert.match(prompt, /蘇格拉底/);
  assert.equal(/只回一句問句/.test(prompt), false);
  assert.match(prompt, /唔好寫最終答案|一定唔出答案|唔好寫答案/);
  assert.match(prompt, /教育局/);
  assert.match(prompt, /直式/);
  assert.match(prompt, /先講出你讀到嘅題目/);
  assert.match(prompt, /有明確答案/);
});

test("guidePrompt asks for do-plus-why and no longer says only one short question", () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  const prompt = guidePrompt(plan, "唔知", 1);
  assert.match(prompt, /做咩/);
  assert.match(prompt, /點解/);
  assert.match(prompt, /專家/);
  assert.equal(/只回一句問句/.test(prompt), false);
  assert.match(prompt, /最後一句必須係問句/);
  assert.match(prompt, /再有困難/);
  assert.match(prompt, /有明確答案/);
});

test("practice prompts fade hints as the child gets more right", () => {
  assert.match(practiceSetPrompt("8＋5＝？", "13", "P3"), /第二、三題嘅 hint 寫短啲/);
  assert.match(practiceOneMorePrompt("8＋5＝？", "13", "P3", []), /hint 寫短啲/);
  const item = { prompt: "9＋6＝？", answer: "15", accept: [], hint: "兩個數加埋。" };
  assert.match(practiceGuidePrompt(item, "10", 0, "P3"), /有明確答案/);
  assert.match(practiceGuidePrompt(item, "10", 0, "P3"), /提示要短啲/);
});

test("guideWithModel may call the model when attemptCount is 1 or 2", async () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  for (const attempt of [1, 2] as const) {
    let called = 0;
    const guided = await guideWithModel({
      plan,
      kidText: "再諗吓",
      attemptCount: attempt,
      settings,
      fetchImpl: async (_input, init) => {
        called += 1;
        const body = String(init?.body);
        assert.match(body, /做咩|點解/);
        return Response.json({
          choices: [{ message: { content: "先通分——點解？分母唔同就加唔到。你會把邊個分數變？" } }],
        });
      },
    });
    assert.equal(called, 1, `attempt ${attempt} should call model`);
    assert.equal(guided.reveal, false);
    assert.equal(guided.reply.includes("3/4"), false);
    assert.match(guided.reply, /點解|通分|分母/);
  }
  assert.equal(GUIDE_MODEL_MAX_ATTEMPT, 2);
});

test("guideWithModel stays local when attemptCount is greater than 2", async () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  let called = 0;
  const guided = await guideWithModel({
    plan,
    kidText: "再諗吓",
    attemptCount: 3,
    settings,
    fetchImpl: async () => {
      called += 1;
      return Response.json({ choices: [{ message: { content: "不應被呼叫？" } }] });
    },
  });
  assert.equal(called, 0);
  assert.equal(guided.reveal, false);
  assert.equal(guided.reply.includes("3/4"), false);
});

test("guideWithModel includes recentTurns context and practiceGuideWithModel guides early misses", async () => {
  const plan = buddyFromModel(fraction);
  assert.ok(plan);
  let capturedBody = "";
  const guided = await guideWithModel({
    plan,
    kidText: "2同4",
    attemptCount: 0,
    recentTurns: [{ role: "buddy", text: "兩個分數嘅分母分別係咩？" }],
    settings,
    fetchImpl: async (_input, init) => {
      capturedBody = String(init?.body);
      return Response.json({
        choices: [{ message: { content: "啱呀，分母係 2 同 4——點解要先通分？因為等份大細一樣先可以直接加。你會點把 1/2 擴分？" } }],
      });
    },
  });
  assert.equal(capturedBody.includes("兩個分數嘅分母分別係咩？"), true);
  assert.match(guided.reply, /通分/);

  const practiceReply = await practiceGuideWithModel({
    item: fraction.practice,
    kidText: "2/9",
    attemptCount: 0,
    grade: "P5",
    recentTurns: [{ role: "buddy", text: "試吓呢題：1/3 + 1/6 = ?" }],
    settings,
    fetchImpl: async () =>
      Response.json({
        choices: [{ message: { content: "分子唔好直接加埋——點解？因為分母 3 同 6 嘅等份大細唔同，要先變成同分母。你會變邊個分數？" } }],
      }),
  });
  assert.equal(practiceReply.correct, false);
  assert.equal(practiceReply.reply.includes("1/2"), false);
  assert.match(practiceReply.reply, /同分母/);
});

test("typed question location failure explains region issue without claiming a photo error", async () => {
  const { analyzeQuestionText } = await import("./vision-server");
  const result = await analyzeQuestionText({
    questionText: "23÷4＝？",
    settings: { provider: "gemini", apiKey: "gem-key", baseUrl: "https://example.invalid", model: "m" },
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { code: 400, message: "User location is not supported for the API use." } }), {
        status: 400,
      }),
  });
  assert.match(result.detail ?? "", /地區/);
  assert.equal((result.detail ?? "").includes("相片"), false);
});

test("iPhone HEIC and HEIF photos are accepted for Gemini", () => {
  assert.equal(normalizeMediaType("image/heic"), "image/heic");
  assert.equal(normalizeMediaType("image/heif"), "image/heif");
  assert.equal(normalizeMediaType("image/bmp"), null);
});
