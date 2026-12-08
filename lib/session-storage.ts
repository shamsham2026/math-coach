import { isGuidablePlan, type BuddyPlan, type PracticeItem } from "./buddy";
import { PHASES, STAGES, type BuddyStage, type ChatTurn, type Phase, type SessionState } from "./machine";

const STORAGE_KEY = "coach-session-v5";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPhase(value: unknown): value is Phase {
  return typeof value === "string" && PHASES.includes(value as Phase);
}

function isTurn(value: unknown): value is ChatTurn {
  return isRecord(value) && (value.role === "buddy" || value.role === "kid") && typeof value.text === "string";
}

function isStage(value: unknown): value is BuddyStage {
  return typeof value === "string" && STAGES.includes(value as BuddyStage);
}

function isPractice(value: unknown): value is PracticeItem {
  if (!isRecord(value)) return false;
  return (
    typeof value.prompt === "string" &&
    value.prompt.trim().length > 0 &&
    typeof value.answer === "string" &&
    (value.answer.trim().length > 0 || typeof value.sealed === "string") &&
    typeof value.hint === "string" &&
    Array.isArray(value.accept) &&
    value.accept.every((entry) => typeof entry === "string")
  );
}

function isGrade(value: unknown): boolean {
  return value === null || (typeof value === "string" && /^P[1-6]$/.test(value));
}

function isPlan(value: unknown): value is BuddyPlan {
  if (!isRecord(value)) return false;
  if (typeof value.questionText !== "string" || typeof value.answer !== "string" || typeof value.why !== "string") {
    return false;
  }
  if (!isGrade(value.grade) || typeof value.gradeConfident !== "boolean") return false;
  if (!Array.isArray(value.practices) || !value.practices.every(isPractice)) return false;
  const lists = [value.prompts, value.hints, value.accept];
  if (!lists.every((list) => Array.isArray(list) && list.every((entry) => typeof entry === "string"))) return false;
  return isGuidablePlan(value as BuddyPlan);
}

export function parseSession(value: unknown): SessionState | null {
  if (!isRecord(value) || !isPhase(value.phase) || value.phase === "idle") return null;
  if (!isStage(value.stage)) return null;
  if (typeof value.confirmedText !== "string") return null;
  if (!(value.plan === null || isPlan(value.plan))) return null;
  if (!(value.practice === null || isPractice(value.practice))) return null;
  if (!Array.isArray(value.practices) || !value.practices.every(isPractice)) return null;
  if (typeof value.practiceIndex !== "number" || value.practiceIndex < 0) return null;
  if (!Array.isArray(value.turns) || !value.turns.every(isTurn)) return null;
  if (typeof value.attemptCount !== "number" || typeof value.revealed !== "boolean") return null;
  if (typeof value.hasPhoto !== "boolean") return null;
  if (!(value.photoName === null || typeof value.photoName === "string")) return null;
  if (typeof value.photoMissingAfterReload !== "boolean") return null;
  if (typeof value.coachedCount !== "number") return null;

  const state = value as SessionState;
  if (state.phase === "buddy" && (!state.plan || state.turns.length === 0)) return null;
  if (state.stage === "askGrade" && state.plan?.grade) return null;
  if (state.stage === "practice" && !state.practice) return null;
  if (state.turns.some((turn) => turn.text.includes("data:image"))) return null;

  if (!state.hasPhoto) return state;
  return { ...state, hasPhoto: false, photoName: null, photoMissingAfterReload: true };
}

export function loadSession(): SessionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseSession(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export function saveSession(state: SessionState): void {
  if (typeof window === "undefined") return;
  try {
    if (state.phase === "idle") {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or a full quota should not block the conversation.
  }
}
