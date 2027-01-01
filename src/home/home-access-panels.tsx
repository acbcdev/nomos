import type { ReactNode } from "react";
import { HomeLink, link, muted } from "./home-panels";
import type { HomeBusiness, HomeView } from "./home-view";

function AccessPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby="home-access"
      className="mt-3 max-w-[620px] rounded-lg border border-border bg-card p-5"
    >
      <h2
        id="home-access"
        className="mb-1.5 font-serif text-[1.375rem] leading-tight font-normal tracking-[-0.01em]"
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

export function MissingBusiness({
  entered,
  online,
  onRetry,
}: {
  /** Someone entered on this device, but their business could not be read. */
  entered: boolean;
  online: boolean;
  onRetry: () => void;
}) {
  if (entered || !online)
    return (
      <AccessPanel
        title={online ? "No pudimos cargar el inicio" : "Sin conexión y sin negocio guardado"}
      >
        <p className={muted}>
          {online
            ? "Vuelve a intentar para consultar tu espacio de trabajo."
            : "Conéctate para entrar a tu negocio."}
        </p>
        {online && (
          <button className={link} type="button" onClick={onRetry}>
            Reintentar
          </button>
        )}
      </AccessPanel>
    );
  return (
    <AccessPanel title="Entra a tu negocio">
      <p className={muted}>
        Usa tu correo o tu PIN. Si empiezas ahora, ahí mismo creas el negocio.
      </p>
      <HomeLink primary href="/entrar">
        Entrar
      </HomeLink>
    </AccessPanel>
  );
}

export function NoModules({ data, business }: { data: HomeView; business: HomeBusiness }) {
  const canConfigure = data.permissions["businesses.write"];
  return (
    <AccessPanel
      title={
        business.enabled_modules.length ? "No tienes módulos disponibles" : "No hay módulos activos"
      }
    >
      <p className={muted}>
        {canConfigure
          ? "Habilita los módulos que necesita el negocio desde Configuración."
          : "Pide a quien administra el negocio que revise los módulos y tus permisos."}
      </p>
      {canConfigure && (
        <HomeLink primary href="/configuracion#business-settings">
          Abrir configuración
        </HomeLink>
      )}
    </AccessPanel>
  );
}
