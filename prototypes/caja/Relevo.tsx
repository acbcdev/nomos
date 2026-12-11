import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Banknote, Check, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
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

const steps = ["Operar", "Preparar cierre", "Contar y cerrar"] as const;

function Stepper({
  step,
  onStep,
  demo,
}: {
  step: number;
  onStep: (step: number) => void;
  demo: CashDemo;
}) {
  return (
    <ol className="cash-steps" aria-label="Pasos del turno">
      {steps.map((label, i) => {
        const done =
          !!demo.receipt ||
          (i === 0 && !!demo.register && demo.activeCount === 0) ||
          (i === 1 && demo.canClose);
        return (
          <li key={label}>
            <button
              className="cash-step"
              type="button"
              aria-current={step === i ? "step" : undefined}
              disabled={!demo.register && i > 0}
              onClick={() => onStep(i)}
            >
              <span aria-hidden="true">{done ? <Check size={16} /> : `0${i + 1}`}</span> {label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Tile({
  index,
  title,
  children,
  done,
}: {
  index: string;
  title: string;
  children: ReactNode;
  done: boolean;
}) {
  return (
    <section className="cash-step-tile">
      <span className="cash-step-marker" data-done={done} aria-hidden="true">
        {done ? <Check size={16} /> : index}
      </span>
      <div>
        <h3>
          {title}
          {done && <span className="sr-only"> (listo)</span>}
        </h3>
        {children}
      </div>
    </section>
  );
}

export function Relevo({ demo }: { demo: CashDemo }) {
  const [step, setStep] = useState(0);
  const [recording, setRecording] = useState(false);
  const stage = useRef<HTMLElement>(null);
  const focusStage = useRef(false);
  const showStep = (next: number, focus = false) => {
    focusStage.current = focus;
    setRecording(false);
    setStep(next);
  };
  const isOpen = !!demo.register;
  useLayoutEffect(() => {
    if (focusStage.current) {
      stage.current?.focus();
      focusStage.current = false;
    }
  }, [step, isOpen]);
  const preparing = step === 1;
  const closing = step === 2;
  return (
    <div className="cash-variant cash-relay">
      <Stepper step={step} onStep={showStep} demo={demo} />
      <div className="cash-relay-layout">
        <section className="cash-card cash-relay-stage" ref={stage} tabIndex={-1}>
          {!demo.register ? (
            <>
              <SectionTitle
                title={demo.receipt ? "Turno cerrado" : "Prepara la apertura"}
                detail={
                  demo.receipt
                    ? "Las cuentas abiertas continúan en el siguiente turno."
                    : "Cuánto efectivo hay en caja y quién va a operar."
                }
              />
              {demo.receipt && <Receipt demo={demo} />}
              {demo.receipt ? (
                <details key="reopen" className="cash-relay-details">
                  <summary>
                    Abrir un nuevo turno <ChevronRight size={16} aria-hidden="true" />
                  </summary>
                  <OpenForm demo={demo} onDone={() => showStep(0, true)} />
                </details>
              ) : (
                <OpenForm demo={demo} onDone={() => showStep(0, true)} />
              )}
            </>
          ) : preparing ? (
            <>
              <SectionTitle
                title="Prepara el cierre"
                detail="Primero sincroniza las operaciones. Luego termina cada celular vigente."
              />
              <Tile
                index="1"
                title="Sincroniza las operaciones"
                done={demo.online && demo.pending === 0}
              >
                <SyncPanel demo={demo} />
              </Tile>
              <Tile index="2" title="Termina los celulares del turno" done={demo.activeCount === 0}>
                <Devices demo={demo} />
              </Tile>
              {demo.hasLost && (
                <Notice warn>
                  El celular perdido no bloquea el conteo, pero el cierre quedará por revisar.
                </Notice>
              )}
              <div className="cash-form-actions">
                <Button type="button" onClick={() => showStep(2, true)} disabled={!demo.canClose}>
                  Ir al conteo <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            </>
          ) : closing ? (
            <>
              <SectionTitle
                title="Cuenta el efectivo"
                detail="Compara el dinero de la caja con el efectivo esperado."
              />
              <CloseForm demo={demo} onDone={() => showStep(0, true)} />
              {!demo.canClose && (
                <Button type="button" variant="outline" onClick={() => showStep(1, true)}>
                  Volver a preparar el cierre
                </Button>
              )}
            </>
          ) : (
            <>
              <div className="cash-relay-stage-head">
                <SectionTitle
                  title="Operar la caja"
                  detail="Registra entradas o retiros durante el turno."
                />
                {!recording && (
                  <RecordButton
                    demo={demo}
                    action={() => setRecording(true)}
                    label="Nuevo movimiento"
                  />
                )}
              </div>
              {recording && (
                <div className="cash-relay-entry">
                  <h3>Nuevo movimiento</h3>
                  <MoveForm
                    demo={demo}
                    onDone={() => setRecording(false)}
                    onCancel={() => setRecording(false)}
                  />
                </div>
              )}
              <details key="movements" className="cash-relay-details">
                <summary>
                  Movimientos del turno <ChevronRight size={16} aria-hidden="true" />
                </summary>
                <MovementList demo={demo} filterable />
              </details>
              <div className="cash-form-actions">
                <Button type="button" variant="outline" onClick={() => showStep(1, true)}>
                  Ir a preparación <ArrowRight aria-hidden="true" />
                </Button>
              </div>
            </>
          )}
        </section>
        <aside className="cash-card cash-relay-aside" aria-label="Estado del turno">
          <div className="cash-relay-aside-head">
            <Banknote size={20} aria-hidden="true" />
            <StateBadge demo={demo} />
          </div>
          {demo.register ? (
            <>
              <div className="cash-relay-amount">
                <h2>Efectivo esperado · COP</h2>
                <strong>{money(demo.expected)}</strong>
                <p>{demo.estimateLabel}</p>
              </div>
              <Breakdown demo={demo} />
              {!preparing && <SyncPanel demo={demo} />}
            </>
          ) : (
            <p className="cash-subtle">Mostrador · Camila Gómez</p>
          )}
        </aside>
      </div>
    </div>
  );
}
