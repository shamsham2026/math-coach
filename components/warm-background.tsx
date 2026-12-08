export function WarmBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[url(/mascot/sketch-bg.webp)] bg-cover bg-center opacity-[0.12]" />
      <svg className="relative h-full w-full" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <g fill="#ffffff" opacity="0.72">
          <ellipse cx="70" cy="86" rx="54" ry="22" />
          <ellipse cx="104" cy="80" rx="36" ry="18" />
          <ellipse cx="40" cy="82" rx="28" ry="14" />
          <ellipse cx="320" cy="140" rx="48" ry="18" />
          <ellipse cx="356" cy="132" rx="30" ry="14" />
        </g>
        <g fill="none" stroke="#e7b089" strokeWidth="2" opacity="0.45" strokeLinecap="round">
          <path d="M48 250h18M57 241v18" />
          <path d="M330 280h16M338 272v16" />
          <path d="M64 620l8 8M72 620l-8 8" />
          <rect x="300" y="560" width="28" height="20" rx="3" />
          <path d="M300 566h28" />
          <circle cx="78" cy="700" r="8" />
          <path d="M78 692v16M70 700h16" />
        </g>
        <g fill="#f3d7a1" opacity="0.55">
          <circle cx="340" cy="70" r="16" />
        </g>
      </svg>
    </div>
  );
}
