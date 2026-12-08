"use client";

import { pickVoice, speechRateValue } from "./speech";
import { getSpeechSnapshot, markSpeechFailed, speechGeneration, stopSpeaking } from "./speech-prefs";

const QUIET_ERRORS = new Set(["interrupted", "canceled", "not-allowed"]);

function utterance(line: string): SpeechSynthesisUtterance {
  const prefs = getSpeechSnapshot();
  const next = new SpeechSynthesisUtterance(line);
  next.lang = "zh-HK";
  next.rate = speechRateValue(prefs.rate);
  const voice = pickVoice(window.speechSynthesis.getVoices());
  if (voice) next.voice = voice;
  next.onerror = (event) => {
    if (QUIET_ERRORS.has(event.error)) return;
    markSpeechFailed();
  };
  return next;
}

/** Speak one or more lines. Auto speech stays quiet while muted; a tap can still ask to hear. */
export function speakSequence(lines: string[], options?: { ignoreMute?: boolean }): void {
  const text = lines.map((line) => line.trim()).filter(Boolean);
  if (text.length === 0) return;
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    markSpeechFailed();
    return;
  }
  if (!options?.ignoreMute && getSpeechSnapshot().muted) return;
  const token = stopSpeaking();
  window.setTimeout(() => {
    if (token !== speechGeneration()) return;
    if (!options?.ignoreMute && getSpeechSnapshot().muted) return;
    const synth = window.speechSynthesis;
    for (const line of text) synth.speak(utterance(line));
  }, 40);
}
