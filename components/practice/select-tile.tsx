import { cn } from "cn";

export function SelectTile({
  pressed,
  eyebrow,
  title,
  detail,
  onClick,
}: {
  pressed: boolean;
  eyebrow?: string;
  title: string;
  detail?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "w-full rounded-xl border px-4 py-3 text-left transition-colors",
        pressed
          ? "border-primary bg-accent text-accent-foreground ring-2 ring-primary/25"
          : "border-border bg-card hover:bg-muted",
      )}
    >
      {eyebrow ? (
        <span className={cn("block text-xs", pressed ? "text-accent-foreground/80" : "text-muted-foreground")}>
          {eyebrow}
        </span>
      ) : null}
      <span className="mt-0.5 block text-base font-medium">{title}</span>
      {detail ? (
        <span className={cn("mt-1 block text-sm leading-6", pressed ? "text-accent-foreground/80" : "text-muted-foreground")}>
          {detail}
        </span>
      ) : null}
    </button>
  );
}

export const touchButtonClass =
  "h-auto min-h-12 w-full whitespace-normal px-4 py-3 text-base leading-snug";
