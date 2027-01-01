import { useState } from "react";
import { State } from "@/business/page";
import { Button } from "@/components/ui/button";
import { reviewKindLabel, type HomeReviewCase } from "./home-review-cases";
import type { ActionResult } from "./home-actions";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Compact top banner inside the resting Caja card (prototypes/revision/ En contexto). */
export function ReviewHoldBanner({
  cases,
  onReview,
}: {
  cases: HomeReviewCase[];
  onReview: () => void;
}) {
  if (!cases.length) return null;
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-[0.8125rem]">
      <State tone="warn" className="[&>span:last-child]:text-foreground">
        {`${plural(cases.length, "caso por revisar", "casos por revisar")}.`}
      </State>
      <button
        type="button"
        onClick={onReview}
        className="font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground"
      >
        Revisar
      </button>
    </div>
  );
}

/** Right-column in-context review sheet from prototypes/revision/ (En contexto). */
export function ReviewSheet({
  reviewCase,
  index,
  total,
  onClose,
  onSubmit,
}: {
  reviewCase: HomeReviewCase;
  index: number;
  total: number;
  onClose: () => void;
  onSubmit: (choiceId: string, reason: string) => Promise<ActionResult>;
}) {
  const [choiceId, setChoiceId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  const choice = reviewCase.choices.find(({ id }) => id === choiceId);
  const missing = [!choice && "qué pasó", !reason.trim() && "motivo"].filter(Boolean);
  const ready = !working && missing.length === 0;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!choice || !ready) return;
    setWorking(true);
    setError("");
    const result = await onSubmit(choice.id, reason.trim());
    setWorking(false);
    if (!result.ok) setError(result.message);
  }

  return (
    <section
      aria-label="Caso por revisar"
      className="min-w-0 rounded-lg border border-border bg-card p-5"
    >
      <header className="flex items-baseline justify-between gap-3 border-b border-border pb-3">
        <p className="text-[0.75rem] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
          Por revisar · {index + 1} de {total}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="text-[0.8125rem] font-semibold text-muted-foreground underline decoration-border underline-offset-[3px] hover:text-foreground"
        >
          Cerrar
        </button>
      </header>

      <div className="mt-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.75rem] text-muted-foreground">
          <State tone="warn">{reviewKindLabel[reviewCase.kind]}</State>
          {reviewCase.when && <span>{reviewCase.when}</span>}
        </div>

        <div>
          <h3 className="font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em] wrap-anywhere">
            {reviewCase.title}
          </h3>
          <p className="mt-1.5 font-serif text-[1.0625rem] leading-snug text-foreground">
            {reviewCase.question}
          </p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">{reviewCase.why}</p>
        </div>

        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 border-y border-border py-3 text-[0.8125rem] sm:grid-cols-2">
          {reviewCase.facts.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[0.75rem] text-muted-foreground">{k}</dt>
              <dd className="font-medium text-foreground wrap-anywhere">{v}</dd>
            </div>
          ))}
        </dl>

        <form className="space-y-3.5" onSubmit={(event) => void handleSubmit(event)}>
          <fieldset className="space-y-2">
            <legend className="text-[0.8125rem] font-semibold">Qué pasó</legend>
            {reviewCase.choices.map((ch) => {
              const selected = choiceId === ch.id;
              return (
                <label
                  key={ch.id}
                  className={`flex items-start gap-2.5 rounded-lg border p-3 text-[0.8125rem] transition-colors ${
                    selected
                      ? "cursor-pointer border-(--accent-ink) bg-primary/35"
                      : "cursor-pointer border-border hover:bg-muted/45"
                  }`}
                >
                  <input
                    type="radio"
                    name={`review-choice-${reviewCase.id}`}
                    className="mt-0.5 size-4 shrink-0 accent-(--accent-ink)"
                    checked={selected}
                    onChange={() => setChoiceId(ch.id)}
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold text-foreground">{ch.label}</span>
                    <span className="mt-0.5 block text-[0.75rem] text-muted-foreground">
                      {ch.effect}
                    </span>
                  </span>
                </label>
              );
            })}
          </fieldset>

          <label className="block space-y-1 text-[0.8125rem]">
            <span className="flex items-baseline justify-between gap-2">
              <span className="font-semibold">Motivo</span>
              <span className="text-[0.75rem] text-muted-foreground">Queda en el historial</span>
            </span>
            <textarea
              rows={2}
              maxLength={500}
              value={reason}
              placeholder="Qué pasó, en una frase"
              onChange={(event) => setReason(event.target.value)}
              className="w-full rounded-lg border border-input bg-card px-3 py-2 text-[0.875rem] text-foreground outline-none focus:border-foreground"
            />
          </label>

          {error && (
            <p role="alert" className="text-[0.8125rem] font-medium text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button type="submit" disabled={!ready}>
              {working ? "Guardando…" : total > 1 ? "Resolver y seguir" : "Resolver"}
            </Button>
            <p className="text-[0.75rem] text-muted-foreground" aria-live="polite">
              {missing.length > 0 ? `Falta: ${missing.join(", ")}.` : ""}
            </p>
          </div>
        </form>
      </div>
    </section>
  );
}
