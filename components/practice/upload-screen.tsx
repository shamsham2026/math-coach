"use client";

import { Camera, ImagePlus } from "lucide-react";
import { useRef, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { usePractice } from "./context";
import { ScreenHeading } from "./screen-heading";
import { touchButtonClass } from "./select-tile";

export function UploadScreen() {
  const { dispatch, photoUrl, photoPreviewFailed, photoMessage, photoDetail, analyzing, selectPhoto, markPhotoPreviewFailed } =
    usePractice();
  const cameraRef = useRef<HTMLInputElement>(null);
  const albumRef = useRef<HTMLInputElement>(null);

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    selectPhoto(event.target.files?.[0] ?? null);
    event.target.value = "";
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <ScreenHeading>影下不懂的題目，樂樂陪你一起想</ScreenHeading>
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

      {analyzing ? (
        <p role="status" data-testid="reading-status" className="text-lg font-medium">
          樂樂睇緊條題…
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
