"use client";

import { useEffect, useRef, useState } from "react";
import { postAnotherPractice, postBuddyGuide, postGeneratePractices, postPitchPlan, postPracticeAnswer } from "@/lib/buddy-client";
import { BUDDY_NAME, GRADE_LABEL, PRIMARY_GRADES, type PrimaryGrade } from "@/lib/buddy";
import { speakSequence } from "@/lib/speech-runtime";
import { Button } from "@/components/ui/button";
import { MathInput } from "./math-input";
import { BuddyMascot } from "./buddy-mascot";
import { usePractice } from "./context";
import { QuestionVisual } from "./question-visual";
import { ScreenHeading } from "./screen-heading";
import { SpeakButton, SpeechBar } from "./speak-controls";
import { touchButtonClass } from "./select-tile";

function isCheer(text: string): boolean {
  return /好叻|你搵到|再有困難先搵我啦|做到/.test(text);
}

export function BuddyScreen() {
  const { state, dispatch, photoUrl, photoPreviewFailed, markPhotoPreviewFailed } = usePractice();
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [pitching, setPitching] = useState(false);
  const plan = state.plan;
  const spokenBuddy = useRef(-1);
  const spokeQuestion = useRef(false);
  const lastBuddyIndex = state.turns.reduce((found, turn, index) => (turn.role === "buddy" ? index : found), -1);
  const lastBuddyText = lastBuddyIndex >= 0 ? (state.turns[lastBuddyIndex]?.text ?? "") : "";

  useEffect(() => {
    if (!plan || lastBuddyIndex < 0 || !lastBuddyText) return;
    if (spokenBuddy.current >= lastBuddyIndex) return;
    const start = spokenBuddy.current + 1;
    const fresh = state.turns
      .slice(start, lastBuddyIndex + 1)
      .filter((turn) => turn.role === "buddy")
      .map((turn) => turn.text);
    const teachOpens = state.stage !== "askGrade" && !spokeQuestion.current;
    spokenBuddy.current = lastBuddyIndex;
    if (teachOpens) {
      spokeQuestion.current = true;
      speakSequence([plan.questionText, ...fresh]);
      return;
    }
    speakSequence(fresh);
  }, [lastBuddyIndex, lastBuddyText, plan, state.stage, state.turns]);

  useEffect(() => {
    if (!plan || (state.stage !== "needPractice" && state.stage !== "needOneMore")) return;
    let cancelled = false;
    if (state.stage === "needOneMore") {
      void postAnotherPractice(plan, state.practices).then((item) => {
        if (!cancelled) dispatch({ type: "APPEND_PRACTICE", item });
      });
    } else {
      void postGeneratePractices(plan).then((items) => {
        if (!cancelled) dispatch({ type: "BEGIN_PRACTICE", items });
      });
    }
    return () => {
      cancelled = true;
    };
  }, [dispatch, plan, state.practices, state.stage]);

  async function chooseGrade(grade: PrimaryGrade) {
    if (!plan || pitching || state.stage !== "askGrade") return;
    setPitching(true);
    const pitched = await postPitchPlan(plan, grade);
    dispatch({ type: "BEGIN_GUIDE", plan: pitched });
    setPitching(false);
  }

  async function sendGuide(current: NonNullable<typeof plan>) {
    const text = draft.trim();
    if (!text || sending || state.stage !== "guide") return;
    setSending(true);
    setDraft("");
    try {
      const guided = await postBuddyGuide({
        plan: current,
        kidText: text,
        attemptCount: state.attemptCount,
        recentTurns: state.turns.slice(-6),
      });
      dispatch({ type: "GUIDE", text, verdict: guided });
    } finally {
      setSending(false);
    }
  }

  async function sendPractice() {
    const text = draft.trim();
    const item = state.practice;
    if (!text || sending || !item || state.stage !== "practice" || !plan) return;
    setSending(true);
    setDraft("");
    try {
      const isLast = state.practiceIndex >= state.practices.length - 1;
      const graded = await postPracticeAnswer({
        item,
        kidText: text,
        attemptCount: state.attemptCount,
        isLast,
        grade: plan.grade,
        recentTurns: state.turns.slice(-6),
      });
      dispatch({ type: "PRACTICE", text, verdict: graded });
    } finally {
      setSending(false);
    }
  }

  async function sendLostGuide(current: NonNullable<typeof plan>) {
    if (sending || state.stage !== "guide") return;
    setSending(true);
    try {
      const guided = await postBuddyGuide({
        plan: current,
        kidText: "我唔識",
        attemptCount: state.attemptCount,
        recentTurns: state.turns.slice(-6),
      });
      dispatch({ type: "GUIDE", text: "我唔識", verdict: guided });
    } finally {
      setSending(false);
    }
  }

  async function sendLostPractice() {
    const item = state.practice;
    if (sending || !item || state.stage !== "practice" || !plan) return;
    setSending(true);
    try {
      const isLast = state.practiceIndex >= state.practices.length - 1;
      const graded = await postPracticeAnswer({
        item,
        kidText: "我唔識",
        attemptCount: state.attemptCount,
        isLast,
        grade: plan.grade,
        recentTurns: state.turns.slice(-6),
      });
      dispatch({ type: "PRACTICE", text: "我唔識", verdict: graded });
    } finally {
      setSending(false);
    }
  }

  if (!plan) return null;

  const askingGrade = state.stage === "askGrade";
  const waitingForPractice = state.stage === "needPractice" || state.stage === "needOneMore";
  const practicing = state.stage === "practice" && state.practice;
  const isBye = state.stage === "bye";
  const offeringMore = state.stage === "offerMore" || isBye;
  const finished = offeringMore;
  const practiceTotal = state.practices.length;
  const practiceNumber = state.practiceIndex + 1;

  return (
    <div className="space-y-6">
      <div className="flex items-end gap-3">
        <BuddyMascot large mood={finished ? "cheer" : "idle"} />
        <div className="min-w-0 space-y-2">
          <ScreenHeading>
            {askingGrade ? "你讀邊一級？" : isBye ? "今日做得好！" : offeringMore ? "想繼續？" : practicing ? "一齊練幾題" : "數學小伙伴陪你諗"}
          </ScreenHeading>
          <p className="leading-7 text-muted-foreground">
            {askingGrade
              ? "撳一個大掣。數學小伙伴會用你嗰級嘅方法，慢慢講俾你聽。"
              : isBye
                ? "你已經掌握咗呢類題目嘅道理。仲想再試的話，隨時可以揀下面按鈕。"
                : offeringMore
                  ? "答啱先算做完。可以再做一題同類、影一題新嘅，或者完場休息。"
                  : practicing
                    ? `同一種做法，數字唔同。而家係第 ${practiceNumber} 題，共 ${practiceTotal} 題。答啱先去下一題。`
                    : "寫低你嘅答案，或者你想試嘅下一步。唔識可以撳「我唔識」；答錯我會俾提示你再試下，答啱先去下一題。"}
          </p>
        </div>
      </div>

      <SpeechBar />

      <section className="space-y-3 rounded-2xl border bg-card/95 p-4" aria-label="你張相嘅題">
        <h2 className="text-sm font-medium text-muted-foreground">你張相嘅題</h2>
        <p data-testid="taught-question" className="text-lg leading-8 text-pretty">
          {plan.questionText}
        </p>
        <SpeakButton text={plan.questionText} testId="read-question" />
        {photoUrl && !photoPreviewFailed ? (
          // Preview stays in this tab. Image bytes are not written to sessionStorage.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoUrl}
            alt="你影嘅題"
            className="max-h-48 w-full rounded-xl bg-muted object-contain"
            onError={markPhotoPreviewFailed}
          />
        ) : null}
      </section>

      {state.stage === "guide" ? <QuestionVisual question={plan.questionText} /> : null}

      {practicing ? (
        <section className="space-y-2 rounded-2xl border border-primary/30 bg-card/95 p-4" aria-label="練習題">
          <h2 className="text-sm font-medium text-muted-foreground">試吓呢題</h2>
          <p data-testid="practice-question" className="text-lg leading-8 text-pretty">
            {state.practice?.prompt}
          </p>
          {state.practice ? <SpeakButton text={state.practice.prompt} testId="read-practice" /> : null}
        </section>
      ) : null}

      <ol className="space-y-3" data-testid="buddy-thread" aria-live="polite">
        {state.turns.map((turn, index) => {
          const latest = index === lastBuddyIndex;
          return (
            <li
              key={`${turn.role}-${index}`}
              data-testid={turn.role === "buddy" ? "buddy-reply" : "kid-reply"}
              className={turn.role === "buddy" ? "flex items-end gap-2" : "flex justify-end"}
            >
              {turn.role === "buddy" ? (
                <BuddyMascot still={!latest} mood={latest && isCheer(turn.text) ? "cheer" : "idle"} />
              ) : null}
              <div
                className={
                  turn.role === "buddy"
                    ? "min-w-0 flex-1 rounded-2xl bg-accent px-4 py-3 text-base leading-7 text-accent-foreground"
                    : "max-w-[85%] rounded-2xl border bg-card/95 px-4 py-3 text-base leading-7"
                }
              >
                <span className="mb-1 block text-xs font-medium opacity-70">{turn.role === "buddy" ? BUDDY_NAME : "你"}</span>
                {turn.text}
                {turn.role === "buddy" ? <SpeakButton text={turn.text} /> : null}
              </div>
            </li>
          );
        })}
      </ol>

      {sending || waitingForPractice || pitching ? (
        <p role="status" className="text-base font-medium">
          {pitching ? "等我用你嗰級嘅方法講…" : state.stage === "needOneMore" ? "等我再出一題同類嘅…" : waitingForPractice ? "等我出幾題同類型嘅…" : "等我諗吓點問你…"}
        </p>
      ) : null}

      {askingGrade ? (
        <div role="group" aria-label="年級" className="grid grid-cols-2 gap-3">
          {PRIMARY_GRADES.map((grade) => (
            <Button
              key={grade}
              type="button"
              className="h-auto min-h-16 whitespace-normal px-3 py-3 text-lg"
              disabled={pitching}
              onClick={() => void chooseGrade(grade)}
            >
              <span className="flex flex-col items-center leading-tight">
                <span>{GRADE_LABEL[grade]}</span>
                <span className="text-sm font-medium opacity-80">{grade}</span>
              </span>
            </Button>
          ))}
        </div>
      ) : null}

      {offeringMore ? (
        <div className="grid gap-3">
          <Button type="button" className={touchButtonClass} onClick={() => dispatch({ type: "MORE_PRACTICE" })}>
            再做一題同類
          </Button>
          <Button
            type="button"
            variant="outline"
            className={touchButtonClass}
            onClick={() => dispatch({ type: "NEW_QUESTION" })}
          >
            影一題新嘅
          </Button>
          {!isBye ? (
            <Button
              type="button"
              variant="ghost"
              className={touchButtonClass}
              onClick={() => dispatch({ type: "FINISH_SESSION" })}
            >
              今日完成喇
            </Button>
          ) : null}
        </div>
      ) : null}

      {state.stage === "guide" ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void sendGuide(plan);
          }}
        >
          <label className="block space-y-2 text-sm font-medium" htmlFor="buddy-draft">
            你諗到咩？
            <MathInput id="buddy-draft" value={draft} placeholder="寫低你嘅答案，或者你想試嘅下一步" disabled={sending} onChange={setDraft} />
          </label>
          <Button type="submit" className={touchButtonClass} disabled={sending || draft.trim().length === 0}>
            我諗到咁
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={touchButtonClass}
            disabled={sending}
            onClick={() => void sendLostGuide(plan)}
          >
            我唔識
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={touchButtonClass}
            disabled={sending}
            onClick={() => dispatch({ type: "ASK_ANSWER" })}
          >
            俾個提示我
          </Button>
        </form>
      ) : null}

      {practicing ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void sendPractice();
          }}
        >
          <label className="block space-y-2 text-sm font-medium" htmlFor="practice-draft">
            你嘅答案
            <MathInput id="practice-draft" value={draft} placeholder="寫低你嘅答案" disabled={sending} onChange={setDraft} />
          </label>
          <Button type="submit" className={touchButtonClass} disabled={sending || draft.trim().length === 0}>
            交答案
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={touchButtonClass}
            disabled={sending}
            onClick={() => void sendLostPractice()}
          >
            我唔識
          </Button>
          <Button
            type="button"
            variant="ghost"
            className={touchButtonClass}
            disabled={sending}
            onClick={() => dispatch({ type: "ASK_ANSWER" })}
          >
            俾個提示我
          </Button>
        </form>
      ) : null}
    </div>
  );
}
