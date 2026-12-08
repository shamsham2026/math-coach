import { FOOTER_CREDIT } from "@/lib/brand";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/80">
      <div className="mx-auto max-w-3xl px-4 py-6 text-center text-sm leading-6 text-muted-foreground sm:px-6">
        <p>{FOOTER_CREDIT}</p>
      </div>
    </footer>
  );
}
