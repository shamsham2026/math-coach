"use client";

import { GREETING } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { BuddyMascot } from "./buddy-mascot";
import { usePractice } from "./context";
import { touchButtonClass } from "./select-tile";
import { Typewriter } from "./typewriter";

export function HubScreen() {
  const { dispatch } = usePractice();

  return (
    <div className="space-y-8">
      <div className="flex flex-col items-center gap-4">
        <BuddyMascot large />
        <div className="relative w-full rounded-3xl border-2 border-[#f3d7a1] bg-white/95 px-5 py-4 shadow-sm">
          <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-4 -translate-x-1/2 rotate-45 border-l-2 border-t-2 border-[#f3d7a1] bg-white" />
          <Typewriter text={GREETING} />
        </div>
      </div>

      <Button data-testid="start-practice" className={touchButtonClass} onClick={() => dispatch({ type: "START" })}>
        影一題
      </Button>
    </div>
  );
}
