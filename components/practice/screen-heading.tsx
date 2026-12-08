"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ScreenHeading({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);

  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className="text-2xl font-semibold tracking-tight text-balance outline-none sm:text-3xl"
    >
      {children}
    </h1>
  );
}
