import { useState, type DragEvent } from "react";
import { Bot, Paperclip, PencilLine } from "lucide-react";
import { money } from "../marco/demo";
import type { Start } from "./data";
import { kindOf, sheet, type Import, type Kind, type Row } from "./importer";
import { AddProduct, MoneyInput, ProductList } from "./parts";

const titles: Record<Kind, string> = {
  foto: "Foto",
  archivo: "lista-precios.xlsx",
  texto: "Texto pegado",
  agente: "Enviado por tu agente",
};

// What the person gave, in its own shape. `mark` highlights the line being reviewed.
export function Source({ kind, mark }: { kind: Kind; mark?: string | null }) {
  return (
    <figure className={kind === "foto" ? "q-photo" : "q-doc"} aria-label="Original">
      <p className="q-source-title">{kind === "foto" ? "Café Laurel" : titles[kind]}</p>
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
    <div className="p-stack">
      {off && (
        <p className="n-help" data-error role="status">
          Sin conexión no se puede importar.
        </p>
      )}
      <form
        className="q-box"
        data-off={off || undefined}
        onDragOver={(e) => e.preventDefault()}
        onDrop={drop}
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) im.read("texto");
        }}
      >
        <textarea
          aria-label="Lo que quieres importar"
          placeholder="Pega, escribe o arrastra lo que tengas: lista, carta, hoja de cálculo, PDF, fotos…"
          disabled={off}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => take(e.clipboardData.files)}
        />
        <div className="q-box-bar">
          <label className="n-button q-attach">
            <Paperclip size={16} aria-hidden="true" /> Adjuntar
            <input type="file" multiple disabled={off} onChange={(e) => take(e.target.files)} />
          </label>
          <button className="n-primary" disabled={off || !text.trim()}>
            Importar
          </button>
        </div>
      </form>
      <div className="q-ways">
        <button className="n-button" disabled={off} onClick={() => setOpen("agent")}>
          <Bot size={16} aria-hidden="true" /> Usar mi agente
        </button>
        <button className="n-button" onClick={() => setOpen("manual")}>
          <PencilLine size={16} aria-hidden="true" /> A mano
        </button>
      </div>
      {open === "agent" && (
        <div className="p-stack q-agent">
          <p className="n-help">
            Dale este código a tu agente. Lo que envíe llega como borrador: no puede escribir sin
            que lo apruebes.
          </p>
          <output className="q-code">NOM-4821</output>
          <button className="n-button" onClick={() => im.read("agente")}>
            Simular que ya envió
          </button>
        </div>
      )}
      {open === "manual" && (
        <div className="p-stack">
          <ProductList s={s} />
          <AddProduct s={s} />
          {!!s.products.length && (
            <button className="n-primary p-wide" onClick={onManual}>
              Seguir
            </button>
          )}
        </div>
      )}
    </div>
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
          value={row.price ? String(row.price) : ""}
          placeholder="Precio"
          onChange={(v) => im.set(row.id, { price: Number(v) })}
        />
      )}
      {row.doubt && (
        <p className="q-why">
          {row.doubt.why}
          {row.doubt.options?.map((v) => (
            <button key={v} className="n-button" onClick={() => im.set(row.id, { price: v })}>
              {money(v)}
            </button>
          ))}
        </p>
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
      <p>Leyendo…</p>
    </div>
  );
}

export function Failed({ im, onManual }: { im: Import; onManual: () => void }) {
  return (
    <div className="p-stack" role="alert">
      <p>No pude leer lo que enviaste. No se creó nada.</p>
      <div className="p-actions">
        <button className="n-primary" onClick={im.restart}>
          Probar con otra cosa
        </button>
        <button className="n-button" onClick={onManual}>
          Reintentar después
        </button>
      </div>
    </div>
  );
}
