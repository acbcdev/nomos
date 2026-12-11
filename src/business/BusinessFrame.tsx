import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { ArrowDownUp, Menu, Store, Wifi, WifiOff } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { BusinessNavigation, type BusinessDestination } from "./BusinessNavigation";
import { availableBusinessLinks } from "./business-navigation-links";
import "./business-frame.css";

type Props = {
  business: { name: string; enabled_modules: string[]; accent?: string } | null;
  permissions?: Record<string, boolean> | null;
  active: BusinessDestination;
  contentId?: string;
  operator?: string | null;
  pending?: { count: number; scope: "negocio" | "ventas" };
  children: ReactNode;
};

const titles: Record<BusinessDestination, string> = {
  inicio: "Inicio",
  pedidos: "Pedidos",
  mesas: "Mesas",
  inventario: "Inventario",
  gastos: "Gastos",
  notas: "Notas",
  configuracion: "Configuración",
};

function subscribeOnline(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

function onlineSnapshot() {
  return navigator.onLine;
}

function BusinessIdentity({
  name,
  onNavigate,
}: {
  name?: string;
  onNavigate?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <a
      href="/"
      className="business-identity"
      aria-label={name ? `${name}, inicio` : "Nomos, inicio"}
      onClick={onNavigate}
    >
      <span className="business-identity-mark">
        <Store aria-hidden="true" />
      </span>
      <strong>{name || "Nomos"}</strong>
    </a>
  );
}

export function BusinessFrame({
  business,
  permissions,
  active,
  operator,
  pending,
  contentId = "business-content",
  children,
}: Props) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 840px)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) setOpen(false);
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  const online = useSyncExternalStore(subscribeOnline, onlineSnapshot);
  const links = availableBusinessLinks(business?.enabled_modules, permissions);
  const quick = links.filter((link) => link.key === "pedidos" || link.key === "mesas");
  const Connection = online ? Wifi : WifiOff;
  const hasPending = !!pending?.count;
  function closeNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) setOpen(false);
  }

  return (
    <div
      className="business-frame"
      data-accent={business?.accent ?? "menta"}
      data-has-business={!!business}
    >
      <a className="business-frame-skip" href={`#${contentId}`}>
        Ir al contenido
      </a>
      {business && (
        <aside className="business-frame-sidebar">
          <BusinessIdentity name={business.name} />
          <BusinessNavigation links={links} active={active} />
          {operator && <p className="business-frame-operator">{operator}</p>}
        </aside>
      )}
      <div className="business-frame-workspace">
        <header className="business-frame-header">
          <div className="business-frame-topbar">
            {business && (
              <div className="business-mobile-menu">
                <Dialog open={open} onOpenChange={setOpen}>
                  <DialogTrigger
                    render={
                      <Button variant="outline" size="icon-sm" aria-label="Abrir navegación" />
                    }
                  >
                    <Menu aria-hidden="true" />
                  </DialogTrigger>
                  <DialogContent
                    className="business-nav-drawer"
                    data-accent={business.accent ?? "menta"}
                  >
                    <DialogHeader className="sr-only">
                      <DialogTitle>Navegación</DialogTitle>
                      <DialogDescription>
                        Áreas y módulos disponibles del negocio.
                      </DialogDescription>
                    </DialogHeader>
                    <BusinessIdentity name={business.name} onNavigate={closeNavigation} />
                    <BusinessNavigation
                      links={links}
                      active={active}
                      onNavigate={closeNavigation}
                    />
                    {operator && <p className="business-frame-operator">{operator}</p>}
                  </DialogContent>
                </Dialog>
              </div>
            )}
            <div className="business-frame-heading">
              <BusinessIdentity name={business?.name} />
              <span className="business-frame-module">{titles[active]}</span>
            </div>
            <div className="business-frame-status" aria-live="polite">
              <span className="business-connection" data-online={online}>
                <Connection aria-hidden="true" /> {online ? "Red disponible" : "Red desconectada"}
              </span>
              {hasPending && pending && (
                <span
                  className="business-pending"
                  title={
                    pending.scope === "ventas"
                      ? "Ventas pendientes de sincronización"
                      : "Operaciones pendientes de sincronización"
                  }
                >
                  <ArrowDownUp aria-hidden="true" />
                  {pending.count} {pending.count === 1 ? "pendiente" : "pendientes"}
                </span>
              )}
            </div>
          </div>
          {business && quick.length > 0 && (
            <nav className="business-quick-links" aria-label="Accesos del turno">
              {quick.map((link) => (
                <a
                  key={link.key}
                  href={link.href}
                  className={buttonVariants({ variant: link.key === active ? "default" : "ghost" })}
                  aria-current={link.key === active ? "page" : undefined}
                >
                  {link.label}
                </a>
              ))}
            </nav>
          )}
        </header>
        {children}
      </div>
    </div>
  );
}
