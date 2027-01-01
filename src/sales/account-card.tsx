import { useState } from "react";
import { Pencil } from "lucide-react";
import { card } from "./account-styles";

/** Tapping the selected card again renames it in place: leaving saves, Escape restores. */
export function AccountCard({
  name,
  detail,
  selected,
  renamable,
  onSelect,
  onRename,
}: {
  name: string;
  detail: string;
  selected: boolean;
  renamable: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const amount = <small className="text-muted-foreground tabular-nums">{detail}</small>;
  if (selected && editing)
    return (
      <span className="grid min-h-12 max-w-36 flex-none content-center rounded-lg border border-foreground bg-muted px-3 py-1 text-[0.8125rem]">
        <input
          aria-label="Nombre de la cuenta"
          className="max-w-full min-w-[2ch] bg-transparent outline-none field-sizing-content"
          size={Math.max(2, name.length)}
          autoFocus
          maxLength={120}
          enterKeyHint="done"
          defaultValue={name}
          onFocus={(event) => event.target.select()}
          onBlur={(event) => {
            onRename(event.target.value);
            setEditing(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") event.currentTarget.value = name;
            if (event.key === "Escape" || event.key === "Enter") event.currentTarget.blur();
          }}
        />
        {amount}
      </span>
    );
  return (
    <button
      type="button"
      className={card}
      title={selected && renamable ? "Cambiar nombre" : name}
      aria-pressed={selected}
      onClick={() => (selected ? renamable && setEditing(true) : onSelect())}
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate">{name}</span>
        {selected && renamable && (
          <Pencil size={12} className="flex-none text-muted-foreground" aria-hidden="true" />
        )}
      </span>
      {amount}
    </button>
  );
}
