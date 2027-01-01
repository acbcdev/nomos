import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Section, State } from "@/business/page";
import type { Notice } from "./home-notices";
import { link } from "./home-panels";
import { reviewKindLabel, type HomeReviewCase } from "./home-review-cases";

/** What someone has to look at: cases to review and the state of this device. */
export function HomeAttention({
  notices,
  reviewCases,
  openReviewId,
  onOpenReview,
}: {
  notices: Notice[];
  reviewCases: HomeReviewCase[];
  openReviewId: string | null;
  onOpenReview: (id: string) => void;
}) {
  const [showAllCases, setShowAllCases] = useState(false);
  const shownCases = showAllCases ? reviewCases : reviewCases.slice(0, 4);
  const totalCount = notices.length + reviewCases.length;

  return (
    <Section
      id="home-attention"
      title="Por atender"
      count={`${totalCount} ${totalCount === 1 ? "aviso" : "avisos"}`}
    >
      <ul>
        {shownCases.map((item) => {
          const active = openReviewId === item.id;
          return (
            <li key={item.id} className="border-t border-border">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onOpenReview(item.id)}
                className={`flex min-h-11 w-full items-center justify-between gap-2 py-2.5 text-left transition-colors ${
                  active
                    ? "rounded-md bg-primary/30 px-2 -mx-2"
                    : "hover:bg-muted/45 hover:px-2 hover:-mx-2 hover:rounded-md"
                }`}
              >
                <span className="min-w-0">
                  <State tone="warn" className="font-medium [&>span:last-child]:text-foreground">
                    {reviewKindLabel[item.kind]}
                  </State>
                  <span className="mt-0.5 block pl-3 text-[0.75rem] text-muted-foreground wrap-anywhere">
                    {item.title}
                  </span>
                </span>
                <ChevronRight
                  size={16}
                  strokeWidth={1.6}
                  className="shrink-0 text-faint"
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
        {reviewCases.length > 4 && (
          <li className="border-t border-border py-1.5">
            <button
              type="button"
              onClick={() => setShowAllCases((current) => !current)}
              className="text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
            >
              {showAllCases ? "Ver menos" : `Ver los ${reviewCases.length}`}
            </button>
          </li>
        )}
        {notices.map(({ title, description, tone, action }, index) => (
          <li key={`${index}:${title}`} className="border-t border-border">
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 py-2 [&::-webkit-details-marker]:hidden">
                <State tone={tone} className="font-medium [&>span:last-child]:text-foreground">
                  {title}
                </State>
                <span
                  aria-hidden="true"
                  className="text-faint transition-transform group-open:rotate-90"
                >
                  ›
                </span>
              </summary>
              <div className="pb-2 pl-3.5 text-[0.8125rem] text-muted-foreground">
                <p>{description}</p>
                {action && (
                  <button className={link} type="button" onClick={action.run}>
                    {action.label}
                  </button>
                )}
              </div>
            </details>
          </li>
        ))}
      </ul>
    </Section>
  );
}
