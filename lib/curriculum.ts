import { GRADE_LABEL, type PrimaryGrade } from "./buddy";

/** Shared Hong Kong EDB primary-maths wording for every model prompt. */
export function curriculumRules(): string {
  return [
    "跟香港教育局小學數學科課程嘅用語同計法。",
    "加減乘除：呢一級已經學直式，就用直式講步驟（由個位算起，滿十進一，唔夠減就退一當十）。香港叫直式，唔好叫豎式。",
    "除法有餘數：寫成商同餘數，例如 23÷4＝5……3，亦可以講「商 5，餘數 3」。餘數一定細過除數。",
    "用香港小學用語：和、差、積、被除數、除數、商、餘數、分子、分母、真分數、假分數、帶分數、小數、百分數。單位用厘米、米、克、公斤、毫升、升。",
    "唔好用台灣「國小」，亦唔好用香港小學未教嘅講法。",
    "引導時每步簡短講「點解呢步成立」，用該年級術語；唔好淨叫跟下一步。",
  ].join("");
}

const GRADE_METHOD: Record<PrimaryGrade, string> = {
  P1: "小一：100以內嘅數、20以內同100以內加減，用實物、數圖、數線。小一通常未教直式除法，唔好叫佢寫直式除。",
  P2: "小二：三位數加減可以用直式，乘法表，簡單除法，厘米米、公斤克、鐘面。",
  P3: "小三：四位數加減直式，一位數乘除直式，有餘數嘅除法用「……」，分數入門（幾分之一、同分母加減），周界。",
  P4: "小四：多位數乘除直式，分數約分擴分同分母加減，小數十分位百分位，四則混合，面積。",
  P5: "小五：分數四則、小數乘除、百分數入門、體積、容量單位換算。",
  P6: "小六：百分數應用、比、圓同圓周率、速率、簡易方程（設未知數）、平均數、折線圖。",
};

export function gradePitch(grade: PrimaryGrade): string {
  const label = GRADE_LABEL[grade];
  return `學生讀${label}。只用${label}已學嘅方法，唔好跳去更高年級先教嘅計法。${GRADE_METHOD[grade]}`;
}
