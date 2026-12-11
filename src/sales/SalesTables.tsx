import { useState, type ReactNode } from "react";
import { Tabs } from "@base-ui/react/tabs";
import { Armchair, ChevronDown, Focus, LayoutGrid, ListOrdered, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { tableAttention, type TableView } from "./table-views";

const views = [
  { id: "plano", label: "Plano", icon: LayoutGrid },
  { id: "ronda", label: "Ronda", icon: ListOrdered },
  { id: "foco", label: "Foco", icon: Focus },
];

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
    <section
      id="mesas"
      aria-labelledby="sales-tables-title"
      className="business-card tables-workspace"
    >
      <div className="business-section-title">
        <div>
          <p className="eyebrow">02 / MESAS</p>
          <h2 id="sales-tables-title">Atención por mesa</h2>
        </div>
        <Badge variant="outline">
          {occupied} {occupied === 1 ? "ocupada" : "ocupadas"}
        </Badge>
      </div>
      <Tabs.Root defaultValue="plano" className="tables-views">
        <Tabs.List aria-label="Vistas de mesas" activateOnFocus className="tables-tabs">
          {views.map(({ id, label, icon: Icon }) => (
            <Tabs.Tab key={id} value={id} className="tables-tab">
              <Icon size={17} aria-hidden="true" /> {label}
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Tabs.Panel value="plano" className="tables-pane">
          {selected ? (
            <>
              <p className="small-note">
                Selecciona una mesa en la cuadrícula para ver sus cuentas.
              </p>
              <div className="tables-plan">
                <ul aria-label="Mesas del salón" className="tables-map">
                  {tables.map((table) => (
                    <li key={table.id}>
                      <button
                        type="button"
                        className="tables-tile"
                        data-occupied={table.status === "occupied"}
                        aria-pressed={table.id === selected.id}
                        onClick={() => selectTable(table.id)}
                      >
                        <Armchair size={19} aria-hidden="true" />
                        <strong>{table.name}</strong>
                        <TableStatus table={table} />
                        <small>
                          {table.accounts.length}{" "}
                          {table.accounts.length === 1 ? "cuenta" : "cuentas"}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
                <TableDetails table={selected} {...props} />
              </div>
            </>
          ) : (
            <EmptyTables />
          )}
        </Tabs.Panel>
        <Tabs.Panel value="ronda" className="tables-pane">
          {selected ? (
            <>
              <label className="tables-order">
                <span>Orden de mesas</span>
                <select value={order} onChange={(event) => setOrder(event.target.value)}>
                  <option value="priority">Siguiente acción</option>
                  <option value="name">Nombre de mesa</option>
                </select>
              </label>
              <ul className="tables-round">
                {ordered.map((table) => {
                  const expanded = selected.id === table.id && collapsedId !== table.id;
                  const detailId = `sales-table-round-${table.id}`;
                  return (
                    <li key={table.id}>
                      <button
                        type="button"
                        className="tables-row"
                        aria-expanded={expanded}
                        aria-controls={detailId}
                        onClick={() =>
                          expanded ? setCollapsedId(table.id) : selectTable(table.id)
                        }
                      >
                        <span>
                          <strong>{table.name}</strong>
                          <small>
                            {table.accounts.length
                              ? table.accounts.map((account) => account.name).join(", ")
                              : "Sin cuentas"}
                          </small>
                        </span>
                        <TableStatus table={table} />
                        <ChevronDown size={17} aria-hidden="true" />
                      </button>
                      <div className="tables-row-detail" id={detailId} hidden={!expanded}>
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
        <Tabs.Panel value="foco" className="tables-pane">
          {selected ? (
            <>
              <label className="tables-order">
                <span>Mesa en foco</span>
                <select value={selected.id} onChange={(event) => selectTable(event.target.value)}>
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
      <div className="tables-create">{createTableForm}</div>
      {!isOnline && (
        <p className="small-note">
          Mesas guardadas en la copia offline. Las operaciones pendientes se transmiten manualmente.
        </p>
      )}
    </section>
  );
}

function EmptyTables() {
  return <p className="tables-empty">Aún no hay mesas. Cuando crees una, podrás verla aquí.</p>;
}

function TableStatus({ table }: { table: TableView }) {
  return (
    <span className="tables-status" data-attention={table.attention}>
      {tableAttention[table.attention].label}
    </span>
  );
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
    <div className="tables-detail">
      <header>
        <h3>{table.name}</h3>
        <TableStatus table={table} />
      </header>
      {table.accounts.length ? (
        <ul className="tables-detail-accounts">
          {table.accounts.map((account) => (
            <li key={account.id}>
              <div>
                <strong>{account.name}</strong>
                <small>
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
        <p className="small-note">Sin cuentas abiertas en esta mesa.</p>
      )}
      <div className="tables-detail-actions">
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
      {!canOpenAccount && <p className="small-note">{accountBlockReason}</p>}
    </div>
  );
}
