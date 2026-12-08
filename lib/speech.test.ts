import assert from "node:assert/strict";
import { test } from "node:test";
import { parseMuted, parseSpeechRate, pickVoice, SPEECH_RATES, speechRateValue, voiceRank } from "./speech";

test("speech rates are slow, mid, and fast", () => {
  assert.equal(SPEECH_RATES.slow, 0.7);
  assert.equal(SPEECH_RATES.normal, 1);
  assert.equal(SPEECH_RATES.fast, 1.25);
  assert.equal(speechRateValue(parseSpeechRate("slow")), 0.7);
  assert.equal(parseSpeechRate("fast"), "fast");
  assert.equal(parseSpeechRate("nope"), "normal");
  assert.equal(parseMuted("1"), true);
  assert.equal(parseMuted("0"), false);
});

test("voices prefer Hong Kong, then Taiwan, then Mainland, then any Chinese", () => {
  const voices = [
    { lang: "en-US", name: "English" },
    { lang: "zh-CN", name: "Mainland" },
    { lang: "zh-TW", name: "Taiwan" },
    { lang: "zh-HK", name: "Hong Kong" },
  ];
  assert.equal(pickVoice(voices)?.name, "Hong Kong");
  assert.equal(pickVoice(voices.filter((voice) => voice.lang !== "zh-HK"))?.name, "Taiwan");
  assert.equal(pickVoice([{ lang: "zh", name: "Generic" }])?.name, "Generic");
  assert.equal(pickVoice([{ lang: "en-GB", name: "English" }]), null);
  assert.ok(voiceRank("zh_HK") < voiceRank("zh-Hant"));
  assert.ok(voiceRank("yue-HK") < voiceRank("zh-CN"));
});
