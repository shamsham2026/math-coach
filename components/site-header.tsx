import Link from "next/link";
import { APP_NAME, APP_SUBTITLE } from "@/lib/brand";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-border/80 bg-[#fffaf3]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-3xl items-center px-4 py-3 sm:px-6">
        <Link href="/" className="min-w-0 leading-snug">
          <span data-testid="site-title" className="block text-lg font-bold text-[#9b1c2e]">{APP_NAME}</span>
          <span className="block text-xs text-muted-foreground">{APP_SUBTITLE}</span>
        </Link>
      </div>
    </header>
  );
}
