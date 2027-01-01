import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

// Page vocabulary from the marco prototype: serif for words, sans for data, dot + neutral text for state.

export function PageHead({
  eyebrow,
  title,
  className = "",
  children,
}: {
  eyebrow: ReactNode;
  title: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <header className={`mb-14 ${className}`}>
      <p className="text-[0.8125rem] text-muted-foreground">{eyebrow}</p>
      <h1 className="mt-2 font-serif text-[2.375rem] leading-[1.05] font-normal tracking-[-0.02em] text-balance min-[860px]:text-[3.25rem]">
        {title}
      </h1>
      {children}
    </header>
  );
}

/** Holds the place of the content while it loads. It fades in late: a quick load shows nothing. */
export function PageLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      className="animate-in fill-mode-backwards fade-in-0 min-h-[60vh] delay-200 duration-300"
    >
      <span className="sr-only">{label}</span>
      <div aria-hidden="true">
        <Skeleton className="mb-5 h-6 w-40" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-6 border-t border-border py-4">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="ml-auto h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** One-sentence summary under a page title. */
export function Lede({ children }: { children: ReactNode }) {
  return (
    <p className="mt-5 max-w-[34ch] font-serif text-[1.1875rem] leading-[1.45] text-pretty text-muted-foreground min-[860px]:text-[1.375rem] [&_b]:font-normal [&_b]:text-foreground">
      {children}
    </p>
  );
}

export function Section({
  id,
  title,
  count,
  action,
  className = "",
  children,
}: {
  id: string;
  title: string;
  count?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`min-w-0 ${className}`} aria-labelledby={id}>
      <header className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2
          id={id}
          className="scroll-mt-24 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
        >
          {title}
        </h2>
        {count && <p className="text-[0.8125rem] text-faint tabular-nums">{count}</p>}
        {action && <div className="ml-auto">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/** Holds the place of a list that has nothing yet: what will appear here and, if any, the first step. */
export function Empty({
  title,
  art,
  action,
  children,
}: {
  title: string;
  art?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid justify-items-start gap-1 rounded-lg border border-dashed border-faint/50 px-5 py-5">
      {art && (
        <div className="mb-3 flex flex-wrap gap-4 text-faint" aria-hidden="true">
          {art}
        </div>
      )}
      <p className="font-serif text-[1.125rem] leading-snug">{title}</p>
      <p className="max-w-[48ch] text-[0.8125rem] text-pretty text-muted-foreground">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

const dots = { ok: "bg-ok", warn: "bg-warn", info: "bg-info", none: "bg-faint" };

/** State is a colored dot; the text stays neutral. */
export function State({
  tone = "none",
  className = "",
  children,
}: {
  tone?: keyof typeof dots;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`inline-flex items-baseline gap-1.5 text-[0.8125rem] ${className}`}>
      <span
        className={`size-1.5 translate-y-[-0.1em] rounded-full ${dots[tone]}`}
        aria-hidden="true"
      />
      <span className="text-muted-foreground">{children}</span>
    </span>
  );
}
