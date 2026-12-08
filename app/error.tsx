"use client";

import { Button } from "@/components/ui/button";
import { touchButtonClass } from "@/components/practice/select-tile";

export default function PracticeError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">練習暫時打不開</h1>
      <p className="leading-7 text-muted-foreground">請再試一次。</p>
      {process.env.NODE_ENV === "development" ? (
        <p className="text-sm break-words text-muted-foreground">{error.message}</p>
      ) : null}
      <Button type="button" className={touchButtonClass} onClick={() => reset()}>
        再試一次
      </Button>
    </div>
  );
}
