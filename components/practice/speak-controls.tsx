"use client";

import { Button } from "@/components/ui/button";
import { SPEECH_RATE_LABELS, type SpeechRate } from "@/lib/speech";
import { setSpeechMuted, setSpeechRate, useSpeechPrefs } from "@/lib/speech-prefs";
import { speakSequence } from "@/lib/speech-runtime";

const RATES: SpeechRate[] = ["slow", "normal", "fast"];

export function SpeechBar() {
  const prefs = useSpeechPrefs();
  if (!prefs.supported || prefs.failed) {
    return (
      <p data-testid="speech-unavailable" className="text-sm text-muted-foreground">
        讀不出
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={prefs.muted ? "secondary" : "outline"}
        aria-pressed={prefs.muted}
        data-testid="mute-speech"
        className="min-h-11 px-3 text-base"
        onClick={() => setSpeechMuted(!prefs.muted)}
      >
        {prefs.muted ? "已靜音" : "靜音"}
      </Button>
      <div role="group" aria-label="語速" data-testid="speech-rate" className="flex gap-2">
        {RATES.map((rate) => (
          <Button
            key={rate}
            type="button"
            variant={prefs.rate === rate ? "default" : "outline"}
            aria-pressed={prefs.rate === rate}
            className="min-h-11 min-w-11 px-3 text-base"
            onClick={() => setSpeechRate(rate)}
          >
            {SPEECH_RATE_LABELS[rate]}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function SpeakButton({ text, testId = "read-aloud" }: { text: string; testId?: string }) {
  const prefs = useSpeechPrefs();
  if (!prefs.supported || prefs.failed) return null;
  return (
    <Button
      type="button"
      variant="outline"
      data-testid={testId}
      className="mt-2 min-h-11 px-3 text-base"
      onClick={() => speakSequence([text], { ignoreMute: true })}
    >
      讀俾我聽
    </Button>
  );
}
