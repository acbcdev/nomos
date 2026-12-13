import { useState, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { ChevronDown, Plus } from "lucide-react";
import { Section, State } from "@/business/page";
import { TableFloor, TableTile, type TableState } from "@/business/table-tile";
import { Button } from "@/components/ui/button";
import { tableAttention, type TableView } from "./table-views";

const views = [
  { id: "plano", label: "Plano" },
  { id: "ronda", label: "Ronda" },
  { id: "foco", label: "Foco" },
];

type Attention = TableView["attention"];
const tones = {
  deliver: "ok",
  active: "ok",
  pay: "warn",
  release: "warn",
  prepare: "info",
  capture: "none",
  available: "none",
} as const satisfies Record<Attention, "ok" | "warn" | "info" | "none">;

function tableState(table: TableView): TableState {
  if (table.status !== "occupied") return "free";
  return table.attention === "pay" ? "bill" : "busy";
}

const field =
  "min-h-11 w-full max-w-72 rounded-lg border border-input bg-card px-3 text-[0.9375rem] text-foreground";
const pane = "grid min-w-0 gap-4 outline-none focus-visible:outline-2 focus-visible:outline-ring";

type Props = {
  tables: TableView[];
  accountId: string;
  preferredTableId: string;
  isOnline: boolean;
  working: boolean;
  canOpenAccount: boolean;
  accountBlockReason: string;
  createTableForm: ReactNode;
  onOpenAccount: (tableId: string) => void;
  onSelectAccount: (accountId: string) => void;
  onReleaseTable: (table: TableView) => void;
};

export function SalesTables(props: Props) {
  const { tables, preferredTableId, isOnline, createTableForm } = props;
  const [selectedId, setSelectedId] = useState("");
  const [collapsedId, setCollapsedId] = useState("");
  const [order, setOrder] = useState("priority");
  const selected =
    tables.find((table) => table.id === selectedId) ??
    tables.find((table) => table.id === preferredTableId) ??
    tables[0];
  const occupied = tables.filter((table) => table.status === "occupied").length;
  const ordered = tables.toSorted((a, b) => {
    const byName = a.name.localeCompare(b.name, "es", { numeric: true });
    return order === "priority"
      ? tableAttention[a.attention].priority - tableAttention[b.attention].priority || byName
      : byName;
  });

  function selectTable(id: string) {
    setSelectedId(id);
    setCollapsedId("");
  }

  return (
    <div id="mesas">
      <Section
        id="sales-tables-title"
        title="Atención por mesa"
        count={`${occupied} ${occupied === 1 ? "ocupada" : "ocupadas"}`}
      >
        <Tabs.Root defaultValue="plano" className="grid min-w-0 gap-4">
          <Tabs.List aria-label="Vistas de mesas" activateOnFocus className="flex gap-0.5">
            {views.map(({ id, label }) => (
              <Tabs.Tab
                key={id}
                value={id}
                className="min-h-11 rounded-lg px-3.5 text-[0.8125rem] font-medium text-muted-foreground transition-colors hover:text-foreground aria-selected:bg-muted aria-selected:text-foreground"
              >
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
          <Tabs.Panel value="plano" className={pane}>
            {selected ? (
              <>
                <p className="text-[0.8125rem] text-muted-foreground">
                  Selecciona una mesa en la cuadrícula para ver sus cuentas.
                </p>
                <div className="grid items-start gap-6 min-[900px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                  <TableFloor label="Mesas del salón">
                    {tables.map((table) => (
                      <TableTile
                        key={table.id}
                        name={table.name}
                        state={tableState(table)}
                        status={tableAttention[table.attention].label}
                        label={`${table.name}, ${tableAttention[table.attention].label.toLocaleLowerCase("es")}, ${table.accounts.length} ${table.accounts.length === 1 ? "cuenta" : "cuentas"}`}
                        selected={table.id === selected.id}
                        onClick={() => selectTable(table.id)}
                      />
                    ))}
                  </TableFloor>
                  <TableDetails table={selected} {...props} />
                </div>
              </>
            ) : (
              <EmptyTables />
            )}
          </Tabs.Panel>
          <Tabs.Panel value="ronda" className={pane}>
            {selected ? (
              <>
                <label className="grid gap-1 text-[0.8125rem] text-muted-foreground">
                  <span>Orden de mesas</span>
                  <select
                    className={field}
                    value={order}
                    onChange={(event) => setOrder(event.target.value)}
                  >
                    <option value="priority">Siguiente acción</option>
                    <option value="name">Nombre de mesa</option>
                  </select>
                </label>
                <ul>
                  {ordered.map((table) => {
                    const expanded = selected.id === table.id && collapsedId !== table.id;
                    const detailId = `sales-table-round-${table.id}`;
                    return (
                      <li key={table.id} className="border-t border-border">
                        <button
                          type="button"
                          className="grid min-h-14 w-full grid-cols-[minmax(0,1fr)_auto_1.125rem] items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted aria-expanded:bg-muted"
                          aria-expanded={expanded}
                          aria-controls={detailId}
                          onClick={() =>
                            expanded ? setCollapsedId(table.id) : selectTable(table.id)
                          }
                        >
                          <span className="min-w-0">
                            <strong className="font-semibold wrap-anywhere">{table.name}</strong>
                            <small className="block text-[0.8125rem] text-muted-foreground wrap-anywhere">
                              {table.accounts.length
                                ? table.accounts.map((account) => account.name).join(", ")
                                : "Sin cuentas"}
                            </small>
                          </span>
                          <TableStatus attention={table.attention} />
                          <ChevronDown
                            size={17}
                            aria-hidden="true"
                            className={expanded ? "rotate-180" : ""}
                          />
                        </button>
                        <div className="p-2" id={detailId} hidden={!expanded}>
                          {expanded && <TableDetails table={table} {...props} />}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <EmptyTables />
            )}
          </Tabs.Panel>
          <Tabs.Panel value="foco" className={pane}>
            {selected ? (
              <>
                <label className="grid gap-1 text-[0.8125rem] text-muted-foreground">
                  <span>Mesa en foco</span>
                  <select
                    className={field}
                    value={selected.id}
                    onChange={(event) => selectTable(event.target.value)}
                  >
                    {tables.map((table) => (
                      <option key={table.id} value={table.id}>
                        {table.name}
                      </option>
                    ))}
                  </select>
                </label>
                <TableDetails table={selected} {...props} />
              </>
            ) : (
              <EmptyTables />
            )}
          </Tabs.Panel>
        </Tabs.Root>
        <div className="mt-6 border-t border-border pt-4">{createTableForm}</div>
        {!isOnline && (
          <p className="mt-3 text-[0.8125rem] text-muted-foreground">
            Mesas guardadas en la copia offline. Las operaciones pendientes se transmiten
            manualmente.
          </p>
        )}
      </Section>
    </div>
  );
}

function EmptyTables() {
  return (
    <p className="rounded-lg border border-dashed border-border p-3 text-muted-foreground">
      Aún no hay mesas. Cuando crees una, podrás verla aquí.
    </p>
  );
}

function TableStatus({ attention }: { attention: Attention }) {
  return <State tone={tones[attention]}>{tableAttention[attention].label}</State>;
}

function TableDetails({
  table,
  accountId,
  working,
  isOnline,
  canOpenAccount,
  accountBlockReason,
  onOpenAccount,
  onSelectAccount,
  onReleaseTable,
}: { table: TableView } & Pick<
  Props,
  | "accountId"
  | "working"
  | "isOnline"
  | "canOpenAccount"
  | "accountBlockReason"
  | "onOpenAccount"
  | "onSelectAccount"
  | "onReleaseTable"
>) {
  return (
    <div className="grid min-w-0 gap-3 rounded-lg border border-border bg-card p-5">
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="min-w-0 font-serif text-[1.625rem] leading-tight font-normal tracking-[-0.01em] wrap-anywhere">
          {table.name}
        </h3>
        <TableStatus attention={table.attention} />
      </header>
      {table.accounts.length ? (
        <ul>
          {table.accounts.map((account) => (
            <li
              key={account.id}
              className="flex items-center justify-between gap-3 border-t border-border py-2"
            >
              <div className="min-w-0">
                <strong className="font-semibold wrap-anywhere">{account.name}</strong>
                <small className="block text-[0.8125rem] text-muted-foreground">
                  {account.paid
                    ? `Pagada · ${tableAttention[account.attention].label.toLocaleLowerCase("es")}`
                    : tableAttention[account.attention].label}
                </small>
              </div>
              <Button
                size="sm"
                variant={account.id === accountId ? "secondary" : "outline"}
                disabled={working || !canOpenAccount}
                aria-label={`Atender cuenta de ${account.name}`}
                onClick={() => onSelectAccount(account.id)}
              >
                {account.id === accountId ? "Continuar" : "Atender"}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">Sin cuentas abiertas en esta mesa.</p>
      )}
      <div className="flex flex-wrap gap-1.5 empty:hidden">
        {canOpenAccount && (
          <Button variant="outline" disabled={working} onClick={() => onOpenAccount(table.id)}>
            <Plus data-icon="inline-start" /> Nueva cuenta en mesa
          </Button>
        )}
        {table.status === "occupied" && (
          <Button
            variant="outline"
            disabled={working || !isOnline || table.accounts.length > 0}
            onClick={() => onReleaseTable(table)}
          >
            Liberar mesa
          </Button>
        )}
      </div>
      {!canOpenAccount && (
        <p className="text-[0.8125rem] text-muted-foreground">{accountBlockReason}</p>
      )}
    </div>
  );
}
