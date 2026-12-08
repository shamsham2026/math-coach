"use client";

import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { FRACTION_SLASH, REMAINDER_MARK, mathPieces, prettyMath } from "@/lib/math-text";

const ROWS: { label: string; insert?: string; aria?: string }[][] = [
  [{ label: "7" }, { label: "8" }, { label: "9" }, { label: "÷" }],
  [{ label: "4" }, { label: "5" }, { label: "6" }, { label: "×" }],
  [{ label: "1" }, { label: "2" }, { label: "3" }, { label: "−" }],
  [{ label: "0" }, { label: ".", aria: "小數點" }, { label: "＝" }, { label: "＋" }],
  [{ label: "(" }, { label: ")" }, { label: "分數", insert: FRACTION_SLASH }, { label: "餘數 ……", insert: REMAINDER_MARK }],
];

const keyBase =
  "min-h-14 rounded-2xl border-2 text-2xl font-semibold shadow-sm active:scale-95 disabled:opacity-50";
const key = `${keyBase} border-[#f3d7a1] bg-white text-foreground active:bg-[#fff3dc]`;

function MathDisplay({ value, placeholder }: { value: string; placeholder: string }) {
  if (!value) return <span className="text-base text-muted-foreground">{placeholder}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-0.5 text-2xl font-semibold">
      {mathPieces(value).map((piece, index) =>
        piece.kind === "text" ? (
          <span key={index} className="whitespace-pre-wrap">{piece.text}</span>
        ) : (
          <span key={index} className="mx-1 inline-flex flex-col items-center leading-none" aria-label={`${piece.bottom || "?"}分之${piece.top || "?"}`}>
            <span className="min-w-5 border-b-2 border-foreground px-1 text-center text-lg">{piece.top || "□"}</span>
            <span className="min-w-5 px-1 text-center text-lg">{piece.bottom || "□"}</span>
          </span>
        ),
      )}
    </span>
  );
}

export function MathInput({
  id,
  value,
  onChange,
  disabled,
  placeholder,
  submitLabel = "交",
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  placeholder: string;
  submitLabel?: string;
}) {
  const [typing, setTyping] = useState(false);
  const add = (text: string) => onChange(value + text);
  const shown = prettyMath(value);

  return (
    <div className="space-y-3" data-testid={`${id}-keypad-wrap`}>
      {typing ? (
        <Textarea id={id} value={value} placeholder={placeholder} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <>
          <textarea id={id} value={value} readOnly inputMode="none" tabIndex={-1} aria-hidden className="sr-only" />
          <div
            data-testid={`${id}-display`}
            aria-live="polite"
            className="flex min-h-16 items-center rounded-2xl border-2 border-input bg-white px-3 py-2"
          >
            <MathDisplay value={shown} placeholder={placeholder} />
          </div>
          <div className="grid grid-cols-4 gap-2" data-testid="math-keypad">
            {ROWS.flat().map((cell) => (
              <button
                key={cell.label}
                type="button"
                aria-label={cell.aria ?? cell.label}
                disabled={disabled}
                className={`${key} ${cell.label.length > 1 && !/^\d$/.test(cell.label) && cell.label.length > 2 ? "!text-base" : ""} ${cell.label === "分數" ? "!text-lg" : ""}`}
                onClick={() => add(cell.insert ?? cell.label)}
              >
                {cell.label}
              </button>
            ))}
            <button type="button" disabled={disabled} className={`${key} text-base`} aria-label="刪除" onClick={() => onChange(Array.from(value).slice(0, -1).join(""))}>
              ⌫
            </button>
            <button type="button" disabled={disabled} className={`${key} text-base`} onClick={() => onChange("")}>
              清除
            </button>
            <button
              type="submit"
              data-testid={`${id}-submit`}
              disabled={disabled || value.trim().length === 0}
              className={`${keyBase} col-span-2 border-[#005a3c] bg-[#005a3c] text-xl text-white active:bg-[#00472f]`}
            >
              {submitLabel}
            </button>
          </div>
        </>
      )}
      <button
        type="button"
        data-testid={`${id}-toggle`}
        className="text-sm text-primary underline underline-offset-4"
        onClick={() => setTyping((now) => !now)}
      >
        {typing ? "用數學鍵盤" : "用鍵盤打字"}
      </button>
    </div>
  );
}
