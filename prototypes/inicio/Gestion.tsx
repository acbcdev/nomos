import { money } from "../marco/demo";
import { Link, type Frame } from "../marco/ui";

// What each management module would say on Inicio today. Read-only; work happens in the module.
const low = ["Leche entera", "vasos de 12 oz"];
// Same day as prototypes/gastos/data.ts: Panadería Norte, azúcar (draft), hielo, café.
const expenses = [
  { amount: 48000, receipt: true },
  { amount: 21000, receipt: false },
  { amount: 24000, receipt: false },
  { amount: 142000, receipt: true },
];
const spent = expenses.reduce((sum, e) => sum + e.amount, 0);
const minis = [
  { id: "inventario", title: "Inventario", sentence: `${low.join(" y ")} por debajo del mínimo.` },
  {
    id: "gastos",
    title: "Gastos",
    sentence: `${expenses.length} gastos hoy por ${money(spent)}; ${expenses.filter((e) => !e.receipt).length} sin comprobante.`,
  },
  { id: "notas", title: "Notas", sentence: "Nuevo apunte: preparar el cold brew." },
] as const;

// Gestión on Inicio: one line per module, written as a sentence. Detail lives in the module.
export function GestionSummary({ frame }: { frame: Frame }) {
  return (
    <section className="n-section" aria-labelledby="gestion-sum">
      <header className="n-section-head">
        <h2 id="gestion-sum">Gestión</h2>
      </header>
      <ul className="g-sum">
        {minis.map((m) => (
          <li key={m.id}>
            <Link frame={frame} to={m.id} className="g-sum-row">
              <b>{m.title}</b>
              <span>{m.sentence}</span>
              <span className="g-go" aria-hidden="true">
                →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
