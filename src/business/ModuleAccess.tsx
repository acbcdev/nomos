import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";

export type ModuleAccessCause =
  | { kind: "no-session"; detail?: string }
  | { kind: "no-business" }
  | { kind: "module-disabled"; moduleName: string }
  | { kind: "no-device"; detail?: string }
  | {
      kind: "no-permission";
      moduleName: string;
      permissionLabel: string;
      operator?: string | null;
      device?: string | null;
      canSwitchPerson?: boolean;
    };

const actionLink =
  "inline-flex min-h-11 w-fit items-center gap-1.5 text-[0.8125rem] font-semibold underline decoration-border underline-offset-[3px] hover:decoration-foreground";

function ActionLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={actionLink} href={href}>
      {children}
      <ArrowUpRight size={15} aria-hidden="true" />
    </a>
  );
}

/**
 * Shared blocked-access panel inside BusinessFrame.
 * Explains why a route cannot operate (session, module, device, or permission)
 * without redirecting away or 404ing.
 */
export function ModuleAccessNotice({
  cause,
  children,
}: {
  cause: ModuleAccessCause;
  children?: ReactNode;
}) {
  let title: string;
  let message: string;
  let meta: string | null = null;
  let primary: { href: string; label: string } | null = null;
  let showHome = true;

  switch (cause.kind) {
    case "no-session":
      title = "Inicia sesión para continuar";
      message = cause.detail ?? "Inicia sesión en Configuración para consultar este módulo.";
      primary = { href: "/configuracion", label: "Ir a Configuración" };
      showHome = false;
      break;
    case "no-business":
      title = "No hay un negocio disponible";
      message = "Revisa tu acceso o crea un negocio en Configuración.";
      primary = { href: "/configuracion", label: "Ir a Configuración" };
      showHome = false;
      break;
    case "module-disabled":
      title = `${cause.moduleName} está desactivado`;
      message = `El módulo ${cause.moduleName} está desactivado. Su historial se conserva.`;
      break;
    case "no-device":
      title = "Prepara este celular";
      message =
        cause.detail ??
        "Prepara este celular y entra con tu PIN en Configuración → Dispositivos para operar este módulo.";
      primary = { href: "/configuracion#dispositivos", label: "Configuración → Dispositivos" };
      break;
    case "no-permission": {
      title = `Sin permiso en ${cause.moduleName}`;
      message = `Esta persona no tiene permiso para operar ${cause.moduleName}. Necesitas el permiso «${cause.permissionLabel}».`;
      const parts = [cause.operator, cause.device].filter(Boolean);
      if (parts.length) meta = `Sesión activa: ${parts.join(" · ")}`;
      if (cause.canSwitchPerson) {
        primary = { href: "/configuracion#dispositivos", label: "Cambiar de persona" };
      }
      break;
    }
  }

  return (
    <>
      <section
        aria-label={title}
        className="max-w-[38rem] rounded-lg border border-border bg-card p-5"
      >
        <h2 className="font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]">
          {title}
        </h2>
        <p className="mt-2 text-[0.875rem] text-muted-foreground">{message}</p>
        {meta && <p className="mt-1.5 text-[0.8125rem] text-muted-foreground">{meta}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {primary && <ActionLink href={primary.href}>{primary.label}</ActionLink>}
          {showHome && <ActionLink href="/">Ir a Inicio</ActionLink>}
        </div>
      </section>
      {children}
    </>
  );
}
