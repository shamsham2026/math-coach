"use client";

import { demoFromQuestion, type VisualDemo, type VisualPie } from "@/lib/visual-demo";

function Lily({ delay }: { delay: number }) {
  return (
    <svg viewBox="0 0 36 48" className="buddy-bob h-12 w-9" style={{ animationDelay: `${delay}s` }} aria-hidden>
      <rect x="16" y="22" width="4" height="18" rx="2" fill="#3d9a4a" />
      <circle cx="18" cy="16" r="10" fill="#f6d34d" />
      <circle cx="18" cy="16" r="3.5" fill="#e07a2f" />
    </svg>
  );
}

function Dot({ taken, delay }: { taken: boolean; delay: number }) {
  return (
    <span
      className={`buddy-bob inline-block size-8 rounded-full ${taken ? "bg-muted-foreground/35 ring-2 ring-destructive/50" : "bg-primary"}`}
      style={{ animationDelay: `${delay}s` }}
      aria-hidden
    />
  );
}

function Pie({ pie }: { pie: VisualPie }) {
  const slices = Array.from({ length: pie.parts }, (_, index) => {
    const start = (index / pie.parts) * Math.PI * 2 - Math.PI / 2;
    const end = ((index + 1) / pie.parts) * Math.PI * 2 - Math.PI / 2;
    const large = end - start > Math.PI ? 1 : 0;
    const x1 = 50 + Math.cos(start) * 36;
    const y1 = 50 + Math.sin(start) * 36;
    const x2 = 50 + Math.cos(end) * 36;
    const y2 = 50 + Math.sin(end) * 36;
    const filled = index < pie.filled;
    return (
      <path
        key={index}
        d={`M 50 50 L ${x1} ${y1} A 36 36 0 ${large} 1 ${x2} ${y2} Z`}
        fill={filled ? "#f2b544" : "#f4efe2"}
        stroke="#2f6f4e"
        strokeWidth="2"
      />
    );
  });
  return (
    <figure className="flex flex-col items-center gap-2">
      <svg viewBox="0 0 100 100" className="h-28 w-28" role="img" aria-label={pie.label}>
        {slices}
      </svg>
      <figcaption className="text-base font-medium">{pie.label}</figcaption>
    </figure>
  );
}

function Items({ demo }: { demo: VisualDemo }) {
  const before = demo.groups.map((group, index) => demo.groups.slice(0, index).reduce((sum, earlier) => sum + earlier.count, 0));
  return (
    <div className="flex flex-wrap items-end gap-4">
      {demo.groups.map((group, index) => (
        <div key={index} className="flex min-h-24 min-w-24 flex-wrap content-center justify-center gap-1 rounded-2xl border-2 border-primary/30 bg-accent/40 p-3">
          {Array.from({ length: group.count }, (_, item) =>
            demo.shape === "lily" ? (
              <Lily key={item} delay={(before[index] ?? 0) * 0.08 + item * 0.08} />
            ) : (
              <Dot key={item} taken={item >= group.count - group.taken} delay={(before[index] ?? 0) * 0.08 + item * 0.08} />
            ),
          )}
        </div>
      ))}
      {demo.leftover > 0 ? (
        <div className="flex min-h-24 flex-wrap content-end gap-1 rounded-2xl border-2 border-dashed border-primary/40 p-3" aria-label="未成一組">
          {Array.from({ length: demo.leftover }, (_, item) =>
            demo.shape === "lily" ? <Lily key={item} delay={item * 0.08} /> : <Dot key={item} taken={false} delay={item * 0.08} />,
          )}
        </div>
      ) : null}
    </div>
  );
}

export function QuestionVisual({ question }: { question: string }) {
  const demo = demoFromQuestion(question);
  return (
    <figure data-testid="question-visual" data-kind={demo.kind} className="space-y-3 rounded-2xl border bg-card p-4">
      <div className="min-h-28">
        {demo.kind === "fractions" ? (
          <div className="flex flex-wrap items-end gap-6">{demo.pies.map((pie) => <Pie key={pie.label} pie={pie} />)}</div>
        ) : (
          <Items demo={demo} />
        )}
      </div>
      <figcaption className="text-lg leading-8">{demo.caption}</figcaption>
    </figure>
  );
}
