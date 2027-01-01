import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The column beside the floor: as tall as the window there, and part of the page on a phone. */
// oxlint-disable-next-line react/only-export-components
export const panel =
  "flex min-h-0 min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 min-[900px]:max-h-[calc(100dvh-11.5rem)]";

export function PanelHead({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose?: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-none items-center justify-between gap-3">
      <h2 className="min-w-0 flex-1 font-serif text-[1.625rem] leading-tight font-normal tracking-[-0.01em] wrap-anywhere">
        {title}
      </h2>
      {children}
      {onClose && (
        <Button
          variant="ghost"
          size="icon"
          className="-mr-2 size-11 flex-none"
          aria-label={`Cerrar ${title}`}
          onClick={onClose}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </header>
  );
}
