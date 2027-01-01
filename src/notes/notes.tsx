import type { ReactNode } from "react";
import { BusinessFrame } from "@/business/business-frame";
import { ModuleAccessNotice } from "@/business/module-access";
import { Lede, PageHead, PageLoading } from "@/business/page";
import { NotesBoard } from "./notes-board";
import { useNotes } from "./use-notes";

export function Notes() {
  const { view, actions, entered, loading, syncing, error, sync, discard } = useNotes();

  let body: ReactNode = null;
  if (view && actions) {
    if (!view.business.enabled_modules.includes("notas"))
      body = <ModuleAccessNotice cause={{ kind: "module-disabled", moduleName: "Notas" }} />;
    else if (!view.permissions["notes.write"])
      body = (
        <ModuleAccessNotice
          cause={{
            kind: "no-permission",
            moduleName: "Notas",
            permissionLabel: "Operar Notas",
            operator: view.operator,
          }}
        />
      );
    else body = <NotesBoard view={view} actions={actions} onDiscard={discard} />;
  } else if (loading) body = <PageLoading label="Cargando notas…" />;
  else if (!entered) body = <ModuleAccessNotice cause={{ kind: "no-session" }} />;

  return (
    <BusinessFrame
      business={view?.business ?? null}
      permissions={view?.permissions}
      active="notas"
      operator={view?.operator}
      pending={view ? { count: view.unsent, scope: "negocio", syncing, onSync: sync } : undefined}
    >
      <main
        id="business-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-[76rem] px-[clamp(20px,4vw,40px)] pt-4 pb-16 outline-none min-[860px]:pt-8"
      >
        <PageHead eyebrow="Gestión" title="Notas" className="mb-6!">
          <Lede>Apuntes y recetas del negocio.</Lede>
        </PageHead>
        {error && (
          <p role="alert" className="mb-4 text-[0.8125rem] text-destructive">
            {error}
          </p>
        )}
        {body}
      </main>
    </BusinessFrame>
  );
}
