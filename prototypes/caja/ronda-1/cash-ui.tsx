import { useId, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CircleAlert,
  CloudOff,
  CloudUpload,
  Plus,
  Smartphone,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  amountOf,
  currentDevice,
  deviceOptions,
  money,
  type CashDemo,
  type Direction,
} from "./demo";

type DemoProps = { demo: CashDemo };

export function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <header className="cash-section-title">
      <h2>{title}</h2>
      {detail && <p>{detail}</p>}
    </header>
  );
}

export function StateBadge({ demo }: DemoProps) {
  return (
    <Badge
      className="cash-state"
      data-open={!!demo.register}
      variant={demo.register ? "default" : "outline"}
    >
      <span aria-hidden="true" /> {demo.status}
    </Badge>
  );
}

export function Notice({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  const Icon = warn ? CircleAlert : Check;
  return (
    <p className="cash-notice" data-warn={warn}>
      <Icon size={18} aria-hidden="true" /> <span>{children}</span>
    </p>
  );
}

export function Breakdown({ demo }: DemoProps) {
  if (!demo.register) return null;
  const sums = demo.movements.reduce(
    (result, entry) => {
      if (!entry.pending) result[entry.direction] += entry.amount;
      return result;
    },
    { in: 0n, out: 0n },
  );
  return (
    <dl className="cash-breakdown">
      <div>
        <dt>Fondo inicial</dt>
        <dd>{money(demo.register.opening)}</dd>
      </div>
      <div>
        <dt>Cobros netos</dt>
        <dd>+{money(demo.register.netSales)}</dd>
      </div>
      <div>
        <dt>Entradas de efectivo</dt>
        <dd>+{money(sums.in)}</dd>
      </div>
      <div>
        <dt>Retiros de efectivo</dt>
        <dd>−{money(sums.out)}</dd>
      </div>
    </dl>
  );
}

type Filter = "all" | "in" | "out";
export function MovementList({
  demo,
  filterable = false,
  limit,
}: DemoProps & { filterable?: boolean; limit?: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const rows = demo.movements
    .filter((item) => filter === "all" || item.direction === filter)
    .slice(0, limit);
  const filters = [
    ["all", "Todos"],
    ["in", "Entradas"],
    ["out", "Retiros"],
  ] as const;
  return (
    <>
      {filterable && (
        <div className="cash-filters" role="group" aria-label="Filtrar movimientos">
          {filters.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === filter}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {!rows.length ? (
        <p className="cash-empty">
          {filter === "all"
            ? "Todavía no hay movimientos en este turno."
            : "No hay movimientos de este tipo."}
        </p>
      ) : (
        <ul aria-label="Movimientos de caja" className="cash-movements">
          {rows.map(({ id, direction, amount, reason, actor, device, time, pending }) => {
            const incoming = direction === "in";
            const Icon = incoming ? ArrowDownLeft : ArrowUpRight;
            return (
              <li key={id}>
                <span className="cash-movement-icon" data-in={incoming}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="cash-movement-info">
                  <strong>{reason}</strong>
                  <small>
                    {time} · {actor} · {device}
                  </small>
                  {pending && (
                    <span className="cash-pending-label">
                      <CloudUpload size={13} aria-hidden="true" /> Guardado en este celular
                    </span>
                  )}
                </div>
                <strong className="cash-movement-amount" data-in={incoming}>
                  <span className="sr-only">{incoming ? "Entrada" : "Retiro"}: </span>
                  {incoming ? "+" : "−"}
                  {money(amount)}
                </strong>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

export function RecordButton({
  demo,
  action,
  label = "Registrar movimiento",
}: DemoProps & { action: () => void; label?: string }) {
  return (
    <Button type="button" onClick={action} disabled={!demo.canMove}>
      <Plus aria-hidden="true" /> {label}
    </Button>
  );
}

export function MoveForm({
  demo,
  onDone,
  onCancel,
  initialDirection = "in",
}: DemoProps & { onDone: () => void; onCancel: () => void; initialDirection?: Direction }) {
  const id = useId();
  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = amountOf(amount);
    if (parsed === null || parsed <= 0n || !reason.trim()) {
      setError("Escribe un importe positivo y un concepto. Usa coma si necesitas decimales.");
      return;
    }
    if (demo.move(direction, parsed, reason)) onDone();
    else setError("Este celular ya no puede registrar movimientos.");
  }
  return (
    <form className="cash-form" onSubmit={submit}>
      <label>
        Tipo de movimiento
        <select
          value={direction}
          onChange={(e) => setDirection(e.target.value === "out" ? "out" : "in")}
        >
          <option value="in">Entrada de efectivo</option>
          <option value="out">Retiro de efectivo</option>
        </select>
      </label>
      <label>
        Importe (COP)
        <Input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Ej. 20000"
          maxLength={16}
          required
          aria-describedby={error ? id : undefined}
        />
      </label>
      <label>
        Concepto
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ej. Cambio para mostrador"
          maxLength={500}
          required
        />
      </label>
      {!demo.online && (
        <Notice warn>Se guardará en este celular. El total no cambia hasta sincronizar.</Notice>
      )}
      {error && (
        <p className="cash-error" id={id} role="alert">
          {error}
        </p>
      )}
      <div className="cash-form-actions">
        <Button variant="outline" type="button" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={!demo.canMove}>
          Guardar movimiento
        </Button>
      </div>
    </form>
  );
}

export function OpenForm({
  demo,
  onDone,
  onCancel,
}: DemoProps & { onDone: () => void; onCancel?: () => void }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [participants, setParticipants] = useState([currentDevice]);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = amountOf(amount);
    if (parsed === null || parsed < 0n) {
      setError("Escribe un fondo inicial de cero o más. Usa coma para decimales.");
      return;
    }
    if (demo.open(parsed, participants)) onDone();
    else setError("Conéctate e incluye este celular para abrir caja.");
  }
  return (
    <form className="cash-form" onSubmit={submit}>
      <label>
        Fondo inicial (COP)
        <Input
          inputMode="decimal"
          placeholder="Ej. 180000"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          maxLength={16}
          required
          aria-describedby={error ? id : undefined}
        />
      </label>
      <fieldset className="cash-pick-devices">
        <legend>Celulares que participarán</legend>
        {deviceOptions.map((name) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={participants.includes(name)}
              onChange={(e) =>
                setParticipants(
                  e.target.checked
                    ? [...participants, name]
                    : participants.filter((item) => item !== name),
                )
              }
            />
            <span>
              {name} {name === currentDevice && <small>Este celular</small>}
            </span>
          </label>
        ))}
      </fieldset>
      {!participants.includes(currentDevice) && (
        <Notice warn>Incluye Mostrador para abrir caja desde este celular.</Notice>
      )}
      {!demo.online && <Notice warn>Necesitas conexión para abrir caja.</Notice>}
      {error && (
        <p className="cash-error" id={id} role="alert">
          {error}
        </p>
      )}
      <div className="cash-form-actions">
        {onCancel && (
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          disabled={!demo.online || !demo.canManage || !participants.includes(currentDevice)}
        >
          Abrir caja
        </Button>
      </div>
    </form>
  );
}

export function SyncPanel({ demo }: DemoProps) {
  const Icon = demo.online ? CloudUpload : CloudOff;
  return (
    <div className="cash-sync">
      <span className="cash-sync-icon">
        <Icon size={19} aria-hidden="true" />
      </span>
      <div>
        <strong>
          {demo.online
            ? demo.pending
              ? `${demo.pending} ${demo.pending === 1 ? "operación pendiente" : "operaciones pendientes"}`
              : "Operaciones al día"
            : "Sin conexión"}
        </strong>
        <p>
          {!demo.online
            ? demo.pending
              ? `${demo.pending} ${demo.pending === 1 ? "operación guardada" : "operaciones guardadas"} en este celular.`
              : "Los movimientos nuevos se guardan en este celular."
            : demo.pending
              ? "Guardadas en Mostrador. Aún no cuentan en el efectivo esperado."
              : "No hay operaciones pendientes en este celular."}
        </p>
      </div>
      {demo.online ? (
        <Button variant="outline" type="button" onClick={demo.sync}>
          {demo.pending ? "Sincronizar ahora" : "Actualizar operaciones"}
        </Button>
      ) : (
        <Button variant="outline" type="button" onClick={() => demo.setOnline(true)}>
          Simular reconexión
        </Button>
      )}
    </div>
  );
}

export function Devices({ demo }: DemoProps) {
  return (
    <ul className="cash-devices" aria-label="Celulares del turno">
      {demo.devices.map(({ name, status }) => (
        <li key={name}>
          <Smartphone size={19} aria-hidden="true" />
          <div>
            <strong>{name}</strong>
            {name === currentDevice && <small>Este celular</small>}
          </div>
          <Badge
            variant={
              status === "lost" ? "destructive" : status === "finished" ? "default" : "outline"
            }
          >
            {status === "active" ? "En curso" : status === "finished" ? "Terminado" : "Perdido"}
          </Badge>
          {demo.canManage &&
            status === "active" &&
            (name === currentDevice ? (
              <Button
                type="button"
                variant="outline"
                disabled={!demo.canFinish}
                onClick={() => demo.finish(name)}
              >
                Terminar este celular
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                disabled={!demo.online || demo.pending > 0}
                onClick={() => demo.finish(name)}
              >
                Simular fin en {name}
              </Button>
            ))}
        </li>
      ))}
    </ul>
  );
}

export function CloseForm({ demo, onDone }: DemoProps & { onDone: () => void }) {
  const id = useId();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const counted = amountOf(amount);
  const blocker = !demo.canManage
    ? "No tienes permiso para cerrar caja."
    : !demo.online
      ? "Conéctate para cerrar caja."
      : demo.pending
        ? "Sincroniza las operaciones pendientes antes de cerrar."
        : demo.activeCount
          ? "Termina los celulares que siguen en curso antes de cerrar."
          : null;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (counted === null || counted < 0n) {
      setError("Escribe el efectivo contado, de cero o más.");
      return;
    }
    if (demo.close(counted, reason)) onDone();
    else setError("Aún no puedes cerrar este turno.");
  }
  return (
    <>
      {blocker && <Notice warn>{blocker}</Notice>}
      {!demo.canManage ? null : (
        <form className="cash-form" onSubmit={submit}>
          <p className="cash-subtle">Las cuentas abiertas continúan en el siguiente turno.</p>
          <label>
            Efectivo contado (COP)
            <Input
              inputMode="decimal"
              value={amount}
              placeholder="Ej. 405000"
              maxLength={16}
              onChange={(e) => setAmount(e.target.value)}
              disabled={!demo.canClose}
              required
              aria-describedby={error ? id : undefined}
            />
          </label>
          {demo.hasLost && (
            <>
              <Notice warn>
                Faltan operaciones del celular perdido. El cierre quedará por revisar.
              </Notice>
              <label>
                Motivo del cierre
                <Input
                  value={reason}
                  maxLength={500}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={!demo.canClose}
                  required
                />
              </label>
            </>
          )}
          {counted !== null && counted >= 0n && (
            <p className="cash-count-difference">
              Diferencia respecto al efectivo esperado:{" "}
              <strong>{money(counted - demo.expected)}</strong>
            </p>
          )}
          {error && (
            <p className="cash-error" id={id} role="alert">
              {error}
            </p>
          )}
          <div className="cash-form-actions">
            <Button
              type="submit"
              variant="destructive"
              disabled={!demo.canClose || (demo.hasLost && !reason.trim())}
            >
              Confirmar cierre
            </Button>
          </div>
        </form>
      )}
    </>
  );
}

export function Receipt({ demo }: DemoProps) {
  const receipt = demo.receipt;
  if (!receipt) return null;
  return (
    <div className="cash-receipt">
      <Badge variant={receipt.reason ? "destructive" : "default"}>
        {receipt.reason ? "Cierre por revisar" : "Cierre registrado"}
      </Badge>
      <dl className="cash-breakdown">
        <div>
          <dt>Efectivo esperado</dt>
          <dd>{money(receipt.expected)}</dd>
        </div>
        <div>
          <dt>Efectivo contado</dt>
          <dd>{money(receipt.counted)}</dd>
        </div>
        <div>
          <dt>Diferencia</dt>
          <dd>{money(receipt.counted - receipt.expected)}</dd>
        </div>
      </dl>
      {receipt.reason && <p className="cash-subtle">Motivo: {receipt.reason}</p>}
    </div>
  );
}
