"use client";

import { useSyncExternalStore } from "react";
import {
  parseMuted,
  parseSpeechRate,
  SPEECH_MUTE_KEY,
  SPEECH_RATE_KEY,
  type SpeechRate,
} from "./speech";

export type SpeechSnapshot = {
  muted: boolean;
  rate: SpeechRate;
  supported: boolean;
  failed: boolean;
};

const serverSnapshot: SpeechSnapshot = {
  muted: false,
  rate: "normal",
  supported: true,
  failed: false,
};

let snapshot: SpeechSnapshot = serverSnapshot;
let hydrated = false;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function speechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

function readPrefs(): Pick<SpeechSnapshot, "muted" | "rate"> {
  try {
    return {
      muted: parseMuted(window.localStorage.getItem(SPEECH_MUTE_KEY)),
      rate: parseSpeechRate(window.localStorage.getItem(SPEECH_RATE_KEY)),
    };
  } catch {
    return { muted: false, rate: "normal" };
  }
}

function ensureHydrated(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  snapshot = { ...readPrefs(), supported: speechSupported(), failed: false };
}

function write(next: SpeechSnapshot): void {
  snapshot = next;
  emit();
}

export function subscribeSpeech(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = () => {
    if (!hydrated) return;
    snapshot = { ...snapshot, ...readPrefs() };
    emit();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}

export function getSpeechSnapshot(): SpeechSnapshot {
  ensureHydrated();
  return snapshot;
}

export function getServerSpeechSnapshot(): SpeechSnapshot {
  return serverSnapshot;
}

export function useSpeechPrefs(): SpeechSnapshot {
  return useSyncExternalStore(subscribeSpeech, getSpeechSnapshot, getServerSpeechSnapshot);
}

let generation = 0;

export function speechGeneration(): number {
  return generation;
}

/** Cancel anything queued, including a speak() that has not started yet. */
export function stopSpeaking(): number {
  generation += 1;
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
  return generation;
}

export function markSpeechFailed(): void {
  ensureHydrated();
  if (snapshot.failed) return;
  write({ ...snapshot, supported: speechSupported(), failed: true });
}

export function setSpeechMuted(muted: boolean): void {
  ensureHydrated();
  try {
    window.localStorage.setItem(SPEECH_MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Preference still applies for this tab when storage is blocked.
  }
  if (muted) stopSpeaking();
  write({ ...snapshot, muted });
}

export function setSpeechRate(rate: SpeechRate): void {
  ensureHydrated();
  try {
    window.localStorage.setItem(SPEECH_RATE_KEY, rate);
  } catch {
    // Preference still applies for this tab when storage is blocked.
  }
  write({ ...snapshot, rate });
}
