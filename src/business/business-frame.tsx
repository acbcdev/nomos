import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { BusinessNavigation, type BusinessDestination } from "./business-navigation";
import { availableBusinessLinks } from "./business-navigation-links";
import { useOnline } from "@/lib/use-online";
import {
  rememberedFrame,
  rememberFrame,
  rememberPalette,
  type FrameView,
} from "./remembered-frame";

type Props = {
  /** Null while it loads: the frame keeps what this device showed last. */
  business: { name: string; enabled_modules: string[]; accent?: string } | null;
  permissions?: Record<string, boolean> | null;
  active: BusinessDestination;
  /** A palette being tried out, not saved yet. */
  previewPalette?: string;
  contentId?: string;
  operator?: string | null;
  device?: string | null;
  pending?: {
    count: number;
    scope: "negocio" | "ventas";
    syncing?: boolean;
    /** Sends what is pending and brings what others did. */
    onSync?: () => void;
  };
  children: ReactNode;
};

function Wordmark({
  name,
  className = "",
  onNavigate,
}: {
  name?: string;
  className?: string;
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <a
      href="/"
      className={`block w-fit text-[1.0625rem] leading-tight font-bold tracking-[-0.03em] ${className}`}
      aria-label={name ? `Nomos, ${name} · Inicio` : "Nomos, inicio"}
      onClick={onNavigate}
    >
      Nomos
      {name && (
        <small className="block text-[0.8125rem] font-normal tracking-normal text-muted-foreground">
          {name}
        </small>
      )}
    </a>
  );
}

function initialsFor(label: string) {
  const clean = label.includes("@") ? label.split("@")[0] : label;
  const parts = clean
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return "··";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function Profile({ operator, device }: { operator?: string | null; device?: string | null }) {
  if (!operator && !device) return null;
  const label = operator ?? device ?? "";
  return (
    <div className="mt-auto flex items-center gap-2.5 pt-8">
      <span
        aria-hidden="true"
        className="grid size-8 shrink-0 place-items-center rounded-full border border-border bg-muted text-[0.6875rem] font-semibold tracking-[0.04em] text-foreground"
      >
        {initialsFor(label)}
      </span>
      <p className="min-w-0 text-[0.8125rem] leading-snug font-semibold wrap-anywhere">
        {label}
        {operator && device && (
          <small className="block font-normal text-muted-foreground">{device}</small>
        )}
      </p>
    </div>
  );
}

const pendingWords = { ventas: ["venta", "ventas"], negocio: ["operación", "operaciones"] };

function statusDetail(online: boolean, count: number, scope: "negocio" | "ventas" = "negocio") {
  const network = online ? "Red disponible." : "Sin conexión. Lo que registres se guarda aquí.";
  const [one, many] = pendingWords[scope];
  if (count === 1) return `${network} Una ${one} espera sincronizarse.`;
  if (count > 1) return `${network} ${count} ${many} esperan sincronizarse.`;
  if (online) return `${network} No hay nada pendiente de sincronizar.`;
  return `${network} Se enviará al volver la red.`;
}

function Status({
  online,
  pending,
  operator,
  device,
}: {
  online: boolean;
  pending?: Props["pending"];
  operator?: string | null;
  device?: string | null;
}) {
  const count = pending?.count ?? 0;
  const heading =
    operator && device ? `${operator} · ${device}` : (operator ?? device ?? "Este dispositivo");
  return (
    <div className="ml-auto" aria-live="polite">
      <button
        type="button"
        className="inline-flex min-h-11 items-center gap-1.5 text-[0.8125rem] whitespace-nowrap text-muted-foreground [anchor-name:--business-status]"
        popoverTarget="business-status-detail"
      >
        <span
          className={`size-1.5 rounded-full ${online ? "bg-ok" : "bg-warn"}`}
          aria-hidden="true"
        />
        {online ? "En línea" : "Sin conexión"}
        {count > 0 && (
          <span className="max-[30rem]:hidden">
            <span aria-hidden="true"> · </span>
            {count} {count === 1 ? "pendiente" : "pendientes"}
          </span>
        )}
      </button>
      <div
        id="business-status-detail"
        popover="auto"
        className="inset-auto mt-1 w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-border bg-card p-4 text-[0.8125rem] text-foreground shadow-sm [position-anchor:--business-status] [position-area:bottom_span-left]"
      >
        <p className="mb-1 font-semibold wrap-anywhere">{heading}</p>
        <p role="status">{statusDetail(online, count, pending?.scope)}</p>
        {pending?.onSync && (
          <Button
            variant="outline"
            className="mt-3 w-full"
            disabled={!online || pending.syncing}
            onClick={pending.onSync}
          >
            {pending.syncing ? "Sincronizando…" : count ? "Sincronizar ahora" : "Actualizar"}
          </Button>
        )}
      </div>
    </div>
  );
}

export function BusinessFrame({
  business: loaded,
  permissions: loadedPermissions,
  active,
  previewPalette,
  operator: loadedOperator,
  device: loadedDevice,
  pending,
  contentId = "business-content",
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 860px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const [remembered] = useState(rememberedFrame);
  const { business, permissions, operator, device } = loaded
    ? {
        business: loaded,
        permissions: loadedPermissions,
        operator: loadedOperator,
        device: loadedDevice,
      }
    : (remembered ?? { business: null, operator: loadedOperator, device: loadedDevice });
  const view = loaded
    ? JSON.stringify({
        business: { name: loaded.name, enabled_modules: loaded.enabled_modules },
        permissions,
        operator,
        device,
      } satisfies FrameView)
    : null;
  useEffect(() => {
    if (view) rememberFrame(view);
  }, [view]);
  const saved = loaded?.accent;
  useEffect(() => {
    if (saved) rememberPalette(saved);
  }, [saved]);
  // On <html> so portaled dialogs and popovers share the palette.
  const palette = previewPalette ?? saved;
  useEffect(() => {
    if (palette) document.documentElement.dataset.palette = palette;
  }, [palette]);
  const online = useOnline();
  const links = availableBusinessLinks(business?.enabled_modules, permissions);
  function closeNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setOpen(false);
  }
  const sidebar = (onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void) => (
    <>
      <Wordmark name={business?.name} onNavigate={onNavigate} />
      <BusinessNavigation links={links} active={active} onNavigate={onNavigate} />
      <Profile operator={operator} device={device} />
    </>
  );

  return (
    <div
      className={`grid min-h-dvh grid-cols-[minmax(0,1fr)] bg-background text-foreground ${business ? "min-[860px]:grid-cols-[15.5rem_minmax(0,1fr)]" : ""}`}
    >
      <a
        className="fixed start-2 top-2 z-60 -translate-y-[calc(100%+1rem)] rounded-lg bg-foreground px-3 py-2 text-background focus:translate-y-0"
        href={`#${contentId}`}
      >
        Ir al contenido
      </a>
      {business && (
        <aside
          data-sidebar
          className="sticky top-0 hidden h-dvh flex-col self-start overflow-auto border-r border-border bg-background px-8 pt-10 pb-8 min-[860px]:flex"
        >
          {sidebar()}
        </aside>
      )}
      <div className="min-w-0">
        <header className="sticky top-0 z-3 flex items-center gap-3 border-b border-border bg-background px-5 py-3 min-[860px]:border-b-0 min-[860px]:px-10 min-[860px]:py-4">
          {business && (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger
                render={
                  <Button
                    variant="ghost"
                    size="compact"
                    className="-ml-2.5 min-[860px]:hidden"
                    aria-label="Abrir navegación"
                  />
                }
              >
                <Menu aria-hidden="true" />
              </DialogTrigger>
              <DialogContent
                data-sidebar
                className="top-0 left-0 flex h-dvh w-[min(290px,calc(100%-24px))] max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-auto overscroll-contain rounded-none border-r border-border bg-background px-8 pt-8 pb-6 text-[0.9375rem] ring-0 max-h-none duration-200 data-open:animate-in data-open:slide-in-from-left data-closed:animate-out data-closed:slide-out-to-left sm:max-w-none"
              >
                <DialogHeader className="sr-only">
                  <DialogTitle>Navegación</DialogTitle>
                  <DialogDescription>Áreas y módulos disponibles del negocio.</DialogDescription>
                </DialogHeader>
                {sidebar(closeNavigation)}
              </DialogContent>
            </Dialog>
          )}
          <Wordmark
            name={business?.name}
            className={`mr-auto [&_small]:hidden ${business ? "min-[860px]:hidden" : ""}`}
          />
          <Status
            online={online}
            pending={loaded ? pending : undefined}
            operator={operator}
            device={device}
          />
        </header>
        {children}
      </div>
    </div>
  );
}
