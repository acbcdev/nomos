import { Button } from "@/components/ui/button";

export type Rejected = { id: string; what: string; error: string };

/** What the business did not take: someone has to read why before it goes away. */
export function RejectedOperations({
  label,
  rejected,
  onDiscard,
}: {
  label: string;
  rejected: Rejected[];
  onDiscard: (id: string) => void;
}) {
  if (!rejected.length) return null;
  return (
    <ul aria-label={label} className="mb-8 rounded-lg border border-border bg-card px-5 py-2">
      {rejected.map(({ id, what, error }) => (
        <li
          key={id}
          className="flex flex-wrap items-center justify-between gap-2 border-border py-2 not-first:border-t"
        >
          <span className="min-w-0 wrap-anywhere">
            <b className="block text-[0.8125rem] font-semibold">{what} sin registrar</b>
            <span className="text-[0.8125rem] text-destructive">{error}</span>
          </span>
          <Button type="button" variant="outline" onClick={() => onDiscard(id)}>
            Descartar
          </Button>
        </li>
      ))}
    </ul>
  );
}
