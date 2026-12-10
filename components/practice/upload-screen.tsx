"use client";

import { Camera, ImagePlus } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { usePractice } from "./context";
import { ScreenHeading } from "./screen-heading";
import { touchButtonClass } from "./select-tile";

export function UploadScreen() {
  const { dispatch, photoUrl, photoPreviewFailed, photoMessage, photoDetail, analyzing, selectPhoto, submitTextQuestion, markPhotoPreviewFailed } =
    usePractice();
  const cameraRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    selectPhoto(event.target.files?.[0] ?? null);
    event.target.value = "";
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <ScreenHeading>影相或者打字問功課</ScreenHeading>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          className={touchButtonClass}
          disabled={analyzing}
          onClick={() => cameraRef.current?.click()}
        >
          <Camera aria-hidden />
          拍照
        </Button>
        <Button
          type="button"
          variant="outline"
          className={touchButtonClass}
          disabled={analyzing}
          onClick={() => albumRef.current?.click()}
        >
          <ImagePlus aria-hidden />
          從相簿選擇
        </Button>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
        <input ref={albumRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
      </div>

      <div className="space-y-3">
        <p className="text-center text-sm text-muted-foreground">或者打字問</p>
        <label className="block space-y-2 text-sm font-medium" htmlFor="typed-question">
          打出你唔明嘅題目
          <textarea
            id="typed-question"
            data-testid="typed-question"
            className="min-h-24 w-full rounded-xl border bg-card px-4 py-3 text-base leading-7"
            placeholder="例如：23÷4＝？寫出商同餘數。"
            value={typed}
            disabled={analyzing}
            onChange={(event) => setTyped(event.target.value)}
          />
        </label>
        <Button
          type="button"
          className={touchButtonClass}
          disabled={analyzing || typed.trim().length === 0}
          onClick={() => submitTextQuestion(typed)}
        >
          打字問功課
        </Button>
      </div>

      {analyzing ? (
        <p role="status" data-testid="reading-status" className="text-lg font-medium">
          數學小伙伴睇緊條題…
        </p>
      ) : null}

      {photoMessage ? (
        <div role="alert" className="space-y-1">
          <p data-testid="analyze-error" className="text-base leading-7">
            {photoMessage}
          </p>
          {photoDetail ? (
            <p data-testid="service-detail" className="text-sm leading-6 text-muted-foreground">
              {photoDetail}
            </p>
          ) : null}
        </div>
      ) : null}

      {photoUrl ? (
        <figure className="space-y-3 rounded-2xl border bg-card p-3">
          {photoPreviewFailed ? (
            <p className="text-sm leading-6">相片顯示唔到。再影一次。</p>
          ) : (
            // Preview stays in this tab. Image bytes are not written to sessionStorage.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt="已選擇的題目相片"
              className="max-h-72 min-h-40 w-full rounded-xl bg-muted object-contain"
              onError={markPhotoPreviewFailed}
            />
          )}
          <Button type="button" variant="ghost" className={touchButtonClass} disabled={analyzing} onClick={() => selectPhoto(null)}>
            移除相片
          </Button>
        </figure>
      ) : null}

      <Button type="button" variant="ghost" className={touchButtonClass} onClick={() => dispatch({ type: "BACK_TO_HUB" })}>
        返回
      </Button>
    </div>
  );
}
