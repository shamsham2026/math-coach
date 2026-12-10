"use client";

import { useEffect, useState } from "react";
import { speakSequence } from "@/lib/speech-runtime";

/** The greeting types out once per tab session; later mounts show the full text at once. */
const GREETING_PLAYED_KEY = "math-coach-greeting-played";

export function Typewriter({ text, speed = 70 }: { text: string; speed?: number }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(GREETING_PLAYED_KEY) === "1";
    } catch {
      seen = false;
    }
    if (seen) {
      setCount(Array.from(text).length);
      return;
    }
    speakSequence([text]);
    const chars = Array.from(text);
    let i = 0;
    const timer = window.setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= chars.length) {
        window.clearInterval(timer);
        try {
          window.sessionStorage.setItem(GREETING_PLAYED_KEY, "1");
        } catch {
          // Storage unavailable — the greeting simply replays next mount.
        }
      }
    }, speed);
    return () => window.clearInterval(timer);
  }, [text, speed]);
  const shown = Array.from(text).slice(0, count).join("");
  return (
    <p data-testid="greeting" aria-label={text} className="text-lg leading-8 text-pretty">
      <span aria-hidden>{shown}</span>
      {count < Array.from(text).length ? <span aria-hidden className="ml-0.5 inline-block animate-pulse">▍</span> : null}
    </p>
  );
}
