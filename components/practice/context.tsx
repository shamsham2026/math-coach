"use client";

import { createContext, useContext } from "react";
import type { SessionEvent, SessionState } from "@/lib/machine";

export type PracticeApi = {
  state: SessionState;
  dispatch: (event: SessionEvent) => void;
  photoUrl: string | null;
  photoPreviewFailed: boolean;
  photoMessage: string | null;
  photoDetail: string | null;
  analyzing: boolean;
  selectPhoto: (file: File | null) => void;
  submitTextQuestion: (questionText: string) => void;
  markPhotoPreviewFailed: () => void;
};

export const PracticeContext = createContext<PracticeApi | null>(null);

export function usePractice(): PracticeApi {
  const value = useContext(PracticeContext);
  if (!value) {
    throw new Error("練習畫面必須放在 PracticeApp 內。");
  }
  return value;
}
