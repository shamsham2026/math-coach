"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { postAnalyzeQuestion, postAnalyzeText } from "@/lib/analyze-client";
import { preparePhotoForUpload } from "@/lib/prepare-photo";
import { SERVICE_UNAVAILABLE, TEXT_READ_ERROR, VISION_READ_ERROR } from "@/lib/analyze-result";
import { visibleUncheckedCount, type SessionEvent } from "@/lib/machine";
import {
  getServerSessionSnapshot,
  getSessionSnapshot,
  subscribeSession,
  updateSession,
} from "@/lib/session-store";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { BuddyScreen } from "./buddy-screen";
import { PracticeContext } from "./context";
import { HubScreen } from "./hub-screen";
import { UploadScreen } from "./upload-screen";
import { touchButtonClass } from "./select-tile";

const PHOTO_LIMIT = 25 * 1024 * 1024;

function isImageFile(file: File): boolean {
  if (file.type.startsWith("image/")) return true;
  return /\.(jpe?g|png|webp|gif|heic|heif|bmp)$/i.test(file.name);
}

function clearsPhoto(event: SessionEvent): boolean {
  return event.type === "NEW_QUESTION" || event.type === "RESTART" || event.type === "BACK_TO_HUB";
}

export function PracticeApp() {
  const state = useSyncExternalStore(subscribeSession, getSessionSnapshot, getServerSessionSnapshot);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreviewFailed, setPhotoPreviewFailed] = useState(false);
  const [photoMessage, setPhotoMessage] = useState<string | null>(null);
  const [photoDetail, setPhotoDetail] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const photoUrlRef = useRef<string | null>(null);
  const analyzeSeq = useRef(0);

  const releasePhoto = useCallback(() => {
    if (photoUrlRef.current) {
      URL.revokeObjectURL(photoUrlRef.current);
      photoUrlRef.current = null;
    }
    setPhotoUrl(null);
    setPhotoPreviewFailed(false);
  }, []);

  useEffect(() => {
    return () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    };
  }, []);

  const dispatch = useCallback(
    (event: SessionEvent) => {
      if (clearsPhoto(event)) releasePhoto();
      updateSession(event);
    },
    [releasePhoto],
  );

  const selectPhoto = useCallback(
    (file: File | null) => {
      analyzeSeq.current += 1;
      const seq = analyzeSeq.current;
      if (!file) {
        setAnalyzing(false);
        releasePhoto();
        setPhotoMessage(null);
        setPhotoDetail(null);
        dispatch({ type: "SET_PHOTO", hasPhoto: false, photoName: null });
        return;
      }
      if (!isImageFile(file)) {
        setAnalyzing(false);
        setPhotoMessage("揀一張相片啦。");
        setPhotoDetail(null);
        return;
      }
      if (file.size > PHOTO_LIMIT) {
        setAnalyzing(false);
        setPhotoMessage("張相太大喇，揀細張啲。");
        setPhotoDetail(null);
        return;
      }
      releasePhoto();
      setPhotoMessage(null);
      setPhotoDetail(null);
      setAnalyzing(true);
      dispatch({ type: "SET_PHOTO", hasPhoto: true, photoName: file.name });

      void (async () => {
        try {
          const prepared = await preparePhotoForUpload(file);
          if (seq !== analyzeSeq.current) return;
          if (prepared.size > 12 * 1024 * 1024) {
            setPhotoMessage("張相太大喇，揀細張啲。");
            return;
          }
          const url = URL.createObjectURL(prepared);
          photoUrlRef.current = url;
          setPhotoUrl(url);
          setPhotoPreviewFailed(false);
          const result = await postAnalyzeQuestion(prepared);
          if (seq !== analyzeSeq.current) return;
          if (result.error || !result.plan) {
            setPhotoMessage(result.error || VISION_READ_ERROR);
            setPhotoDetail(result.detail ?? null);
            return;
          }
          dispatch({ type: "START_BUDDY", plan: result.plan });
        } catch {
          if (seq !== analyzeSeq.current) return;
          setPhotoMessage(SERVICE_UNAVAILABLE);
          setPhotoDetail("連不到伺服器。模型沒有執行。");
        } finally {
          if (seq === analyzeSeq.current) setAnalyzing(false);
        }
      })();
    },
    [dispatch, releasePhoto],
  );

  const submitTextQuestion = useCallback(
    (questionText: string) => {
      analyzeSeq.current += 1;
      const seq = analyzeSeq.current;
      const text = questionText.trim();
      if (!text) return;
      releasePhoto();
      setPhotoMessage(null);
      setPhotoDetail(null);
      setAnalyzing(true);
      dispatch({ type: "SET_PHOTO", hasPhoto: false, photoName: null });

      void (async () => {
        try {
          const result = await postAnalyzeText(text);
          if (seq !== analyzeSeq.current) return;
          if (result.error || !result.plan) {
            setPhotoMessage(result.error || TEXT_READ_ERROR);
            setPhotoDetail(result.detail ?? null);
            return;
          }
          dispatch({ type: "START_BUDDY", plan: result.plan });
        } catch {
          if (seq !== analyzeSeq.current) return;
          setPhotoMessage(SERVICE_UNAVAILABLE);
          setPhotoDetail("連不到伺服器。模型沒有執行。");
        } finally {
          if (seq === analyzeSeq.current) setAnalyzing(false);
        }
      })();
    },
    [dispatch, releasePhoto],
  );

  let screen = <HubScreen />;
  if (state.phase === "upload") screen = <UploadScreen />;
  if (state.phase === "buddy") screen = <BuddyScreen />;

  return (
    <PracticeContext.Provider
      value={{
        state,
        dispatch,
        photoUrl,
        photoPreviewFailed,
        photoMessage,
        photoDetail,
        analyzing,
        selectPhoto,
        submitTextQuestion,
        markPhotoPreviewFailed: () => setPhotoPreviewFailed(true),
      }}
    >
      <div className="space-y-6" data-phase={state.phase} data-unchecked={visibleUncheckedCount(state)}>
        {state.photoMissingAfterReload ? (
          <Alert>
            <AlertTitle>相片沒有保留</AlertTitle>
            <AlertDescription>相片要再選一次。題目文字仲在。</AlertDescription>
            <Button
              type="button"
              variant="outline"
              className={`${touchButtonClass} mt-3`}
              onClick={() => dispatch({ type: "DISMISS_PHOTO_NOTICE" })}
            >
              知道了
            </Button>
          </Alert>
        ) : null}
        <div key={state.phase}>{screen}</div>
      </div>
    </PracticeContext.Provider>
  );
}
