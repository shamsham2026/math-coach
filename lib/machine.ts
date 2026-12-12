import {
  GRADE_ASK,
  NO_PRACTICE_LINE,
  PHOTO_INVITE,
  PRACTICE_SET_MAX,
  PRACTICE_SET_MIN,
  closeLine,
  dedupePractices,
  guideLeaksResult,
  isGuidablePlan,
  nextBuddyReply,
  nextPracticeReply,
  practiceInvite,
  promptKey,
  settleGuide,
  settlePractice,
  type BuddyPlan,
  type BuddyReply,
  type PracticeItem,
  type PracticeReply,
} from "./buddy";

export const PHASES = ["idle", "upload", "buddy"] as const;
export const STAGES = ["askGrade", "guide", "needPractice", "needOneMore", "practice", "offerMore", "bye"] as const;

export type Phase = (typeof PHASES)[number];
export type BuddyStage = (typeof STAGES)[number];

export type ChatTurn = {
  role: "buddy" | "kid";
  text: string;
};

export type SessionState = {
  phase: Phase;
  stage: BuddyStage;
  plan: BuddyPlan | null;
  practice: PracticeItem | null;
  practices: PracticeItem[];
  practiceIndex: number;
  turns: ChatTurn[];
  attemptCount: number;
  revealed: boolean;
  confirmedText: string;
  hasPhoto: boolean;
  photoName: string | null;
  photoMissingAfterReload: boolean;
  coachedCount: number;
};

export type SessionEvent =
  | { type: "START" }
  | { type: "SET_PHOTO"; hasPhoto: boolean; photoName: string | null }
  | { type: "DISMISS_PHOTO_NOTICE" }
  | { type: "START_BUDDY"; plan: BuddyPlan }
  | { type: "BEGIN_GUIDE"; plan: BuddyPlan }
  | { type: "GUIDE"; text: string; reply?: string; verdict?: BuddyReply }
  | { type: "ASK_ANSWER" }
  | { type: "BEGIN_PRACTICE"; items: PracticeItem[] }
  | { type: "PRACTICE"; text: string; reply?: string; verdict?: PracticeReply }
  | { type: "MORE_PRACTICE" }
  | { type: "APPEND_PRACTICE"; item: PracticeItem | null }
  | { type: "FINISH_SESSION" }
  | { type: "NEW_QUESTION" }
  | { type: "BACK_TO_HUB" }
  | { type: "RESTART" };

export function createInitialState(): SessionState {
  return {
    phase: "idle",
    stage: "guide",
    plan: null,
    practice: null,
    practices: [],
    practiceIndex: 0,
    turns: [],
    attemptCount: 0,
    revealed: false,
    confirmedText: "",
    hasPhoto: false,
    photoName: null,
    photoMissingAfterReload: false,
    coachedCount: 0,
  };
}

/** One practice question at a time, and only while that question is still open. */
export function visibleUncheckedCount(state: SessionState): 0 | 1 {
  return state.stage === "practice" ? 1 : 0;
}

function carry(state: SessionState): Pick<SessionState, "coachedCount"> {
  return { coachedCount: state.coachedCount };
}

function withPlan(plan: BuddyPlan): BuddyPlan {
  return { ...plan, practices: dedupePractices(plan.practices ?? []) };
}

function startGuide(state: SessionState, plan: BuddyPlan): SessionState {
  const opening = plan.prompts[0];
  if (!opening) return state;
  return {
    ...state,
    phase: "buddy",
    stage: "guide",
    plan: withPlan(plan),
    practice: null,
    practices: [],
    practiceIndex: 0,
    turns: [...state.turns, { role: "buddy", text: opening }],
    attemptCount: 0,
    revealed: false,
    confirmedText: plan.questionText.trim(),
  };
}

function startPractice(state: SessionState, items: PracticeItem[]): SessionState {
  const queue = dedupePractices(items).slice(0, PRACTICE_SET_MAX);
  if (queue.length === 0) {
    return {
      ...state,
      stage: "offerMore",
      practice: null,
      practices: [],
      practiceIndex: 0,
      attemptCount: 0,
      turns: [...state.turns, { role: "buddy", text: NO_PRACTICE_LINE }],
    };
  }
  const first = queue[0];
  if (!first) return state;
  return {
    ...state,
    stage: "practice",
    practices: queue,
    practiceIndex: 0,
    practice: first,
    attemptCount: 0,
    turns: [...state.turns, { role: "buddy", text: practiceInvite(first, 1, queue.length) }],
  };
}

function openPractice(state: SessionState): SessionState {
  const ready = dedupePractices(state.plan?.practices ?? []);
  if (ready.length >= PRACTICE_SET_MIN) return startPractice(state, ready);
  return { ...state, stage: "needPractice", practice: null, practices: ready, practiceIndex: 0, attemptCount: 0 };
}

function isLastPractice(state: SessionState): boolean {
  return state.practiceIndex >= state.practices.length - 1;
}

/** Mid-guide ban:「再有困難」only allowed on true bye / SESSION_CLOSE, never while guiding. */
function givesUpOrLeaks(text: string, answer: string, questionText: string): boolean {
  return guideLeaksResult(text, answer, questionText) || /再有困難|遲啲再諗|跳過|答案係|下一題/.test(text);
}

function offerAnother(state: SessionState, turns: ChatTurn[]): SessionState {
  return { ...state, stage: "offerMore", practice: null, attemptCount: 0, turns };
}

function finishPracticeItem(state: SessionState, graded: PracticeReply, kidText: string | null): SessionState {
  const turns = [...state.turns];
  if (kidText) turns.push({ role: "kid", text: kidText });
  turns.push({ role: "buddy", text: graded.reply });
  const base: SessionState = { ...state, turns, attemptCount: state.attemptCount + (kidText ? 1 : 0) };
  if (!graded.correct || !graded.advance) return base;

  const next = state.practices[state.practiceIndex + 1];
  if (next && !graded.done) {
    return {
      ...base,
      stage: "practice",
      practiceIndex: state.practiceIndex + 1,
      practice: next,
      attemptCount: 0,
      turns: [...turns, { role: "buddy", text: practiceInvite(next, state.practiceIndex + 2, state.practices.length) }],
    };
  }
  return offerAnother(base, turns);
}

export function transition(state: SessionState, event: SessionEvent): SessionState {
  switch (event.type) {
    case "START":
      if (state.phase !== "idle") return state;
      return { ...createInitialState(), phase: "upload", ...carry(state) };

    case "SET_PHOTO":
      if (state.phase !== "upload") return state;
      return {
        ...state,
        hasPhoto: event.hasPhoto,
        photoName: event.photoName,
        photoMissingAfterReload: event.hasPhoto ? false : state.photoMissingAfterReload,
      };

    case "DISMISS_PHOTO_NOTICE":
      return { ...state, photoMissingAfterReload: false };

    case "START_BUDDY": {
      if (state.phase !== "upload" || !isGuidablePlan(event.plan)) return state;
      const plan = withPlan(event.plan);
      const counted = { ...state, coachedCount: state.coachedCount + 1, confirmedText: plan.questionText.trim() };
      if (!plan.grade) {
        return {
          ...counted,
          phase: "buddy",
          stage: "askGrade",
          plan,
          practice: null,
          practices: [],
          practiceIndex: 0,
          turns: [{ role: "buddy", text: GRADE_ASK }],
          attemptCount: 0,
          revealed: false,
        };
      }
      return { ...startGuide(counted, plan), coachedCount: counted.coachedCount };
    }

    case "BEGIN_GUIDE": {
      if (state.phase !== "buddy" || state.stage !== "askGrade" || !isGuidablePlan(event.plan) || !event.plan.grade) {
        return state;
      }
      return startGuide(state, withPlan({ ...event.plan, questionText: state.plan?.questionText || event.plan.questionText }));
    }

    case "GUIDE": {
      if (state.phase !== "buddy" || state.stage !== "guide" || !state.plan || state.revealed) return state;
      const text = event.text.trim();
      if (!text) return state;
      const lastBuddyText = state.turns.filter((turn) => turn.role === "buddy").at(-1)?.text ?? "";
      const proposed = event.verdict
        ? event.verdict
        : event.reply?.trim()
        ? settleGuide(state.plan, state.attemptCount, text, event.reply, lastBuddyText)
        : nextBuddyReply(state.plan, state.attemptCount, text, false, lastBuddyText);
      const guided =
        proposed.correct === true && !givesUpOrLeaks(proposed.reply, state.plan.answer, state.plan.questionText)
          ? proposed
          : givesUpOrLeaks(proposed.reply, state.plan.answer, state.plan.questionText)
            ? nextBuddyReply(state.plan, state.attemptCount, text, false, lastBuddyText)
            : { ...proposed, reveal: false, correct: false };
      const solved = guided.correct === true;
      const talked: SessionState = {
        ...state,
        turns: [...state.turns, { role: "kid", text }, { role: "buddy", text: guided.reply }],
        attemptCount: state.attemptCount + 1,
        revealed: solved,
      };
      return solved ? openPractice(talked) : talked;
    }

    case "ASK_ANSWER": {
      if (state.phase !== "buddy" || !state.plan) return state;
      if (state.stage === "guide" && !state.revealed) {
        const lastBuddyText = state.turns.filter((turn) => turn.role === "buddy").at(-1)?.text ?? "";
        const guided = nextBuddyReply(state.plan, state.attemptCount, "", true, lastBuddyText);
        return { ...state, attemptCount: state.attemptCount + 1, turns: [...state.turns, { role: "buddy", text: guided.reply }] };
      }
      if (state.stage === "practice" && state.practice) {
        const guided = nextPracticeReply(state.practice, state.attemptCount, "", true, isLastPractice(state));
        return { ...finishPracticeItem(state, guided, null), attemptCount: state.attemptCount + 1 };
      }
      return state;
    }

    case "BEGIN_PRACTICE": {
      if (state.phase !== "buddy" || state.stage !== "needPractice") return state;
      const have = dedupePractices([...(state.practices ?? []), ...event.items]);
      return startPractice(state, have);
    }

    case "PRACTICE": {
      if (state.phase !== "buddy" || state.stage !== "practice" || !state.practice) return state;
      const text = event.text.trim();
      if (!text) return state;
      const last = isLastPractice(state);
      const proposed = event.verdict
        ? event.verdict
        : event.reply?.trim()
        ? settlePractice(state.practice, state.attemptCount, text, event.reply, last)
        : nextPracticeReply(state.practice, state.attemptCount, text, false, last);
      const unsafe = !proposed.correct || givesUpOrLeaks(proposed.reply, state.practice.answer, state.practice.prompt);
      const graded = unsafe
        ? nextPracticeReply(state.practice, state.attemptCount, text, false, last)
        : proposed;
      const safe = graded.correct ? graded : { ...graded, advance: false, done: false, reveal: false, correct: false };
      return finishPracticeItem(state, safe, text);
    }

    case "MORE_PRACTICE":
      if (state.phase !== "buddy" || (state.stage !== "offerMore" && state.stage !== "bye") || !state.plan) return state;
      return { ...state, stage: "needOneMore", practice: null, attemptCount: 0 };

    case "APPEND_PRACTICE": {
      if (state.phase !== "buddy" || state.stage !== "needOneMore") return state;
      const item = event.item;
      const seen = new Set(state.practices.map((existing) => promptKey(existing.prompt)));
      if (!item?.prompt.trim() || seen.has(promptKey(item.prompt))) {
        const last = state.turns.at(-1)?.text;
        const turns: ChatTurn[] =
          last === PHOTO_INVITE ? state.turns : [...state.turns, { role: "buddy", text: PHOTO_INVITE }];
        return { ...state, stage: "offerMore", practice: null, attemptCount: 0, turns };
      }
      const queue = [...state.practices, item];
      return {
        ...state,
        stage: "practice",
        practices: queue,
        practiceIndex: queue.length - 1,
        practice: item,
        attemptCount: 0,
        turns: [...state.turns, { role: "buddy", text: practiceInvite(item, queue.length, queue.length) }],
      };
    }

    case "FINISH_SESSION": {
      if (state.phase !== "buddy" || state.stage !== "offerMore") return state;
      const last = state.turns.at(-1)?.text;
      const goodbye = closeLine();
      return {
        ...state,
        stage: "bye",
        practice: null,
        attemptCount: 0,
        turns: last === goodbye ? state.turns : [...state.turns, { role: "buddy", text: goodbye }],
      };
    }

    case "NEW_QUESTION":
      if (state.phase !== "buddy") return state;
      return { ...createInitialState(), phase: "upload", ...carry(state) };

    case "BACK_TO_HUB":
      if (state.phase !== "upload") return state;
      return createInitialState();

    case "RESTART":
      return createInitialState();

    default:
      return state;
  }
}
