import { normalizeAnswer } from "./answers";

/**
 * There is no wrong-answer cap. A miss never skips the question, reveals a result,
 * or ends the chat. The next prompt only gets smaller.
 * Answer-checking rule (Ueda 2026-12-10): a wrong answer is never met with the
 * correct answer. It is met with encouragement first (肯試、差少少／行啱方向),
 * then a hint, then "再試下". A right answer is met with praise, then a similar
 * question. The answer is never stated, in any path.
 * Layered hints (Ueda 2026-12-10): L1 read the question carefully (what is asked);
 * L2 point at the key numbers and which operation; L3 a small example with
 * different numbers. A lost kid ("我唔識") gets the smallest steps first.
 * Concrete opening (Ueda 2026-12-10): the first line always says what the buddy
 * itself read (numbers + what is asked), then asks one question with a definite
 * answer (yes/no, either-or, what the first number is). Never open with a vague
 * "你見到咩？" — the child does not know what answer is wanted.
 * A wrong answer is diagnosed when it can be guessed confidently (copied a
 * question number; place value off by one); praise names the part that is right
 * (close to the answer; kept trying). Wording stays plain Cantonese, maths terms
 * follow the Hong Kong school set (curriculumRules), depth follows the grade.
 */
export const PRACTICE_SET_MIN = 2;
export const PRACTICE_SET_MAX = 3;

/** Model guide may run for early misses; later misses stay on local ladder. */
export const GUIDE_MODEL_MAX_ATTEMPT = 2;
/** Soft cap for settleGuide / settlePractice accepting model text (chars). */
export const GUIDE_MODEL_MAX_CHARS = 200;

export const SAFE_PROMPTS = [
  "先分清已知同所求——點解？唔分清就唔知揀邊種運算。條題畀咗咩、要你求咩？",
  "試下用香港小學術語講呢一步做咩，再講一句點解要咁做。你會點講？",
  "檢查準則都有道理：例如餘數要細過除數——點解？你會點檢查自己啱唔啱？",
] as const;

export const PRIMARY_GRADES = ["P1", "P2", "P3", "P4", "P5", "P6"] as const;
export type PrimaryGrade = (typeof PRIMARY_GRADES)[number];

export const GRADE_LABEL: Record<PrimaryGrade, string> = {
  P1: "小一",
  P2: "小二",
  P3: "小三",
  P4: "小四",
  P5: "小五",
  P6: "小六",
};

export const BUDDY_NAME = "數學小伙伴";
export const GRADE_ASK = "未睇到你讀幾年級。你而家讀邊一級？小一、小二、小三、小四、小五，定小六？撳一個大掣話我知。";
export const PRACTICE_CHEER = "你做到呢題喇，好叻！肯試肯諗就係進步。";
/** Praise when a child gets it right after several tries — names the persistence. */
export const PRACTICE_CHEER_AFTER_TRIES = "試咗咁多次都唔放棄，終於做到喇，好叻！肯試肯諗就係進步。";
/** After a correct answer, invite another similar question or a new photo. Never a hard stop. */
export const CONTINUE_INVITE = "你做到呢題喇，好叻。想再做多一題同類，定係影一題新嘅繼續？";
/** True session goodbye — only after bye / real finish, never mid-guide. */
export const SESSION_CLOSE = "你做到喇，好叻。再有困難先搵我啦。";
export const PHOTO_INVITE = "我暫時出唔到新嘅同類題。你可以再試一次，或者影一題新嘅繼續。";
export const NO_PRACTICE_LINE = "我暫時出唔到類似題。想再試一次出題，定係影一題新嘅繼續？";
export const ENCOURAGEMENT = PRACTICE_CHEER;

export type PracticeItem = {
  prompt: string;
  answer: string;
  accept: string[];
  hint: string;
  /** Server-sealed answer. The client never sees the plain answer. */
  sealed?: string;
};

export type BuddyPlan = {
  questionText: string;
  /** Set only when the photo showed the grade, or the child picked one. */
  grade: PrimaryGrade | null;
  gradeConfident: boolean;
  prompts: string[];
  hints: string[];
  answer: string;
  accept: string[];
  why: string;
  practices: PracticeItem[];
  /** Server-sealed answer, accept and why. */
  sealed?: string;
};

export type BuddyReply = {
  reply: string;
  reveal: boolean;
  correct: boolean;
};

export type PracticeReply = {
  reply: string;
  reveal: boolean;
  correct: boolean;
  /** The child answered this practice item correctly, so the next one may open. */
  advance: boolean;
  /** The queued set is finished. The reply invites another question instead of ending. */
  done: boolean;
};

/** Remove LaTeX / markdown marks so the child (and TTS) only sees plain words. */
export function plainText(value: string): string {
  return value
    .replace(/\\[()[\]]/g, "")
    .replace(/\$\$?([^$]*)\$\$?/g, "$1")
    .replace(/\$/g, "")
    .replace(/\\(?:div)\b/g, "÷")
    .replace(/\\(?:times)\b/g, "×")
    .replace(/\\(?:text|mathrm|mathbf)\{([^}]*)\}/g, "$1")
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
    .replace(/\*\*|__|`+/g, "")
    .replace(/^#+\s*/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** HK primary long division starts from the highest place, never 個位. */
export function fixDivisionOrder(value: string): string {
  const neg = "(?:唔應該|唔好|唔係|不要|不可|唔|不|勿|別)";
  return value
    .replace(new RegExp(`(${neg})?由個位(?:開始|起|嗰度)?`, "g"), (match, prefix) =>
      prefix ? match : "由最高位（例如十位或百位）開始",
    )
    .replace(new RegExp(`(${neg})?從個位(?:開始)?`, "g"), (match, prefix) =>
      prefix ? match : "由最高位（例如十位或百位）開始",
    )
    .replace(new RegExp(`(${neg})?先除個位`, "g"), (match, prefix) =>
      prefix ? match : "先除最高位",
    );
}

export function cleanModelText(value: string): string {
  return fixDivisionOrder(plainText(value));
}

function cleaned(value: unknown): string {
  return typeof value === "string" ? cleanModelText(value) : "";
}

function cleanedList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const entry of value) {
    const text = cleaned(entry);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    lines.push(text);
    if (lines.length >= max) break;
  }
  return lines;
}

const GRADE_ALIASES: Record<string, PrimaryGrade> = {
  P1: "P1",
  "P.1": "P1",
  小一: "P1",
  一年級: "P1",
  P2: "P2",
  "P.2": "P2",
  小二: "P2",
  二年級: "P2",
  P3: "P3",
  "P.3": "P3",
  小三: "P3",
  三年級: "P3",
  P4: "P4",
  "P.4": "P4",
  小四: "P4",
  四年級: "P4",
  P5: "P5",
  "P.5": "P5",
  小五: "P5",
  五年級: "P5",
  P6: "P6",
  "P.6": "P6",
  小六: "P6",
  六年級: "P6",
};

export function normalizeGrade(value: unknown): PrimaryGrade | null {
  const text = cleaned(value).toUpperCase().replace(/\s/g, "");
  const alias = GRADE_ALIASES[text] ?? GRADE_ALIASES[cleaned(value).replace(/\s/g, "")];
  return alias ?? null;
}

/** A grade counts only when the model says it is sure, or a saved plan already stored one. */
export function gradeFromRecord(record: Record<string, unknown>): PrimaryGrade | null {
  const grade = normalizeGrade(record.grade);
  if (!grade || record.gradeConfident !== true) return null;
  return grade;
}

/**
 * A guide leaks when it contains the full answer phrase.
 * A short number that is already inside the question does not count, unless the line is stating the answer.
 */
function answerPhrase(value: string): string {
  return normalizeAnswer(value).replace(/[係是為]/g, "");
}

const CN_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

function parseChineseInt(raw: string): number | null {
  if (!raw) return null;
  if (raw in CN_DIGITS) return CN_DIGITS[raw] ?? null;
  if (raw === "十") return 10;
  const tensMatch = raw.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);
  if (tensMatch) {
    const tens = tensMatch[1] ? (CN_DIGITS[tensMatch[1]] ?? 0) : 1;
    const ones = tensMatch[2] ? (CN_DIGITS[tensMatch[2]] ?? 0) : 0;
    return tens * 10 + ones;
  }
  return null;
}

function chineseResultNumbers(text: string): string[] {
  const found: string[] = [];
  const pattern = /(?:答案|結果|等於|等如|計到|得出|商|餘數|積|和|差)\s*(?:係|是|為|=|＝)?\s*([零〇一二兩三四五六七八九十]{1,3})/g;
  for (const match of text.matchAll(pattern)) {
    const parsed = parseChineseInt(match[1] ?? "");
    if (parsed !== null) found.push(String(parsed));
  }
  return found;
}

export function guideLeaksAnswer(text: string, answer: string, questionText: string): boolean {
  const phrase = answerPhrase(answer);
  if (!phrase) return false;
  const hay = answerPhrase(text);
  if (hay.includes(phrase)) {
    const shortToken = phrase.length <= 2 || /^\d{1,3}$/.test(phrase);
    const alreadyInQuestion = answerPhrase(questionText).includes(phrase);
    if (!shortToken || !alreadyInQuestion) return true;
    const stateResult = /(?:答案|結果|等於|等如|計到|得出|商|餘數|積|和|差)\s*(?:係|是|為|=|＝)?/.test(text);
    if (stateResult) return true;
  }
  const fraction = answer.normalize("NFKC").trim().match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fraction) {
    const num = fraction[1];
    const den = fraction[2];
    if (new RegExp(`分子[^\\d]{0,6}${num}\\b`).test(text) && new RegExp(`分母[^\\d]{0,6}${den}\\b`).test(text)) {
      return true;
    }
  }
  return false;
}

function numbers(value: string): string[] {
  return (value.normalize("NFKC").match(/\d+(?:\.\d+)?/g) ?? []).map((n) => n.replace(/^0+(?=\d)/, ""));
}

/** Any number in the answer that is not already in the question counts as a leak when it shows up. */
export function guideLeaksResult(text: string, answer: string, questionText: string): boolean {
  if (guideLeaksAnswer(text, answer, questionText)) return true;
  const inQuestion = new Set(numbers(questionText));
  const inText = new Set([...numbers(text), ...chineseResultNumbers(text)]);
  return numbers(answer).some((n) => !inQuestion.has(n) && inText.has(n));
}

export function sanitizeGuides(prompts: string[], answer: string, questionText: string): string[] {
  const kept = prompts.filter((prompt) => prompt.trim() && !guideLeaksResult(prompt, answer, questionText));
  if (kept.length >= 2) return kept.slice(0, 5);
  const padded = [...kept];
  for (const extra of SAFE_PROMPTS) {
    if (padded.length >= 4) break;
    if (!padded.includes(extra)) padded.push(extra);
  }
  return padded.slice(0, 5);
}

export function buddyFromModel(raw: unknown): BuddyPlan | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Record<string, unknown>;
  const questionText = cleaned(record.questionText);
  const answer = cleaned(record.answer);
  if (!questionText || !answer) return null;
  const prompts = sanitizeGuides(cleanedList(record.prompts, 6), answer, questionText);
  if (prompts.length < 2) return null;
  if (prompts.some((prompt) => guideLeaksResult(prompt, answer, questionText))) return null;
  const hints = cleanedList(record.hints, 4).filter((hint) => !guideLeaksResult(hint, answer, questionText));
  const grade = gradeFromRecord(record);
  return {
    questionText,
    grade,
    gradeConfident: grade !== null,
    prompts,
    hints: hints.length > 0 ? hints : ["先分清題目嘅已知同所求——點解？分清目標先至唔會揀錯運算方法。"],
    answer,
    accept: cleanedList(record.accept, 8),
    why: cleaned(record.why),
    practices: practicesFromRecord(record, questionText),
  };
}

const SAFE_PRACTICE_HINT = "先圈出已知數字同所求問題——點解？知道目標先至揀啱算式。";

/** One similar question. The prompt the child sees must not already state its answer. */
export function practiceFromRecord(value: unknown, questionText: string): PracticeItem | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  const prompt = cleaned(record.prompt);
  const answer = cleaned(record.answer);
  if (!prompt || !answer) return null;
  if (answerPhrase(prompt) === answerPhrase(questionText)) return null;
  if (guideLeaksAnswer(prompt, answer, prompt)) return null;
  const hint = cleaned(record.hint);
  return {
    prompt,
    answer,
    accept: cleanedList(record.accept, 8),
    hint: hint && !guideLeaksResult(hint, answer, prompt) ? hint : SAFE_PRACTICE_HINT,
  };
}

export function practicesFromRecord(record: Record<string, unknown>, questionText: string): PracticeItem[] {
  const raw = Array.isArray(record.practices) ? record.practices : record.practice ? [record.practice] : [];
  const items: PracticeItem[] = [];
  for (const entry of raw) {
    const item = practiceFromRecord(entry, questionText);
    if (!item) continue;
    if (items.some((existing) => answerPhrase(existing.prompt) === answerPhrase(item.prompt))) continue;
    items.push(item);
    if (items.length >= PRACTICE_SET_MAX) break;
  }
  return items;
}

export function dedupePractices(items: PracticeItem[]): PracticeItem[] {
  const kept: PracticeItem[] = [];
  for (const item of items) {
    if (!item.prompt.trim() || !(item.answer.trim() || item.sealed)) continue;
    if (kept.some((existing) => answerPhrase(existing.prompt) === answerPhrase(item.prompt))) continue;
    kept.push(item);
    if (kept.length >= PRACTICE_SET_MAX) break;
  }
  return kept;
}

const PRACTICE_ORDINAL = ["第一", "第二", "第三"] as const;

export function practiceInvite(item: PracticeItem, index = 1, total = 1): string {
  if (total <= 1) return `用同樣嘅方法，試吓呢題：${item.prompt}`;
  const label = PRACTICE_ORDINAL[index - 1] ?? `第 ${index}`;
  return `${label}題，用同樣嘅方法試吓：${item.prompt}`;
}

export function successLine(): string {
  return PRACTICE_CHEER;
}

export function closeLine(): string {
  return SESSION_CLOSE;
}

function practicePlan(item: PracticeItem): BuddyPlan {
  const hint = item.hint.trim() || SAFE_PRACTICE_HINT;
  return {
    questionText: item.prompt,
    grade: null,
    gradeConfident: false,
    prompts: [SAFE_PROMPTS[0], hint, SAFE_PROMPTS[1], SAFE_PROMPTS[2]],
    hints: [hint],
    answer: item.answer,
    accept: item.accept,
    why: "",
    practices: [],
  };
}

export function nextPracticeReply(
  item: PracticeItem,
  attemptsSoFar: number,
  kidText: string,
  askAnswer: boolean,
  isLast = false,
): PracticeReply {
  const plan = practicePlan(item);
  const asked = askAnswer || asksForAnswer(kidText);
  const correct = !asked && answerMatches(plan, kidText);
  if (correct) {
    return {
      reply: isLast ? CONTINUE_INVITE : attemptsSoFar >= 2 ? PRACTICE_CHEER_AFTER_TRIES : PRACTICE_CHEER,
      reveal: false,
      correct: true,
      advance: true,
      done: isLast,
    };
  }
  const reply = guideText(plan, attemptsSoFar, kidText, asked);
  return { reply, reveal: false, correct: false, advance: false, done: false };
}

export function settlePractice(
  item: PracticeItem,
  attemptsSoFar: number,
  kidText: string,
  modelText: string,
  isLast = false,
): PracticeReply {
  const local = nextPracticeReply(item, attemptsSoFar, kidText, false, isLast);
  if (local.done || local.advance || local.correct) return local;
  const model = cleanModelText(modelText);
  const lost = seemsLost(kidText);
  if (
    !model ||
    attemptsSoFar > GUIDE_MODEL_MAX_ATTEMPT ||
    lost ||
    givesUp(model) ||
    model.length > GUIDE_MODEL_MAX_CHARS ||
    !/[？?]$/.test(model)
  ) {
    return local;
  }
  if (guideLeaksResult(model, item.answer, item.prompt)) return local;
  return { ...local, reply: model, reveal: false, correct: false, advance: false, done: false };
}

/** Offline stand-in when the gateway cannot mint a similar question. */
export function localPractice(questionText: string, answer: string, offset = 0): PracticeItem | null {
  const step = Math.max(0, Math.floor(offset));
  const plus = questionText.match(/(\d+)\s*[+＋]\s*(\d+)/);
  if (plus) {
    const left = Number(plus[1]) + 1 + step;
    const right = Number(plus[2]) + 2 + step;
    return practiceFromRecord(
      {
        prompt: `${left}＋${right}＝？`,
        answer: String(left + right),
        accept: [],
        hint: "把兩部分合埋求總數，所以用加法——由個位算起，滿十就要進一。",
      },
      questionText,
    );
  }
  const minus = questionText.match(/(\d+)\s*[-－−]\s*(\d+)/);
  if (minus) {
    const left = Number(minus[1]) + 3 + step;
    const right = Number(minus[2]) + 1;
    if (left > right) {
      return practiceFromRecord(
        {
          prompt: `${left}－${right}＝？`,
          answer: String(left - right),
          accept: [],
          hint: "從總數拿走一部分（或求相差）要用減法——由個位減起，唔夠減先退一當十。",
        },
        questionText,
      );
    }
  }
  const times = questionText.match(/(\d+)\s*[×x*＊]\s*(\d+)/i);
  if (times) {
    const left = Number(times[1]) + 1 + step;
    const right = Number(times[2]);
    return practiceFromRecord(
      {
        prompt: `${left}×${right}＝？`,
        answer: String(left * right),
        accept: [],
        hint: "相同嘅數重複出現就可以用乘法——分清每組有幾多、共有幾多組，就唔使逐個加。",
      },
      questionText,
    );
  }
  const divided = questionText.match(/(\d+)\s*[÷/]\s*(\d+)/);
  if (divided && /商|餘/.test(answer)) {
    const divisor = Number(divided[2]);
    const dividend = Number(divided[1]) + divisor * (1 + step);
    if (divisor > 1 && dividend > divisor) {
      const quotient = Math.floor(dividend / divisor);
      const remainder = dividend % divisor;
      return practiceFromRecord(
        {
          prompt: `計算：${dividend}÷${divisor}＝？寫出商同餘數。`,
          answer: `商 ${quotient}，餘數 ${remainder}`,
          accept: [`${quotient}……${remainder}`],
          hint: "由最高位試除搵商，再睇剩低幾多（餘數一定細過除數），可以寫成「……」。",
        },
        questionText,
      );
    }
  }
  return null;
}

export function localPracticeSet(questionText: string, answer: string, count = PRACTICE_SET_MAX): PracticeItem[] {
  const items: PracticeItem[] = [];
  for (let offset = 0; offset < 6 && items.length < count; offset += 1) {
    const item = localPractice(questionText, answer, offset);
    if (!item) continue;
    if (items.some((existing) => existing.prompt === item.prompt)) continue;
    items.push(item);
  }
  return items;
}

/** One new similar question, skipping prompts the child has already seen. */
export function freshPractice(questionText: string, answer: string, seen: PracticeItem[]): PracticeItem | null {
  const seenKeys = new Set(seen.map((item) => promptKey(item.prompt)));
  for (let offset = 0; offset < 12; offset += 1) {
    const item = localPractice(questionText, answer, offset);
    if (!item || seenKeys.has(promptKey(item.prompt))) continue;
    return item;
  }
  return null;
}

export function isGuidablePlan(plan: BuddyPlan | null | undefined): plan is BuddyPlan {
  if (!plan) return false;
  return Boolean(
    plan.questionText.trim() &&
      (plan.answer.trim() || plan.sealed) &&
      plan.prompts.length >= 2 &&
      plan.prompts.every((prompt) => !guideLeaksResult(prompt, plan.answer, plan.questionText)),
  );
}

function acceptedForms(plan: BuddyPlan): string[] {
  return [plan.answer, ...plan.accept].map((value) => normalizeAnswer(value)).filter(Boolean);
}

export function answerMatches(plan: BuddyPlan, kidText: string): boolean {
  const given = normalizeAnswer(kidText);
  if (!given) return false;
  return acceptedForms(plan).some((expected) => given === expected || (expected.length >= 2 && given.includes(expected)));
}

function asksForAnswer(text: string): boolean {
  return /答案|話我知|告訴我|我想知|直接講/.test(text);
}

function seemsLost(text: string): boolean {
  return /唔知|唔明|唔識|不懂|不知道|不清楚|唔清楚|不會|唔會|點算|幫我|冇頭緒|無頭緒/.test(text);
}

function givesUp(text: string): boolean {
  return /再有困難|遲啲再諗|跳過|下一題|我哋完|到此|拜拜/.test(text);
}

/** Same prompt, ignoring spacing and punctuation, so a "new" question is actually new. */
export function promptKey(value: string): string {
  return answerPhrase(value);
}

function shallowSteps(questionText: string): string[] {
  const nums = numbers(questionText);
  const first = nums[0];
  const second = nums[1];
  const seen = [...new Set(nums)];
  const hasMathOperator = /[+＋\-－−×x*＊÷/]/.test(questionText);
  const steps = [
    first
      ? `我見到呢條題入面有 ${seen.join("、")} 呢幾個數字——先讀清楚題目問咩。第一個數字係 ${first}，啱唔啱？`
      : `我見到呢條題係「${questionText}」——先讀清楚題目問咩。條題問你要搵咩？`,
    second
      ? `點解要分清兩個數字？因為資料唔齊就揀唔到運算。第二個數字係 ${second}，啱唔啱？`
      : `點解要先讀清楚題目？因為知道目標先會揀啱運算。呢題要你計一個數，定寫兩樣嘢？`,
    first && second
      ? `兩個數字都分清喇：${first} 同 ${second}。呢題係加、減、乘，定除？`
      : `好，題目讀清楚喇。呢題係加、減、乘，定除？`,
  ];
  if (/[÷/]|除/.test(questionText)) {
    steps.push("呢題要用除法把總量分成每份一樣大——點解唔用加減？邊個係被除數、邊個係除數？");
    steps.push("直式由最高位開始——點解唔由個位起？因為要先處理最大份。你會先望邊一位？");
    steps.push("餘數一定細過除數——點解？因為夠除數就仲可以再分多一份。你會點檢查分得完未？");
  } else if (/[×x*＊]|乘/.test(questionText)) {
    steps.push("乘法係把幾個相同嘅數合埋——點解比逐次加更清楚？呢題係邊個數重複咗幾多次？");
  } else if (/[+＋]|加/.test(questionText)) {
    steps.push("加法係把兩部分合埋求總數——點解呢題要合埋計？你會把邊兩個數加埋？");
  } else if (/[-－−]|減/.test(questionText)) {
    steps.push("減法係從總數拿走一部分或者求相差——點解唔用加法？邊個係原本嘅總數？");
  } else {
    steps.push("要先揀運算——點解？唔揀清楚數量關係就唔知點列式。係加、減、乘，定除？");
  }
  steps.push(
    "條題最後要你求出咩——點解要先知所求？因為知道目標先會揀啱運算。用幾個字講就得，你覺得要求咩？",
    "而家只做第一步——點解唔一次做晒？因為一步步確認先唔會計錯。你會先做邊一步？",
    "用一個詞話我知：加、減、乘，定除——點解揀呢種運算？",
    hasMathOperator
      ? "條題有冇加號、減號、乘號，定除號——點解符號可以話你知要做咩運算？"
      : "條題講緊合埋、拿走、重複幾組，定平均分——點解件事決定咗要用邊種運算？",
    "你覺得條題要你計一個數，定寫兩樣嘢——點解要分清題目要求？",
  );
  return steps;
}

function uniqueLines(lines: string[], answer: string, questionText: string): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const line of lines) {
    const text = line.trim();
    if (!text || seen.has(text) || guideLeaksResult(text, answer, questionText)) continue;
    seen.add(text);
    kept.push(text);
  }
  return kept;
}

/** Build a genuinely smaller/easier warm-up example when possible, never harder than the original. */
function smallerExamplePrompt(questionText: string, answer: string): string | null {
  const divided = questionText.match(/(\d+)\s*[÷/]\s*(\d+)/);
  if (divided && /商|餘/.test(answer)) {
    const divisor = Number(divided[2]);
    if (divisor >= 2 && divisor <= 9) {
      const easyDividend = divisor * 2 + 1;
      if (easyDividend < Number(divided[1])) {
        return `計算：${easyDividend}÷${divisor}＝？寫出商同餘數。`;
      }
    }
  }
  const plus = questionText.match(/(\d+)\s*[+＋]\s*(\d+)/);
  if (plus && (Number(plus[1]) > 9 || Number(plus[2]) > 9)) {
    return "3＋4＝？";
  }
  const minus = questionText.match(/(\d+)\s*[-－−]\s*(\d+)/);
  if (minus && Number(minus[1]) > 10) {
    return "9－4＝？";
  }
  const times = questionText.match(/(\d+)\s*[×x*＊]\s*(\d+)/i);
  if (times && (Number(times[1]) > 5 || Number(times[2]) > 5)) {
    return "2×3＝？";
  }
  const fallback = localPracticeSet(questionText, answer, 1)[0];
  return fallback?.prompt ?? null;
}

/** Planned prompts first, then smaller questions. Each later line is easier to answer. */
function exampleLine(plan: BuddyPlan): string | null {
  const prompt = smallerExamplePrompt(plan.questionText, plan.answer);
  if (!prompt) return null;
  return `先用另一組數字熱身，唔會計入原題：${prompt}用同一個道理你會點做？`;
}

/**
 * Layered hints, shallowest first:
 * L1 — what the question asks (the plan's own prompts);
 * L2 — key numbers and which operation (hints + the first small steps);
 * L3 — a small example with different numbers, then the remaining small steps.
 * The answer to the child's own question is never in any layer.
 */
function guideLadder(plan: BuddyPlan): string[] {
  const steps = shallowSteps(plan.questionText);
  const example = exampleLine(plan);
  // The small example goes after the operation steps, before the tail questions.
  const tailAt = steps.findIndex((step) => step.startsWith("條題最後要你求出咩"));
  const insertAt = tailAt >= 0 ? tailAt : steps.length;
  const seeded = uniqueLines(
    [
      ...plan.prompts.slice(1),
      ...plan.hints,
      ...steps.slice(0, insertAt),
      ...(example ? [example] : []),
      ...steps.slice(insertAt),
    ],
    plan.answer,
    plan.questionText,
  );
  return seeded.length > 0 ? seeded : [...SAFE_PROMPTS];
}

function guideLineAt(ladder: string[], depth: number): string {
  if (ladder.length === 0) return SAFE_PROMPTS[1];
  const index = Math.max(0, Math.floor(depth));
  if (index < ladder.length) return ladder[index] ?? SAFE_PROMPTS[1];
  const tail = ladder.slice(-Math.min(4, ladder.length));
  let previous = ladder[ladder.length - 1] ?? SAFE_PROMPTS[1];
  for (let cursor = ladder.length; cursor <= index; cursor += 1) {
    let chosen = tail[cursor % tail.length] ?? previous;
    if (chosen === previous) chosen = tail.find((line) => line !== previous) ?? chosen;
    if (cursor === index) return chosen;
    previous = chosen;
  }
  return previous;
}

function leadFor(depth: number, asked: boolean, explicitAsk = false): string {
  if (asked) return explicitAsk ? "我唔會直接講答案，我哋一齊諗。" : "我唔會講出答案，俾個提示同道理你再試：";
  if (depth <= 0) return "肯試已經好叻，差少少咋，再試下。";
  if (depth === 1) return "你行啱方向喇，再試一小步，你得嘅。";
  return "唔怕錯，我哋問淺少少，慢慢嚟，再試下。";
}

function guideDepth(attemptsSoFar: number, kidText: string, asked: boolean): number {
  const base = Math.max(0, Math.floor(attemptsSoFar));
  if (!asked && seemsLost(kidText)) return base + 1;
  return base;
}

function isSubStepReply(kidText: string, lastBuddyText: string): boolean {
  const trimmed = kidText.trim();
  if (!trimmed) return false;
  if (/^(?:加|減|乘|除|加法|減法|乘法|除法|啱|唔啱|係|唔係|對|錯|有|冇|被除數|除數|分子|分母|個位|十位|百位|最高位|通分)$/.test(trimmed)) {
    return true;
  }
  if (!lastBuddyText) return false;
  return /第一個數字|第二個數字|邊個係被除數|邊個係除數|啱唔啱|係咪|定除|定減|定乘|邊一位/.test(lastBuddyText);
}

/**
 * Guess where a wrong answer went wrong, from the child's own numbers.
 * Only fires on confident, checkable patterns — otherwise null and the normal
 * encouragement lead is used. Never states the correct answer.
 */
function diagnoseMistake(plan: BuddyPlan, kidText: string, lastBuddyText = ""): string | null {
  if (isSubStepReply(kidText, lastBuddyText)) return null;
  const given = numbers(kidText);
  if (given.length === 0) return null;
  const inQuestion = new Set(numbers(plan.questionText));
  // They copied a number straight from the question instead of calculating.
  if (given.every((n) => inQuestion.has(n))) {
    return "你寫嗰啲數係題目畀你嘅，唔係計出嚟嘅結果——再計一次。";
  }
  // Place-value slip: exactly one number on each side, off by one place.
  const answerNums = numbers(plan.answer);
  if (given.length === 1 && answerNums.length === 1) {
    const kid = Number(given[0]);
    const expected = Number(answerNums[0]);
    if (Number.isFinite(kid) && Number.isFinite(expected) && expected !== 0) {
      if (Math.abs(kid - expected * 10) < 1e-9 || Math.abs(kid - expected / 10) < 1e-9) {
        return "係咪數位差咗一位？再數下個位、十位，然後再試下。";
      }
    }
  }
  return null;
}

/** True when the child's single number is close to the answer — praise the near miss. */
function isCloseToAnswer(plan: BuddyPlan, kidText: string): boolean {
  const given = numbers(kidText);
  const answerNums = numbers(plan.answer);
  if (given.length !== 1 || answerNums.length !== 1) return false;
  const kid = Number(given[0]);
  const expected = Number(answerNums[0]);
  if (!Number.isFinite(kid) || !Number.isFinite(expected)) return false;
  return Math.abs(kid - expected) <= Math.max(2, Math.abs(expected) * 0.1);
}

/**
 * Wrong-answer lead: encourage first, then name the likely slip (if one can be
 * guessed), then ask them to try again. The correct answer is never stated.
 */
function wrongLead(plan: BuddyPlan, kidText: string, depth: number, lastBuddyText = ""): string {
  if (isSubStepReply(kidText, lastBuddyText)) {
    return "好，我哋用呢步嘅線索睇落去：";
  }
  const diagnosis = diagnoseMistake(plan, kidText, lastBuddyText);
  if (diagnosis) return `肯試已經好叻，差少少咋。${diagnosis}`;
  if (depth <= 0) {
    if (isCloseToAnswer(plan, kidText)) return "好接近喇，差少少咋，再試下。";
    return "肯試已經好叻，差少少咋，再試下。";
  }
  if (depth === 1) return "你行啱方向喇，再試一小步，你得嘅。";
  return "唔怕錯，我哋問淺少少，慢慢嚟，再試下。";
}

function guideText(
  plan: BuddyPlan,
  attemptsSoFar: number,
  kidText: string,
  asked: boolean,
  lastBuddyText = "",
): string {
  const depth = guideDepth(attemptsSoFar, kidText, asked);
  const lost = !asked && seemsLost(kidText);
  // A lost kid gets the smallest steps first, not the plan's own prompts.
  const example = exampleLine(plan);
  const ladder = lost
    ? uniqueLines(
        [...shallowSteps(plan.questionText), ...(example ? [example] : []), ...plan.prompts.slice(1), ...plan.hints],
        plan.answer,
        plan.questionText,
      )
    : guideLadder(plan);
  const line = guideLineAt(ladder, depth);
  const explicitAsk = asksForAnswer(kidText);
  const lead = lost
    ? "唔識唔緊要，肯問已經好叻。我哋由最簡單嗰步開始。"
    : asked
      ? leadFor(depth, asked, explicitAsk)
      : wrongLead(plan, kidText, depth, lastBuddyText);
  const reply = `${lead}${line}`;
  if (guideLeaksResult(reply, plan.answer, plan.questionText)) {
    return `${lead}${SAFE_PROMPTS[0]}`;
  }
  return reply;
}

function praiseLine(attemptsSoFar = 0): string {
  if (Math.floor(attemptsSoFar) >= 2) {
    return "試咗咁多次都唔放棄，你搵到喇，好叻！自己諗到嘅答案最穩陣，記住背後嘅道理，我哋用同一個方法試吓同類題。";
  }
  return "你搵到喇，好叻！自己諗到嘅答案最穩陣，記住背後嘅道理，我哋用同一個方法試吓同類題。";
}

/** Keep asking until the answer is right. A miss only makes the next question smaller. */
export function nextBuddyReply(
  plan: BuddyPlan,
  attemptsSoFar: number,
  kidText: string,
  askAnswer: boolean,
  lastBuddyText = "",
): BuddyReply {
  const asked = askAnswer || asksForAnswer(kidText);
  const correct = !asked && answerMatches(plan, kidText);
  if (correct) return { reply: praiseLine(attemptsSoFar), reveal: true, correct: true };
  return { reply: guideText(plan, attemptsSoFar, kidText, asked, lastBuddyText), reveal: false, correct: false };
}

/**
 * A wrong answer always stays on the local ladder after early attempts.
 * Model text may be kept for attemptCount 0–GUIDE_MODEL_MAX_ATTEMPT when still safe.
 */
export function settleGuide(
  plan: BuddyPlan,
  attemptsSoFar: number,
  kidText: string,
  modelText: string,
  lastBuddyText = "",
): BuddyReply {
  const local = nextBuddyReply(plan, attemptsSoFar, kidText, false, lastBuddyText);
  if (local.correct || local.reveal) return local;
  const model = cleanModelText(modelText);
  const lost = seemsLost(kidText);
  if (
    !model ||
    attemptsSoFar > GUIDE_MODEL_MAX_ATTEMPT ||
    lost ||
    givesUp(model) ||
    model.length > GUIDE_MODEL_MAX_CHARS ||
    !/[？?]$/.test(model)
  ) {
    return local;
  }
  if (guideLeaksResult(model, plan.answer, plan.questionText)) return local;
  return { reply: model, reveal: false, correct: false };
}
