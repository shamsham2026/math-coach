export const SPEECH_RATES = { slow: 0.7, normal: 1, fast: 1.25 } as const;

export type SpeechRate = keyof typeof SPEECH_RATES;

export const SPEECH_RATE_LABELS: Record<SpeechRate, string> = {
  slow: "慢",
  normal: "中",
  fast: "快",
};

export const SPEECH_MUTE_KEY = "buddy-speech-muted";
export const SPEECH_RATE_KEY = "buddy-speech-rate";

export type VoiceLike = { lang: string; name?: string };

/** zh-HK, then zh-TW, then zh-CN, then any Chinese voice. */
export function voiceRank(lang: string): number {
  const value = lang.toLowerCase().replaceAll("_", "-");
  if (value.startsWith("zh-hk") || value.includes("yue") || value.includes("canton")) return 0;
  if (value.startsWith("zh-tw") || value.startsWith("zh-hant") || value.startsWith("zh-mo")) return 1;
  if (value.startsWith("zh-cn") || value.startsWith("zh-hans") || value.startsWith("zh-sg")) return 2;
  if (value.startsWith("zh")) return 3;
  return 9;
}

export function pickVoice<T extends VoiceLike>(voices: T[]): T | null {
  let best: T | null = null;
  let bestRank = 9;
  for (const voice of voices) {
    const rank = voiceRank(voice.lang);
    if (rank < bestRank) {
      best = voice;
      bestRank = rank;
    }
  }
  return best;
}

export function parseSpeechRate(value: string | null | undefined): SpeechRate {
  if (value === "slow" || value === "normal" || value === "fast") return value;
  return "normal";
}

export function parseMuted(value: string | null | undefined): boolean {
  return value === "1";
}

export function speechRateValue(rate: SpeechRate): number {
  return SPEECH_RATES[rate];
}
