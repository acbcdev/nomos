import { useState, type ReactNode } from "react";
import { ArrowRight, Banknote, ChevronDown, History, Plus, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Breakdown,
  CloseForm,
  Devices,
  MoveForm,
  MovementList,
  Notice,
  OpenForm,
  Receipt,
  RecordButton,
  SectionTitle,
  StateBadge,
  SyncPanel,
} from "./cash-ui";
import { money, type CashDemo } from "./demo";

type Panel = "open" | "move" | "history" | "close";
const panels: Record<Panel, [string, string]> = {
  open: ["Abrir caja del turno", "Indica el fondo y selecciona los celulares que participarán."],
  move: ["Registrar movimiento", "Registra una entrada o un retiro de efectivo de esta caja."],
  history: ["Historial de movimientos", "Entradas y retiros registrados en este turno."],
  close: ["Cerrar turno de caja", "Termina los celulares y registra el efectivo contado."],
};

export function Pulso({ demo }: { demo: CashDemo }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [open, setOpen] = useState(false);
  const show = (next: Panel) => {
    setPanel(next);
    setOpen(true);
  };
  const dismiss = () => setOpen(false);
  const contents: Record<Panel, ReactNode> = {
    open: <OpenForm demo={demo} onDone={dismiss} onCancel={dismiss} />,
    move: <MoveForm demo={demo} onDone={dismiss} onCancel={dismiss} />,
    history: <MovementList demo={demo} filterable />,
    close: (
      <div className="cash-dialog-body">
        <SyncPanel demo={demo} />
        <Devices demo={demo} />
        <CloseForm demo={demo} onDone={dismiss} />
      </div>
    ),
  };

  return (
    <div className="cash-variant cash-pulse">
      <div className="cash-pulse-grid">
        <section className="cash-pulse-hero" aria-labelledby="pulse-total">
          <div className="cash-pulse-hero-top">
            <StateBadge demo={demo} />
            <Banknote aria-hidden="true" />
          </div>
          {demo.register ? (
            <>
              <div className="cash-pulse-amount">
                <h2 id="pulse-total">
                  Efectivo esperado <span>· COP</span>
                </h2>
                <p>{money(demo.expected)}</p>
                <span className="cash-pulse-estimate" data-partial={demo.partial}>
                  <i aria-hidden="true" /> {demo.estimateLabel}
                </span>
              </div>
              <details className="cash-pulse-breakdown">
                <summary>
                  Así se calcula <ChevronDown size={17} aria-hidden="true" />
                </summary>
                <Breakdown demo={demo} />
              </details>
            </>
          ) : (
            <div className="cash-pulse-amount">
              <h2 id="pulse-total">{demo.receipt ? "Turno cerrado" : "Caja lista para abrir"}</h2>
              <p>{demo.receipt ? money(demo.receipt.counted) : "Inicia el turno"}</p>
              <span>
                {demo.receipt
                  ? "Efectivo contado · COP"
                  : "Registra el fondo inicial para empezar a cobrar."}
              </span>
            </div>
          )}
        </section>
        <section className="cash-card cash-pulse-actions">
          <SectionTitle title={demo.register ? "Acciones del turno" : "Siguiente turno"} />
          {demo.register ? (
            <>
              <RecordButton demo={demo} action={() => show("move")} />
              <Button variant="outline" onClick={() => show("history")}>
                <History aria-hidden="true" /> Ver movimientos
              </Button>
              <button type="button" className="cash-pulse-close" onClick={() => show("close")}>
                <Smartphone size={18} aria-hidden="true" />
                <span>
                  <strong>{demo.canManage ? "Preparar cierre" : "Ver celulares"}</strong>
                  <small>
                    {demo.activeCount
                      ? `${demo.activeCount} ${demo.activeCount === 1 ? "celular en curso" : "celulares en curso"}`
                      : demo.hasLost
                        ? "Con revisión pendiente"
                        : "Celulares terminados"}
                  </small>
                </span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <p className="cash-subtle">Selecciona qué celulares usarán la caja de este turno.</p>
              <Button onClick={() => show("open")} disabled={!demo.canManage || !demo.online}>
                <Plus aria-hidden="true" /> Abrir caja
              </Button>
              {!demo.online && <Notice warn>Necesitas conexión para abrir caja.</Notice>}
            </>
          )}
        </section>
      </div>
      {demo.register && (
        <div className="cash-card cash-pulse-sync">
          <SyncPanel demo={demo} />
        </div>
      )}
      {demo.receipt && (
        <section className="cash-card">
          <SectionTitle title="Resumen del último cierre" />
          <Receipt demo={demo} />
        </section>
      )}
      <Dialog
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(open) => {
          if (!open) setPanel(null);
        }}
      >
        {panel && (
          <DialogContent className="cash-dialog">
            <DialogHeader>
              <DialogTitle>{panels[panel][0]}</DialogTitle>
              <DialogDescription>{panels[panel][1]}</DialogDescription>
            </DialogHeader>
            {contents[panel]}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
