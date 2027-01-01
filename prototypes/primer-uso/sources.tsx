import { useState, type DragEvent } from "react";
import { money } from "../marco/demo";
import type { Start } from "./data";
import { kindOf, sheet, type Import, type Kind, type Row } from "./importer";
import { AddProduct, MoneyInput, ProductList } from "./parts";

export const sourceTitle: Record<Kind, string> = {
  foto: "Foto",
  archivo: "lista-precios.xlsx",
  texto: "Texto pegado",
  agente: "Enviado por tu agente",
};

// What the person gave, in its own shape. `mark` highlights the line being reviewed.
export function Source({ kind, mark }: { kind: Kind; mark?: string | null }) {
  return (
    <figure className={kind === "foto" ? "q-photo" : "q-doc"} aria-label="Original">
      {kind === "foto" && <p className="q-photo-title">Café Laurel</p>}
      <ul>
        {sheet.map((l) => (
          <li key={l.id} data-mark={mark === l.id || undefined}>
            <span>{l.text}</span>
            <span data-smudged={(kind === "foto" && l.smudged) || undefined}>
              {kind !== "foto" && l.smudged ? "??" : l.price}
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

// One way in for anything: attach, drop or paste. Agent and manual entry stay beside it.
export function Sources({ im, s, onManual }: { im: Import; s: Start; onManual: () => void }) {
  const [open, setOpen] = useState<"agent" | "manual" | null>(s.products.length ? "manual" : null);
  const [text, setText] = useState("");
  const off = !im.online;
  const take = (files: FileList | null) => {
    if (files?.length) im.read(kindOf(files[0]));
  };
  function drop(e: DragEvent) {
    e.preventDefault();
    if (e.dataTransfer.files.length) take(e.dataTransfer.files);
    else setText(e.dataTransfer.getData("text"));
  }
  return (
    <>
      <form
        onDragOver={(e) => e.preventDefault()}
        onDrop={drop}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) im.read("texto");
        }}
      >
        <label className="i-field">
          <span className="i-label">Pega o arrastra lo que tengas</span>
          <textarea
            id="q-paste"
            className="i-in q-paste"
            placeholder="Lista, carta, hoja de cálculo, PDF, fotos…"
            disabled={off}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => take(e.clipboardData.files)}
          />
        </label>
        {off && (
          <p className="n-help" data-error role="status">
            Sin conexión no se puede importar.
          </p>
        )}
        <div className="h-detail-actions q-spread">
          <label className="n-button q-attach">
            Adjuntar
            <input type="file" multiple disabled={off} onChange={(e) => take(e.target.files)} />
          </label>
          <button className="n-primary" disabled={off || !text.trim()}>
            Importar
          </button>
        </div>
      </form>
      <p className="q-alt">
        <button className="h-more" disabled={off} onClick={() => setOpen("agent")}>
          Usar mi agente
        </button>
        <button className="h-more" onClick={() => setOpen("manual")}>
          Escribir a mano
        </button>
      </p>
      {open === "agent" && (
        <>
          <p className="n-help">
            Dale este código a tu agente. Lo que envíe llega como borrador: no puede escribir sin
            que lo apruebes.
          </p>
          <div className="h-detail-actions q-spread">
            <output className="q-code">NOM-4821</output>
            <button className="n-button" onClick={() => im.read("agente")}>
              Simular que ya envió
            </button>
          </div>
        </>
      )}
      {open === "manual" && (
        <>
          <ProductList s={s} />
          <AddProduct s={s} />
          {!!s.products.length && (
            <div className="h-detail-actions">
              <button className="n-primary" onClick={onManual}>
                Seguir
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

// One proposed product, editable. A doubt offers the values read, never a guess.
export function RowFields({ im, row, onFocus }: { im: Import; row: Row; onFocus?: () => void }) {
  return (
    <div className="q-row" data-doubt={row.doubt ? "" : undefined} onFocus={onFocus}>
      <input
        className="i-in"
        aria-label="Producto"
        value={row.name}
        onChange={(e) => im.set(row.id, { name: e.target.value })}
      />
      {row.byAmount ? (
        <button className="n-button" onClick={() => im.set(row.id, { byAmount: false })}>
          Por importe
        </button>
      ) : (
        <MoneyInput
          id={`q-${row.id}`}
          label={`Precio de ${row.name}`}
          value={row.price ? String(row.price) : ""}
          placeholder="Precio"
          onChange={(v) => im.set(row.id, { price: Number(v) })}
        />
      )}
      {row.doubt && (
        <div className="q-why">
          <span className="n-state" data-tone="warn">
            {row.doubt.why}
          </span>
          {row.doubt.options?.map((v) => (
            <button key={v} className="n-button" onClick={() => im.set(row.id, { price: v })}>
              {money(v)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function leftOut(im: Import) {
  const n = im.pending.length;
  return n
    ? `${n === 1 ? "1 producto sin precio queda" : `${n} productos sin precio quedan`} fuera.`
    : "";
}

export function Reading({ kind }: { kind: Kind }) {
  return (
    <div className="q-reading" role="status">
      <Source kind={kind} />
      <p className="n-help">Leyendo…</p>
    </div>
  );
}

export function Failed({ im, onLater }: { im: Import; onLater: () => void }) {
  return (
    <div role="alert">
      <p className="h-empty">No pude leer lo que enviaste. No se creó nada.</p>
      <div className="h-detail-actions">
        <button className="n-button" onClick={onLater}>
          Reintentar después
        </button>
        <button className="n-primary" onClick={im.restart}>
          Probar con otra cosa
        </button>
      </div>
    </div>
  );
}
