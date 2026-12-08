import { createInitialState, transition, type SessionEvent, type SessionState } from "./machine";
import { loadSession, saveSession } from "./session-storage";

const serverState = createInitialState();
let current: SessionState = serverState;
let hydrated = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function ensureHydrated(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  current = loadSession() ?? serverState;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionSnapshot(): SessionState {
  ensureHydrated();
  return current;
}

export function getServerSessionSnapshot(): SessionState {
  return serverState;
}

export function updateSession(event: SessionEvent): void {
  if (typeof window === "undefined") return;
  ensureHydrated();
  const next = transition(current, event);
  if (next === current) return;
  current = next;
  saveSession(current);
  emit();
}
