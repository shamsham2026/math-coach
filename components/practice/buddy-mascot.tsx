/* eslint-disable @next/next/no-img-element */
import { BUDDY_NAME } from "@/lib/buddy";

export function BuddyMascot({
  mood = "idle",
  large = false,
  still = false,
}: {
  mood?: "idle" | "cheer";
  large?: boolean;
  still?: boolean;
}) {
  const motion = still ? "" : mood === "cheer" ? "buddy-cheer" : "buddy-idle";
  const size = large ? "h-28 w-28" : "h-14 w-14";
  return (
    <figure className={`flex shrink-0 flex-col items-center ${large ? "w-28" : "w-14"}`} aria-hidden={!large}>
      <img
        src="/mascot/lele-girl.webp"
        alt={large ? BUDDY_NAME : ""}
        data-testid="buddy-avatar"
        width={256}
        height={256}
        className={`${motion} ${size} rounded-full border-4 border-white bg-white object-cover shadow-md ring-2 ring-[#9b1c2e]/30`}
      />
      <figcaption className="mt-1 text-xs font-semibold text-primary">{BUDDY_NAME}</figcaption>
    </figure>
  );
}
