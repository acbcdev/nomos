import { useState } from "react";
import { State } from "@/business/page";
import { AccountBody } from "./account-body";
import { AccountCard } from "./account-card";
import { sum } from "./account-lines";
import { card } from "./account-styles";
import { CommitDraft } from "./commit-draft";
import { moneyOf } from "./drafts";
import { panel, PanelHead } from "./panel";
import { ProductMenu } from "./product-menu";
import { ZERO, type SalesContext } from "./sales-model";
import { noTable, tableAttention, tableTones, type TableView } from "./table-views";
import type { ItemDraft } from "./sale-lines";
import type { SalesState } from "./use-sales";

/**
 * The accounts of one table and everything done to the selected one. A free table starts at the
 * menu: its account opens with the first products.
 */
export function TablePanel({
  sales,
  ctx,
  table,
  canOperate,
  onCharge,
  onClose,
}: {
  sales: SalesState;
  ctx: SalesContext;
  table: TableView;
  /** False without an open cash shift: the accounts can only be read. */
  canOperate: boolean;
  onCharge: () => void;
  onClose: () => void;
}) {
  const { accounts, accountId, items, itemsByAccount } = sales;
  const [drafts, setDrafts] = useState<Record<string, ItemDraft[]>>({});
  const tableId = table.id === noTable ? null : table.id;
  const account = table.accounts.some((entry) => entry.id === accountId)
    ? accounts.find((entry) => entry.id === accountId)
    : undefined;
  const linesOf = (id: string) => (id === accountId ? items : (itemsByAccount[id] ?? []));
  const money = moneyOf(ctx);
  const fresh = drafts[""] ?? [];

  function nextName() {
    const taken = new Set(table.accounts.map((entry) => entry.name));
    let number = 1;
    while (taken.has(`Cuenta ${number}`)) number++;
    return `Cuenta ${number}`;
  }
  const openAccount = () =>
    sales.createAccount({
      name: nextName(),
      serviceMode: tableId ? "counter" : "takeout",
      tableId: tableId ?? undefined,
    });
  async function openWith(lines: ItemDraft[]) {
    if (await sales.addItems(lines, { id: tableId, name: nextName() }))
      setDrafts((all) => ({ ...all, "": [] }));
  }

  const owed = table.accounts
    .filter((entry) => !entry.paid)
    .reduce((total, entry) => total + sum(linesOf(entry.id)), ZERO);

  return (
    <div className={panel}>
      <PanelHead title={table.name} onClose={onClose}>
        <State tone={tableTones[table.attention]}>{tableAttention[table.attention].label}</State>
      </PanelHead>
      {table.accounts.length > 1 && (
        <p className="flex justify-between gap-2 text-[0.8125rem] text-muted-foreground">
          {table.accounts.length} cuentas · por cobrar
          <span className="tabular-nums">{money(owed)}</span>
        </p>
      )}
      {table.accounts.length > 0 && (
        <div
          className="flex flex-none gap-1 overflow-x-auto p-0.5"
          role="group"
          aria-label="Cuentas"
        >
          {table.accounts.map((entry) => (
            <AccountCard
              key={entry.id}
              name={entry.name}
              detail={`${money(sum(linesOf(entry.id)))}${entry.paid ? " · pagada" : ""}`}
              selected={entry.id === accountId}
              renamable={!entry.paid && canOperate}
              onSelect={() => sales.selectSalesAccount(entry.id)}
              onRename={(name) => void sales.renameAccount(entry.id, name)}
            />
          ))}
          <button
            type="button"
            className={`${card} border-dashed`}
            disabled={ctx.working || !canOperate}
            onClick={() => void openAccount()}
          >
            + Cuenta
          </button>
        </div>
      )}
      {account ? (
        <AccountBody
          key={account.id}
          sales={sales}
          ctx={ctx}
          account={account}
          others={table.accounts.flatMap((entry) =>
            entry.id !== account.id && !entry.paid
              ? (accounts.find((candidate) => candidate.id === entry.id) ?? [])
              : [],
          )}
          draft={drafts[account.id] ?? []}
          onDraft={(draft) => setDrafts((all) => ({ ...all, [account.id]: draft }))}
          openAccount={openAccount}
          money={money}
          canOperate={canOperate}
          onCharge={onCharge}
        />
      ) : table.accounts.length > 0 ? (
        <p className="text-[0.8125rem] text-muted-foreground">Elige una cuenta.</p>
      ) : canOperate ? (
        <>
          <ProductMenu
            products={sales.products}
            draft={fresh}
            onDraft={(draft) => setDrafts((all) => ({ ...all, "": draft }))}
            ctx={ctx}
          />
          {fresh.length > 0 && (
            <CommitDraft
              label="Abrir cuenta con"
              ctx={ctx}
              draft={fresh}
              onCommit={() => void openWith(fresh)}
            />
          )}
        </>
      ) : (
        <p className="text-[0.8125rem] text-muted-foreground">
          Abre la caja para atender esta mesa.
        </p>
      )}
    </div>
  );
}
