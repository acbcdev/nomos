import { Button } from "@/components/ui/button";
import { foot } from "./account-styles";
import { draftCount, draftTotal, moneyOf } from "./drafts";
import type { SalesContext } from "./sales-model";
import type { ItemDraft } from "./sale-lines";

/** What was chosen and not saved yet, as one button. */
export function CommitDraft({
  label,
  disabled,
  ctx,
  draft,
  onCommit,
}: {
  label: string;
  disabled?: boolean;
  ctx: SalesContext;
  draft: ItemDraft[];
  onCommit: () => void;
}) {
  const total = draftTotal(draft, ctx);
  return (
    <Button className={`${foot} min-h-12`} disabled={ctx.working || disabled} onClick={onCommit}>
      {label} {draftCount(draft)}
      {total === null ? "" : ` · ${moneyOf(ctx)(total)}`}
    </Button>
  );
}
