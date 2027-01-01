import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { createLocalStore, type LocalRecord } from "./storage";

const store = createLocalStore();

export function LocalViability() {
  const [label, setLabel] = useState("");
  const [records, setRecords] = useState<LocalRecord[]>([]);
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    store
      .read()
      .then((snapshot) => {
        setRecords(snapshot.records);
        setPending(snapshot.pending.length);
        setLoaded(true);
      })
      .catch(() =>
        setError("No se pudo leer el almacenamiento de este dispositivo. Recarga para reintentar."),
      )
      .finally(() => setBusy(false));
  }, []);

  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    const record = {
      id: crypto.randomUUID(),
      operationId: crypto.randomUUID(),
      label: label.trim(),
    };
    try {
      await store.save(record);
    } catch {
      setError(
        "No se guardó el registro ni su operación pendiente. Conserva el texto y vuelve a intentarlo.",
      );
      setBusy(false);
      return;
    }
    setRecords((current) => [...current, record]);
    setPending((current) => current + 1);
    setLabel("");
    setMessage("Guardado en este dispositivo. Pendiente de transmitir.");
    setBusy(false);
  }

  return (
    <div>
      <main className="max-w-[800px] pt-7 pb-12">
        <a className="text-[18px] font-[650] text-(--ivory)" href="/">
          Nomos / Inicio ↗
        </a>
        <header>
          <div>
            <p>03 / PREPARACIÓN</p>
            <h1 className="my-3 text-[clamp(34px,6vw,54px)] leading-[1.12] font-[650] tracking-[-1.5px]">
              Persistencia local
            </h1>
            <p>
              Prueba de viabilidad. Guarda un registro sintético y recupéralo al abrir sin conexión.
            </p>
          </div>
        </header>
        <section className="flex flex-col gap-5" aria-labelledby="local-test-heading">
          <div>
            <h2 id="local-test-heading">Registro de prueba</h2>
            <Badge variant="outline">Solo en este dispositivo</Badge>
          </div>
          <form onSubmit={save}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="local-label">Etiqueta de prueba</FieldLabel>
                <Input
                  id="local-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  required
                  maxLength={200}
                />
              </Field>
              <Button type="submit" disabled={!loaded || busy || !label.trim()}>
                Guardar en este dispositivo
              </Button>
            </FieldGroup>
          </form>
          {message ? (
            <Alert role="status" data-tone="success">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          ) : (
            <p role="status" />
          )}
          {error && (
            <Alert data-tone="error">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Separator />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[15px] font-[650]">Registros guardados</h3>
            <Badge variant="secondary">
              {!loaded
                ? "Pendientes sin consultar"
                : pending === 1
                  ? "1 operación pendiente"
                  : `${pending} operaciones pendientes`}
            </Badge>
          </div>
          <ul className="flex flex-col gap-3 text-[14px] [overflow-wrap:anywhere]">
            {records.map((record) => (
              <li key={record.id} className="border-l-[3px] border-l-primary px-3 py-2">
                {record.label}
              </li>
            ))}
          </ul>
        </section>
        <aside className="flex flex-col gap-5" aria-label="Estado de la aplicación">
          <Badge variant="outline">
            {offlineReady || !!navigator.serviceWorker?.controller
              ? "Disponible sin conexión"
              : "Preparando acceso sin conexión…"}
          </Badge>
          {needRefresh && (
            <>
              <p>
                La actualización conserva los registros y operaciones pendientes. Guarda el texto
                antes de actualizar.
              </p>
              <Button
                type="button"
                disabled={busy || !!label.trim()}
                onClick={() => void updateServiceWorker(true)}
              >
                Actualizar aplicación
              </Button>
            </>
          )}
          <p>
            Esta prueba conserva datos en este navegador. Borrar sus datos elimina la única copia de
            los pendientes.
          </p>
        </aside>
      </main>
    </div>
  );
}
