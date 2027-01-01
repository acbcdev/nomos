import { palettes } from "./palettes";

export function AccentChoice({
  accent,
  onChange,
}: {
  accent: string;
  onChange: (accent: string) => void;
}) {
  return (
    <fieldset className="m-0 mt-7 min-w-0 border-0 p-0 [&_legend]:mb-3 [&_legend]:p-0 [&_legend]:text-base [&_legend]:font-bold">
      <legend>Apariencia</legend>
      <p className="mb-3 text-[0.8125rem] text-muted-foreground">
        La paleta define el papel, la barra lateral y el acento del negocio. Claro u oscuro sigue al
        dispositivo.
      </p>
      <div
        role="group"
        aria-label="Paleta del negocio"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
      >
        {palettes.map(([id, name]) => {
          const selected = accent === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(id)}
              className={`group flex flex-col gap-2 rounded-lg border p-2 text-left transition-colors ${
                selected
                  ? "border-(--accent-ink) bg-primary/45 ring-1 ring-(--accent-ink)"
                  : "border-border bg-card hover:bg-muted/50"
              }`}
            >
              <span
                data-palette={id}
                aria-hidden="true"
                className="grid h-12 w-full grid-cols-[1.5rem_minmax(0,1fr)] overflow-hidden rounded-[6px] border border-border bg-background"
              >
                <span data-sidebar className="flex flex-col gap-1 border-r border-border p-1.5">
                  <span className="h-1 w-2.5 rounded-full bg-foreground/75" />
                  <span className="h-1 w-3 rounded-full bg-(--nav-mark)" />
                  <span className="h-1 w-2 rounded-full bg-muted-foreground/45" />
                </span>
                <span className="flex flex-col justify-between p-1.5">
                  <span className="h-1.5 w-8 rounded-full bg-foreground/80" />
                  <span className="flex items-center gap-1">
                    <span className="h-3 flex-1 rounded-[3px] border border-border bg-card" />
                    <span className="size-2.5 shrink-0 rounded-full bg-seed" />
                  </span>
                </span>
              </span>
              <span className="flex items-center justify-between gap-1.5 px-0.5 text-[0.8125rem] font-medium">
                <span>{name}</span>
                {selected && (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-(--accent-ink)"
                    aria-hidden="true"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
