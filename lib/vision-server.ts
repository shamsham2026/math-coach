import {
  GUIDE_MODEL_MAX_ATTEMPT,
  PRACTICE_SET_MAX,
  buddyFromModel,
  dedupePractices,
  freshPractice,
  localPractice,
  localPracticeSet,
  nextPracticeReply,
  practiceFromRecord,
  promptKey,
  practicesFromRecord,
  settleGuide,
  settlePractice,
  type BuddyPlan,
  type BuddyReply,
  type PracticeItem,
  type PracticeReply,
  type PrimaryGrade,
} from "./buddy";
import { curriculumRules, gradePitch } from "./curriculum";
import {
  extractJsonObject,
  interpretModelPayload,
  messageText,
  SERVICE_UNAVAILABLE,
  TEXT_READ_ERROR,
  VISION_READ_ERROR,
  type AnalyzeResult,
} from "./analyze-result";

/** Optional OpenAI-compatible chat completions. Used only when no Gemini key is set. */
export const GATEWAY_BASE_URL = "https://ai-gateway.vercel.sh/v1";
/**
 * Confirmed on GET https://ai-gateway.vercel.sh/v1/models (2026-10-20):
 * `openai/gpt-4o-mini` accepts image input and returns text.
 */
export const DEFAULT_GATEWAY_MODEL = "openai/gpt-4o-mini";
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
/**
 * Live model page (2026-10-20): `gemini-3.5-flash-lite` accepts image input and returns text.
 * `gemini-2.0-flash` was shut down on 2026-06-01.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
/** Gemini can be slow on a cold start. */
export const MODEL_TIMEOUT_MS = 45_000;
const MAX_BYTES = 12 * 1024 * 1024;

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"]);

export type ModelProvider = "gemini" | "gateway";

export type VisionSettings = {
  provider?: ModelProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
};

export type ModelText =
  | { ok: true; text: string }
  | { ok: false; reason: "unavailable" | "empty"; detail: string };

export type ChatMessage = {
  role: "user" | "system";
  content: string | { type: string; text?: string; image_url?: { url: string } }[];
};

export type RecentTurn = {
  role: "buddy" | "kid";
  text: string;
};

/** Gateway key, then the same key under the older name. */
export function gatewayAuthToken(env: NodeJS.ProcessEnv = process.env): string {
  return env.AI_GATEWAY_API_KEY?.trim() || env.MATH_VISION_API_KEY?.trim() || "";
}

export function geminiApiKey(env: NodeJS.ProcessEnv = process.env): string {
  return env.GOOGLE_AI_API_KEY?.trim() || env.GEMINI_API_KEY?.trim() || env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || "";
}

export function visionSettings(env: NodeJS.ProcessEnv = process.env): VisionSettings {
  const gemini = geminiApiKey(env);
  if (gemini) {
    return {
      provider: "gemini",
      apiKey: gemini,
      baseUrl: GEMINI_BASE_URL,
      model: env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    };
  }
  return {
    provider: "gateway",
    apiKey: gatewayAuthToken(env),
    baseUrl: GATEWAY_BASE_URL,
    model: env.AI_GATEWAY_MODEL?.trim() || DEFAULT_GATEWAY_MODEL,
  };
}

export function usesGemini(settings: VisionSettings): boolean {
  if (settings.provider === "gemini") return true;
  if (settings.provider === "gateway") return false;
  return settings.baseUrl.includes("generativelanguage.googleapis.com");
}

/** Adult-facing reason. Never includes the API key. */
export function serviceDetail(
  provider: ModelProvider,
  status: number,
  body: string,
  source: "photo" | "text" = "photo",
): string {
  const name = provider === "gemini" ? "Gemini" : "AI Gateway";
  const failedAction = source === "text" ? "模型未能處理題目。" : "模型沒有讀到相片。";
  if (/customer_verification_required/i.test(body)) {
    return "AI Gateway 回覆 403，需要信用卡驗證（customer_verification_required）。模型沒有執行。";
  }
  if (/location is not supported/i.test(body)) {
    return `${name} 不支援目前伺服器地區的連線（HTTP ${status}）。模型沒有執行。`;
  }
  if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(body)) {
    return `${name} 拒絕請求（HTTP ${status}）。請檢查鑰匙或付款設定。${failedAction}`;
  }
  if (status === 402 || status === 429 || /RESOURCE_EXHAUSTED|quota|billing/i.test(body)) {
    return `${name} 配額或付款不足（HTTP ${status}）。${failedAction}`;
  }
  return `${name} 暫時失敗（HTTP ${status}）。${failedAction}`;
}

export function buddyVisionPrompt(): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚，同時鼓勵陪伴。學生由小一至小六。任何小學數學題都在範圍，唔好因為唔係某一級而拒絕。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    "你唔係冷冰冰嘅講課，唔係出測驗，亦唔好嚇親小朋友。但你亦唔係淨叫人「跟住下一步」嘅陪練——每提到一個步驟，都要簡短講清「點解呢步成立／點解要咁做」嘅數學道理（用該年級術語），再用問題請學生自己諗落去。",
    "學生影咗自己唔明嘅一題。抄低題目、數字同問法。",
    "只有相片清楚寫明年級（例如小三、P.3、三年級）先至 gradeConfident 設 true，grade 寫 P1 至 P6。單憑題型估唔算有信心，gradeConfident 要 false，grade 留空。",
    "如果 gradeConfident 係 true，prompts、hints、why、practices 要用該年級香港課程嘅用語同計法。",
    "教學方式係蘇格拉底式提問：用問題引小朋友自己諗，永遠唔好話佢知最終答案，亦唔好因為答錯幾次就結束。一定唔出答案——唔好寫最終答案、計算結果或中間結果數字（例如商、餘數、積），只可以用題目入面已有嘅數字。講「點解」只可以講方法／定義／檢查準則背後嘅道理，唔可以用「點解」作藉口洩出最終數值。",
    "prompts 寫 4 至 5 句「專家厚引導」。每句必須跟公式「做咩＋點解＋一句問」：1）釐清題意：先講出你讀到嘅題目（數字＋問咩，例如「我見到呢條係 91 ÷ 8，要搵商同餘數。」），再問一條有明確答案嘅問題（例如係咪、二選一、第一個數字係幾多）；點解要先分清先至揀運算；第一句絕對唔可以係「你見到咩？」「你見到邊幾個數字？」呢類空泛問題——小朋友唔知要答乜；2）揀方法／點名概念：用對數學術語（例如被除數同除數、分子同分母、單位進率、周界或平行線性質）；點解呢題用呢種方法（講概念道理，唔講結果）；3）步驟骨架＋道理：例如直式除法由最高位開始——點解（位值／先處理最大份）；加減直式由個位算起——點解（滿十進一／退一當十）；分數通分——點解（等份一樣大先可以直接加減）；唔寫出中間數；4）檢查準則＋道理：例如餘數一定細過除數——點解（否則仲可以再分多一份）；應用題睇單位同合理性；請佢講會點檢查；5）（可選）收窄：更細嘅是非／二選一，仍然要有一句短道理，仍然唔洩答案。禁止淨係寫「跟住做…／下一步做…」而完全無「點解」。",
    "提示要分層：prompts 由淺入深——先問題意（已知同所求），再問關鍵數字同運算，最後先用唔同數字舉細例子。鼓勵要具體：讚佢做啱嗰部分，唔好淨係話「叻」。用淺白中文，數學名詞跟香港小學嗰套，按年級調節深淺。",
    "prompts 同 hints 都唔好寫答案。hints 寫 2 至 3 句：每句＝方法提示＋一句點解，唔提示數字結果。",
    "answer、accept、why 先寫正確答案同一句點解。呢三樣唔好出現喺 prompts 或 hints。why 要用香港小學用語，講「考咩概念＋點解咁做」，給內部用。",
    "practices 出 2 至 3 題同結構嘅新題，數字或情境要變，唔好抄返原題，唔好叫學生揀類型。每題 prompt 同 hint 唔好寫嗰題嘅 answer。餘數題用香港寫法，例如「商 5，餘數 3」同「5……3」。",
    "用繁體中文廣東話，專家清楚＋溫暖。睇唔清就 questionText 留空。",
    '只回 JSON：{"questionText":"","grade":"","gradeConfident":false,"prompts":["","","",""],"hints":["",""],"answer":"","accept":[""],"why":"","practices":[{"prompt":"","answer":"","accept":[""],"hint":""}]}',
  ].join("");
}

export function buddyTextPrompt(questionText: string): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚，同時鼓勵陪伴。學生由小一至小六。任何小學數學題都在範圍，唔好因為唔係某一級而拒絕。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    "你唔係冷冰冰嘅講課，唔係出測驗，亦唔好嚇親小朋友。但你亦唔係淨叫人「跟住下一步」嘅陪練——每提到一個步驟，都要簡短講清「點解呢步成立／點解要咁做」嘅數學道理（用該年級術語），再用問題請學生自己諗落去。",
    "學生打字問自己唔明嘅一題。以下就係佢打嘅題目原文，唔好改佢嘅數字同問法。",
    "只有打字內容清楚寫明年級（例如小三、P.3、三年級）先至 gradeConfident 設 true，grade 寫 P1 至 P6。單憑題型估唔算有信心，gradeConfident 要 false，grade 留空。",
    "如果 gradeConfident 係 true，prompts、hints、why、practices 要用該年級香港課程嘅用語同計法。",
    "教學方式係蘇格拉底式提問：用問題引小朋友自己諗，永遠唔好話佢知最終答案，亦唔好因為答錯幾次就結束。一定唔出答案——唔好寫最終答案、計算結果或中間結果數字（例如商、餘數、積），只可以用題目入面已有嘅數字。講「點解」只可以講方法／定義／檢查準則背後嘅道理，唔可以用「點解」作藉口洩出最終數值。",
    "prompts 寫 4 至 5 句「專家厚引導」。每句必須跟公式「做咩＋點解＋一句問」：1）釐清題意：先講出你讀到嘅題目（數字＋問咩，例如「我見到呢條係 91 ÷ 8，要搵商同餘數。」），再問一條有明確答案嘅問題（例如係咪、二選一、第一個數字係幾多）；點解要先分清先至揀運算；第一句絕對唔可以係「你見到咩？」「你見到邊幾個數字？」呢類空泛問題——小朋友唔知要答乜；2）揀方法／點名概念：用對數學術語（例如被除數同除數、分子同分母、單位進率、周界或平行線性質）；點解呢題用呢種方法（講概念道理，唔講結果）；3）步驟骨架＋道理：例如直式除法由最高位開始——點解（位值／先處理最大份）；加減直式由個位算起——點解（滿十進一／退一當十）；分數通分——點解（等份一樣大先可以直接加減）；唔寫出中間數；4）檢查準則＋道理：例如餘數一定細過除數——點解（否則仲可以再分多一份）；應用題睇單位同合理性；請佢講會點檢查；5）（可選）收窄：更細嘅是非／二選一，仍然要有一句短道理，仍然唔洩答案。禁止淨係寫「跟住做…／下一步做…」而完全無「點解」。",
    "提示要分層：prompts 由淺入深——先問題意（已知同所求），再問關鍵數字同運算，最後先用唔同數字舉細例子。鼓勵要具體：讚佢做啱嗰部分，唔好淨係話「叻」。用淺白中文，數學名詞跟香港小學嗰套，按年級調節深淺。",
    "prompts 同 hints 都唔好寫答案。hints 寫 2 至 3 句：每句＝方法提示＋一句點解，唔提示數字結果。",
    "answer、accept、why 先寫正確答案同一句點解。呢三樣唔好出現喺 prompts 或 hints。why 要用香港小學用語，講「考咩概念＋點解咁做」，給內部用。",
    "practices 出 2 至 3 題同結構嘅新題，數字或情境要變，唔好抄返原題，唔好叫學生揀類型。每題 prompt 同 hint 唔好寫嗰題嘅 answer。餘數題用香港寫法，例如「商 5，餘數 3」同「5……3」。",
    "用繁體中文廣東話，專家清楚＋溫暖。睇唔明就 questionText 留空。",
    `學生打嘅題目：${questionText}`,
    '只回 JSON：{"questionText":"","grade":"","gradeConfident":false,"prompts":["","","",""],"hints":["",""],"answer":"","accept":[""],"why":"","practices":[{"prompt":"","answer":"","accept":[""],"hint":""}]}',
  ].join("");
}

export function practiceGeneratePrompt(questionText: string, answer: string, grade?: PrimaryGrade | null): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚，同時鼓勵。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    grade ? gradePitch(grade) : "未知年級就用原題嗰種計法，唔好跳級。",
    "依住學生嗰題，出 1 題同一種結構嘅新題。數字或情境要變，唔好抄原題，唔好叫佢揀類型。",
    "prompt 同 hint 唔好寫新題嘅答案。hint 要「方法＋一句點解」。語氣專家清楚＋鼓勵。",
    `原題：${questionText}`,
    `原題答案（唔好寫入 prompt）：${answer}`,
    '只回 JSON：{"prompt":"","answer":"","accept":[""],"hint":""}',
  ].join("");
}

export function practiceSetPrompt(questionText: string, answer: string, grade: PrimaryGrade | null): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    grade ? gradePitch(grade) : "未知年級就用原題嗰種計法，唔好跳級。",
    "依住學生嗰題，出 2 至 3 題同一種結構嘅新題。數字或情境要變，每題都唔同，唔好抄原題，唔好叫佢揀類型。",
    "每題 prompt 同 hint 唔好寫嗰題嘅答案。hint 要「方法＋一句點解」。第一題嘅 hint 可以詳細啲；第二、三題嘅 hint 寫短啲，只提方法名，因為小朋友做第一題嗰陣已經用過同一個方法。餘數用「商……餘數」嘅香港寫法。",
    `原題：${questionText}`,
    `原題答案（唔好寫入 prompt）：${answer}`,
    '只回 JSON：{"practices":[{"prompt":"","answer":"","accept":[""],"hint":""}]}',
  ].join("");
}

export function pitchPrompt(plan: BuddyPlan, grade: PrimaryGrade): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚，同時鼓勵。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    gradePitch(grade),
    "小朋友已經話你知年級。用呢一級嘅用語同計法，重寫引導、提示、點解，同 2 至 3 題同結構練習。",
    "題目同答案唔好改。prompts 寫 4 至 5 句「做咩＋點解＋一句問」專家厚引導；第一句要先講出你讀到嘅題目（數字＋問咩），再問一條有明確答案嘅問題，絕對唔可以一開口就問「你見到咩？」「你見到邊幾個數字？」呢類空泛問題。prompts 同 hints 唔好寫答案。hints 每句＝方法＋一句點解。語氣專家清楚＋溫暖、廣東話。",
    `題目：${plan.questionText}`,
    `答案（只可寫入 answer、accept、why）：${plan.answer}`,
    '只回 JSON：{"questionText":"","grade":"","gradeConfident":true,"prompts":["","","",""],"hints":["",""],"answer":"","accept":[""],"why":"","practices":[{"prompt":"","answer":"","accept":[""],"hint":""}]}',
  ].join("");
}

export async function generatePracticeItem(options: {
  questionText: string;
  answer: string;
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<PracticeItem | null> {
  const local = localPractice(options.questionText, options.answer);
  const settings = options.settings ?? visionSettings();
  if (!settings.apiKey) return local;
  const text = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    json: true,
    messages: [{ role: "user", content: practiceGeneratePrompt(options.questionText, options.answer) }],
  });
  if (!text.ok) {
    console.error(text.detail);
    return local;
  }
  try {
    const raw = extractJsonObject(text.text);
    return practiceFromRecord(raw, options.questionText) ?? local;
  } catch {
    return local;
  }
}

function practiceItemsFromPayload(raw: unknown, questionText: string): PracticeItem[] {
  if (Array.isArray(raw)) return practicesFromRecord({ practices: raw }, questionText);
  if (typeof raw !== "object" || raw === null) return [];
  return practicesFromRecord(raw as Record<string, unknown>, questionText);
}

export async function generatePracticeSet(options: {
  questionText: string;
  answer: string;
  grade?: PrimaryGrade | null;
  have?: PracticeItem[];
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<PracticeItem[]> {
  const grade = options.grade ?? null;
  const local = localPracticeSet(options.questionText, options.answer, PRACTICE_SET_MAX);
  const fallback = dedupePractices([...(options.have ?? []), ...local]);
  const settings = options.settings ?? visionSettings();
  if (!settings.apiKey) return fallback;
  const text = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    json: true,
    messages: [{ role: "user", content: practiceSetPrompt(options.questionText, options.answer, grade) }],
  });
  if (!text.ok) {
    console.error(text.detail);
    return fallback;
  }
  try {
    const parsed = practiceItemsFromPayload(extractJsonObject(text.text), options.questionText);
    return dedupePractices([...parsed, ...fallback]);
  } catch {
    return fallback;
  }
}

/** One new similar question that is not already in `have`. */
export async function generateOneMore(options: {
  questionText: string;
  answer: string;
  grade?: PrimaryGrade | null;
  have?: PracticeItem[];
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<PracticeItem | null> {
  const have = options.have ?? [];
  const local = freshPractice(options.questionText, options.answer, have);
  const settings = options.settings ?? visionSettings();
  if (!settings.apiKey) return local;
  const text = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    json: true,
    messages: [
      {
        role: "user",
        content: practiceOneMorePrompt(
          options.questionText,
          options.answer,
          options.grade ?? null,
          have.map((item) => item.prompt),
        ),
      },
    ],
  });
  if (!text.ok) {
    console.error(text.detail);
    return local;
  }
  try {
    const parsed = practiceFromRecord(extractJsonObject(text.text), options.questionText);
    if (!parsed) return local;
    const seen = new Set(have.map((item) => promptKey(item.prompt)));
    if (seen.has(promptKey(parsed.prompt))) return local;
    return parsed;
  } catch {
    return local;
  }
}

export async function pitchPlanForGrade(options: {
  plan: BuddyPlan;
  grade: PrimaryGrade;
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<BuddyPlan> {
  const stamped: BuddyPlan = { ...options.plan, grade: options.grade, gradeConfident: true };
  const settings = options.settings ?? visionSettings();
  if (!settings.apiKey) return stamped;
  const text = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    json: true,
    messages: [{ role: "user", content: pitchPrompt(stamped, options.grade) }],
  });
  if (!text.ok) {
    console.error(text.detail);
    return stamped;
  }
  try {
    const raw = extractJsonObject(text.text);
    const record = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
    const parsed = buddyFromModel({
      ...record,
      questionText: options.plan.questionText,
      answer: options.plan.answer,
      grade: options.grade,
      gradeConfident: true,
    });
    if (!parsed) return stamped;
    return {
      ...parsed,
      questionText: options.plan.questionText,
      answer: options.plan.answer,
      grade: options.grade,
      gradeConfident: true,
      accept: parsed.accept.length > 0 ? parsed.accept : options.plan.accept,
      practices: parsed.practices.length > 0 ? parsed.practices : options.plan.practices,
    };
  } catch {
    return stamped;
  }
}

export function normalizeMediaType(value: string): string | null {
  const type = value.toLowerCase().split(";")[0]?.trim() ?? "";
  return ALLOWED_TYPES.has(type) ? type : null;
}

function geminiParts(messages: ChatMessage[]): { text?: string; inline_data?: { mime_type: string; data: string } }[] {
  const parts: { text?: string; inline_data?: { mime_type: string; data: string } }[] = [];
  for (const message of messages) {
    if (typeof message.content === "string") {
      parts.push({ text: message.content });
      continue;
    }
    for (const part of message.content) {
      if (part.type === "text" && part.text) parts.push({ text: part.text });
      const url = part.image_url?.url ?? "";
      const dataUrl = url.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i);
      if (dataUrl?.[1] && dataUrl[2]) {
        parts.push({ inline_data: { mime_type: dataUrl[1], data: dataUrl[2].replace(/\s/g, "") } });
      }
    }
  }
  return parts;
}

function geminiText(payload: unknown): string {
  if (typeof payload !== "object" || payload === null) return "";
  const candidates = (payload as { candidates?: { content?: { parts?: { text?: string }[] } }[] }).candidates;
  const parts = candidates?.[0]?.content?.parts ?? [];
  return parts.map((part) => part.text ?? "").join("").trim();
}

async function errorSnippet(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 400);
  } catch {
    return "";
  }
}

export async function completeChat(options: {
  settings: VisionSettings;
  messages: ChatMessage[];
  temperature?: number;
  json?: boolean;
  source?: "photo" | "text";
  fetchImpl?: typeof fetch;
}): Promise<ModelText> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const provider: ModelProvider = usesGemini(options.settings) ? "gemini" : "gateway";
  const temperature = options.temperature ?? 0;
  try {
    const response = usesGemini(options.settings)
      ? await fetchImpl(`${options.settings.baseUrl}/models/${options.settings.model}:generateContent`, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": options.settings.apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: geminiParts(options.messages) }],
            generationConfig: {
              temperature,
              responseMimeType: options.json ? "application/json" : "text/plain",
            },
          }),
        })
      : await fetchImpl(`${options.settings.baseUrl}/chat/completions`, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
          headers: {
            Authorization: `Bearer ${options.settings.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: options.settings.model,
            temperature,
            messages: options.messages,
          }),
        });
    if (!response.ok) {
      const snippet = await errorSnippet(response);
      console.error(`model request failed: ${provider} HTTP ${response.status}: ${snippet}`);
      return { ok: false, reason: "unavailable", detail: serviceDetail(provider, response.status, snippet, options.source) };
    }
    const payload = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
    const text = (usesGemini(options.settings) ? geminiText(payload) : messageText(payload.choices?.[0]?.message?.content)).trim();
    if (!text) return { ok: false, reason: "empty", detail: "模型有回應，但沒有文字。" };
    return { ok: true, text };
  } catch (error) {
    console.error("model request threw:", error);
    return { ok: false, reason: "unavailable", detail: "連不到模型服務。模型沒有執行。" };
  }
}

export async function analyzeQuestionImage(options: {
  bytes: Uint8Array;
  mediaType: string;
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<AnalyzeResult> {
  const settings = options.settings ?? visionSettings();
  const mediaType = normalizeMediaType(options.mediaType);
  if (options.bytes.byteLength === 0) return { questionText: "", error: VISION_READ_ERROR };
  if (!mediaType) {
    return { questionText: "", error: VISION_READ_ERROR, detail: "相片格式唔支援。請用 JPG、PNG、WebP 或 HEIC。" };
  }
  if (options.bytes.byteLength > MAX_BYTES) {
    return { questionText: "", error: VISION_READ_ERROR, detail: "相片太大。請揀細張啲再試。" };
  }
  if (!settings.apiKey) {
    return {
      questionText: "",
      error: SERVICE_UNAVAILABLE,
      detail: "未設定 GEMINI_API_KEY。模型沒有執行。",
    };
  }

  const dataUrl = `data:${mediaType};base64,${Buffer.from(options.bytes).toString("base64")}`;
  const ask = () => completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    json: true,
    messages: [
      {
        role: "user",
        content: [
          { type: "text", text: buddyVisionPrompt() },
          { type: "image_url", image_url: { url: dataUrl } },
        ],
      },
    ],
  });
  let content = await ask();
  // One automatic retry when the model timed out, the network dropped,
  // or the model briefly failed (HTTP 5xx). A 400 from a bad image is
  // not retried: it would fail the same way, so it still fails fast.
  if (!content.ok && content.reason === "unavailable" && /連不到|暫時失敗（HTTP 5/.test(content.detail)) content = await ask();
  if (!content.ok) {
    if (content.reason === "unavailable") console.error(content.detail);
    if (content.reason === "unavailable") {
      return { questionText: "", error: SERVICE_UNAVAILABLE, detail: content.detail };
    }
    return { questionText: "", error: VISION_READ_ERROR };
  }

  try {
    return interpretModelPayload(extractJsonObject(content.text));
  } catch {
    return { questionText: "", error: VISION_READ_ERROR };
  }
}

/**
 * Typed question (no photo, no OCR). The typed text is the question: it is
 * forced into the returned plan, so the child is never guided on a different
 * question from the one they typed.
 */
export async function analyzeQuestionText(options: {
  questionText: string;
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<AnalyzeResult> {
  const settings = options.settings ?? visionSettings();
  const typed = options.questionText.trim();
  if (!typed || typed.length > 500) {
    return { questionText: "", error: TEXT_READ_ERROR };
  }
  if (!settings.apiKey) {
    return {
      questionText: "",
      error: SERVICE_UNAVAILABLE,
      detail: "未設定 GEMINI_API_KEY。模型沒有執行。",
    };
  }

  const ask = () =>
    completeChat({
      settings,
      fetchImpl: options.fetchImpl,
      json: true,
      source: "text",
      messages: [{ role: "user", content: buddyTextPrompt(typed) }],
    });
  let content = await ask();
  // One automatic retry when the model timed out, the network dropped,
  // or the model briefly failed (HTTP 5xx). A 400 from a bad question is
  // not retried: it would fail the same way, so it still fails fast.
  if (!content.ok && content.reason === "unavailable" && /連不到|暫時失敗（HTTP 5/.test(content.detail)) content = await ask();
  if (!content.ok) {
    if (content.reason === "unavailable") console.error(content.detail);
    if (content.reason === "unavailable") {
      return { questionText: "", error: SERVICE_UNAVAILABLE, detail: content.detail };
    }
    return { questionText: "", error: TEXT_READ_ERROR };
  }

  try {
    const result = interpretModelPayload(extractJsonObject(content.text));
    if (!result.plan) return { questionText: "", error: TEXT_READ_ERROR };
    return { questionText: typed, plan: { ...result.plan, questionText: typed } };
  } catch {
    return { questionText: "", error: TEXT_READ_ERROR };
  }
}

export function practiceOneMorePrompt(
  questionText: string,
  answer: string,
  grade: PrimaryGrade | null,
  seenPrompts: string[],
): string {
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    grade ? gradePitch(grade) : "未知年級就用原題嗰種計法，唔好跳級。",
    "小朋友已經做啱手上嘅題。再出 1 題同一種結構嘅新題。數字或情境要變，唔好抄原題，亦唔好重複下面已出過嘅題。",
    "prompt 同 hint 唔好寫新題嘅答案、計算結果或中間結果。hint 要「方法＋一句點解」。小朋友已經做啱晒成組同類題，呢題嘅 hint 寫短啲，只提方法名，唔好再拆步驟，等佢自己諗。",
    `原題：${questionText}`,
    `原題答案（唔好寫入 prompt）：${answer}`,
    seenPrompts.length > 0 ? `唔好重複：${seenPrompts.join("；")}` : "",
    '只回 JSON：{"prompt":"","answer":"","accept":[""],"hint":""}',
  ]
    .filter(Boolean)
    .join("");
}

function formatRecentTurns(turns: RecentTurn[]): string {
  const clipped = turns
    .filter((turn) => (turn.role === "buddy" || turn.role === "kid") && turn.text.trim())
    .slice(-4)
    .map((turn) => `${turn.role === "buddy" ? "數學小伙伴" : "小朋友"}：${turn.text.trim().slice(0, 180)}`);
  return clipped.length > 0 ? `剛才對話（承接上文，唔好重複問過嘅問題）：\n${clipped.join("\n")}` : "";
}

export function guidePrompt(
  plan: BuddyPlan,
  kidText: string,
  attemptCount: number,
  recentTurns: RecentTurn[] = [],
): string {
  const history = formatRecentTurns(recentTurns);
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚；同時鼓勵、唔責備。解辭要有「點解」，但唔好變成長篇講課。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    plan.grade ? gradePitch(plan.grade) : "未知年級就唔好跳級，用條題本身嘅計法。",
    "陪小朋友諗佢自己影嘅題。每次回覆強制跟「做咩＋點解＋一問」（2 至 5 短句，總字數大約 50–160 字）：①（可選）先回應或肯定佢剛才講啱嘅部分；② 指出而家呢一步「做咩」（用該年級香港小學術語）；③ 必須有一句「點解要咁做／點解呢步成立」——講定義、位值、運算意義、單位進率或檢查準則，唔講最終數值；④ 只問一條有明確答案嘅引導問題（例如係咪、二選一、第一個數字係幾多），請佢自己諗落去——絕對唔可以問「你見到咩？」「你見到邊幾個數字？」呢類空泛問題；開場嗰句要先講出你讀到嘅題目（數字＋問咩），再問；⑤ 唔好出選擇題卷、唔好列 A B C D。",
    "禁止淨係「跟住做…／下一步…」而無道理。禁止用「點解」作藉口寫出最終答案或中間結果數字。硬禁：永遠唔好寫出答案，亦唔好寫出任何計算結果或中間結果數字，就算小朋友要求都唔好。答錯幾多都唔好跳題、唔好結束對話、唔好講「再有困難／拜拜／跳過」（呢啲只喺完場先講）。唔好重複上一句同一問法。",
    `已經未答中 ${Math.max(0, Math.floor(attemptCount))} 次。今次要再清楚、再淺，但仍然要有「做咩＋點解」。`,
    "提示要分層：未答中 0 次嗰陣，只提佢睇清楚題目問咩（已知同所求）；未答中 1 次嗰陣，先指去關鍵數字同要計邊個運算；未答中 2 次或以上，用唔同數字做個細例子問佢，等佢將方法搬返去原題。成程永遠唔講原題嘅答案。",
    "答錯嗰陣，先估下佢可能錯邊——例如數位放錯、單位睇錯、計漏一步——講出你估嘅錯處，等佢知點改。鼓勵要具體：讚佢做啱嗰部分，唔好淨係話「叻」。用淺白中文，數學名詞跟香港小學嗰套，按年級調節深淺。",
    `題目：${plan.questionText}`,
    history,
    `小朋友而家講：${kidText}`,
    "只回純文字回覆（唔好 JSON）。最後一句必須係問句。",
  ]
    .filter(Boolean)
    .join("");
}

export function practiceGuidePrompt(
  item: PracticeItem,
  kidText: string,
  attemptCount: number,
  grade: PrimaryGrade | null = null,
  recentTurns: RecentTurn[] = [],
): string {
  const history = formatRecentTurns(recentTurns);
  return [
    "你係數學小伙伴，溫暖又專業嘅香港小學數學學習小伙伴——語氣似數學專家：清楚、準確、唔扮幼稚；同時鼓勵、唔責備。",
    curriculumRules(),
    "只用純文字，唔好用 LaTeX、$ 符號、markdown 或粗體。直式除法跟香港小學方法：由最高位（十位或百位）開始除，唔好話由個位開始。",
    grade ? gradePitch(grade) : "未知年級就用條題本身嘅計法，唔好跳級。",
    "小朋友而家做緊同類練習題，答錯咗或需要指引。每次回覆強制跟「做咩＋點解＋一問」（2 至 4 短句，總字數大約 50–160 字）：先肯定合理部分，點出呢一步做咩同點解成立，再用一條有明確答案嘅問題（例如係咪、二選一、第一個數字係幾多）帶佢自己計，唔可以問「你見到咩？」呢類空泛問題。",
    "硬禁：永遠唔好寫出呢題嘅答案、商、餘數或任何中間結果數字。唔好講「再有困難／拜拜／跳過」。",
    `已經未答中 ${Math.max(0, Math.floor(attemptCount))} 次。今次要再清楚、再淺，仍然要有「做咩＋點解」。`,
    "提示要分層：未答中 0 次嗰陣，只提佢睇清楚題目問咩；未答中 1 次嗰陣，先指去關鍵數字同要計邊個運算；未答中 2 次或以上，用唔同數字做個細例子問佢，等佢將方法搬返去呢題。成程永遠唔講呢題嘅答案。小朋友已經答啱過原題先至嚟到呢度，提示要短啲，唔好再由最淺問起——直接指去關鍵數字或運算，等佢自己諗多啲。",
    "答錯嗰陣，先估下佢可能錯邊——例如數位放錯、單位睇錯、計漏一步——講出你估嘅錯處，等佢知點改。鼓勵要具體：讚佢做啱嗰部分，唔好淨係話「叻」。用淺白中文，數學名詞跟香港小學嗰套，按年級調節深淺。",
    `練習題：${item.prompt}`,
    item.hint ? `可用切入點（唔好直接照抄答案）：${item.hint}` : "",
    history,
    `小朋友而家寫：${kidText}`,
    "只回純文字回覆（唔好 JSON）。最後一句必須係問句。",
  ]
    .filter(Boolean)
    .join("");
}

export async function guideWithModel(options: {
  plan: BuddyPlan;
  kidText: string;
  attemptCount: number;
  recentTurns?: RecentTurn[];
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<BuddyReply> {
  const settings = options.settings ?? visionSettings();
  const lastBuddyText = options.recentTurns?.filter((turn) => turn.role === "buddy").at(-1)?.text ?? "";
  const local = settleGuide(options.plan, options.attemptCount, options.kidText, "", lastBuddyText);
  // Early misses (0..GUIDE_MODEL_MAX_ATTEMPT) may still call the model for do-plus-why guidance.
  // Later misses stay on the local ladder so the next question gets smaller and the chat cannot end.
  if (!settings.apiKey || local.correct || options.attemptCount > GUIDE_MODEL_MAX_ATTEMPT) return local;

  const modelText = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    temperature: 0.3,
    source: "text",
    messages: [
      {
        role: "user",
        content: guidePrompt(options.plan, options.kidText, options.attemptCount, options.recentTurns),
      },
    ],
  });
  if (!modelText.ok) {
    if (modelText.reason === "unavailable") console.error(modelText.detail);
    return local;
  }
  return settleGuide(options.plan, options.attemptCount, options.kidText, modelText.text, lastBuddyText);
}

export async function practiceGuideWithModel(options: {
  item: PracticeItem;
  kidText: string;
  attemptCount: number;
  askAnswer?: boolean;
  isLast?: boolean;
  grade?: PrimaryGrade | null;
  recentTurns?: RecentTurn[];
  settings?: VisionSettings;
  fetchImpl?: typeof fetch;
}): Promise<PracticeReply> {
  const isLast = options.isLast === true;
  const askAnswer = options.askAnswer === true;
  const local = nextPracticeReply(options.item, options.attemptCount, options.kidText, askAnswer, isLast);
  const settings = options.settings ?? visionSettings();
  if (!settings.apiKey || local.correct || local.advance || local.done || askAnswer || options.attemptCount > GUIDE_MODEL_MAX_ATTEMPT) {
    return local;
  }

  const modelText = await completeChat({
    settings,
    fetchImpl: options.fetchImpl,
    temperature: 0.3,
    messages: [
      {
        role: "user",
        content: practiceGuidePrompt(options.item, options.kidText, options.attemptCount, options.grade ?? null, options.recentTurns),
      },
    ],
  });
  if (!modelText.ok) {
    if (modelText.reason === "unavailable") console.error(modelText.detail);
    return local;
  }
  return settlePractice(options.item, options.attemptCount, options.kidText, modelText.text, isLast);
}
