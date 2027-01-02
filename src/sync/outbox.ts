import type { SupabaseClient } from "@supabase/supabase-js";
import Dexie, { type Table } from "dexie";
import type { Json, Schema } from "@/backend/schema";
import { reasonOf } from "./failure";

type Method = "efectivo" | "nequi" | "breb" | "tarjeta";
type Line = { account_item_id: string; quantity?: number };

/** The data each operation type takes. The row an operation creates takes the operation's id. */
export type Operations = {
  "business.save": Partial<Omit<Schema["public"]["Tables"]["businesses"]["Row"], "id" | "areas">>;
  "member.invite": { name: string; email: string; permissions: string[] };
  "member.cancel": { member_id: string };
  "member.permissions": { member_id: string; permissions: string[] };
  "product.save": {
    product_id?: string;
    name: string;
    price: number;
    sale_mode: "quantity" | "amount";
    category?: string | null;
    active?: boolean;
  };
  "product.recipe": { product_id: string; recipe_id: string | null };
  "floor.save": {
    areas: Json[];
    tables: { id: string; name: string; shape: string; area: string; col: number; row: number }[];
    removed?: string[];
  };
  "account.create": { name: string; mode: "counter" | "takeout"; table_id?: string | null };
  "account.rename": { account_id: string; name: string };
  "account.cancel": { account_id: string; reason: string };
  "item.add": {
    account_id: string;
    product_id: string;
    quantity?: number;
    amount?: number;
    price?: number;
    name?: string;
    delivered?: boolean;
  };
  "item.move": Line & { account_id: string };
  "item.prepare": Line;
  "item.deliver": Line;
  "item.cancel": Line & { reason: string };
  "order.create": {
    customer_name: string;
    phone?: string;
    due_date: string;
    due_time: string;
    note?: string;
    products: { product_id: string; quantity: number; price?: number; name?: string }[];
  };
  "order.deliver": { order_id: string };
  "payment.create": ({ account_id: string } | { order_id: string }) & {
    cash_register_id: string;
    method: Method;
    amount: number;
    received?: number;
    reference?: string;
  };
  "payment.correct": { payment_id: string; received: number; reason: string };
  "payment.review": { payment_id: string; outcome: "duplicate" | "collected"; reason: string };
  "refund.create": {
    payment_id: string;
    cash_register_id: string;
    account_item_id?: string;
    quantity?: number;
    amount: number;
    reason: string;
  };
  "refund.review": { refund_id: string; outcome: "duplicate" | "returned"; reason: string };
  "cash.open": { opening_amount: number };
  "cash.close": { cash_register_id: string; counted_amount: number };
  "cash.movement": {
    cash_register_id: string;
    direction: "in" | "out";
    amount: number;
    reason: string;
  };
  "expense.create": {
    amount: number;
    description: string;
    receipt_path?: string;
    cash_register_id?: string;
  };
  "expense.link": { expense_id: string; inventory_movement_id: string };
  "inventory.item": {
    inventory_item_id?: string;
    name: string;
    kind?: "ingredient" | "product";
    unit?: string;
    product_id?: string;
    active?: boolean;
  };
  "inventory.entry": {
    inventory_item_id: string;
    type: "purchase" | "entry";
    quantity?: number;
    package_quantity?: number;
    package_content?: number;
    unit?: string;
    cost?: number;
    expense_id?: string;
  };
  "inventory.adjust": {
    inventory_item_id: string;
    type: "loss" | "return" | "count";
    quantity: number;
    reason: string;
    account_item_id?: string;
  };
  "note.create": { name: string; text: string };
  "recipe.save": {
    recipe_id?: string;
    name: string;
    description?: string;
    yield_quantity?: number | null;
    yield_unit?: string | null;
    ingredients: { name: string; quantity: number; unit: string; inventory_item_id?: string }[];
  };
};

/** An operation to record; give its `id` when others recorded with it point at the row it creates. */
export type NewOperation = {
  [Type in keyof Operations]: { id?: string; type: Type; data: Operations[Type] };
}[keyof Operations];

export type PendingOperation = {
  /** Local order of recording. */
  sequence?: number;
  id: string;
  businessId: string;
  /** Only this member's session may send it. */
  userId: string;
  type: keyof Operations;
  data: Operations[keyof Operations];
  recordedAt: string;
  /** The server has it; it stays until the local copy is read again and shows it. */
  sent?: boolean;
  /** Why the server rejected it; it stays here until it is sent or discarded. */
  error?: string;
};

export type OutboxClient = SupabaseClient<Schema>;

const db = new Dexie("nomos-outbox");
db.version(1).stores({ operations: "++sequence,&id,[businessId+userId]" });
const operations: Table<PendingOperation, number> = db.table("operations");

const own = (businessId: string, userId: string) =>
  operations.where("[businessId+userId]").equals([businessId, userId]);

/** For changes that only make sense with connection, such as managing the business. */
export async function applyNow<Type extends keyof Operations>(
  client: OutboxClient,
  businessId: string,
  type: Type,
  data: Operations[Type],
) {
  const { error, status } = await client.rpc("apply_operation", {
    p_id: crypto.randomUUID(),
    p_business_id: businessId,
    p_type: type,
    p_data: data as Json,
    p_recorded_at: new Date().toISOString(),
  });
  return error ? reasonOf(error, status) : null;
}

export const outbox = {
  async record<Type extends keyof Operations>(
    businessId: string,
    userId: string,
    type: Type,
    data: Operations[Type],
  ) {
    const operation = { type, data } as unknown as NewOperation;
    return (await outbox.recordAll(businessId, userId, [operation]))[0];
  },
  /** All of them or none, in the given order. */
  async recordAll(businessId: string, userId: string, items: NewOperation[]) {
    const now = Date.now();
    const rows = items.map(({ id = crypto.randomUUID(), type, data }, index) => ({
      id,
      businessId,
      userId,
      type,
      data,
      // A millisecond apart: what is read back is sorted by this.
      recordedAt: new Date(now + index).toISOString(),
    }));
    await db.transaction("rw", operations, () => operations.bulkAdd(rows));
    return rows.map((row) => row.id);
  },
  pending(businessId: string, userId: string) {
    return own(businessId, userId).sortBy("sequence");
  },
  /** Forgets what was sent, once a fresh copy of the business already includes it. */
  settle(ids: string[]) {
    return operations.where("id").anyOf(ids).delete();
  },
  discard(id: string) {
    return operations.where("id").equals(id).delete();
  },
  /**
   * Sends this member's operations in order. A rejected one stays with its error and the rest go on;
   * a network, session or server failure stops and throws, and sending again repeats nothing.
   */
  async send(client: OutboxClient, businessId: string, userId: string) {
    const { data, error: failure } = await client.auth.getSession();
    if (failure) throw new Error(reasonOf(failure, failure.status));
    if (data.session?.user.id !== userId) {
      throw new Error("Abre la sesión del miembro que registró estas operaciones.");
    }
    const unsent = (await outbox.pending(businessId, userId)).filter((item) => !item.sent);
    for (const operation of unsent) {
      const { error, status } = await client.rpc("apply_operation", {
        p_id: operation.id,
        p_business_id: businessId,
        p_type: operation.type,
        p_data: operation.data as Json,
        p_recorded_at: operation.recordedAt,
      });
      if (!error) await operations.update(operation.sequence!, { sent: true, error: undefined });
      else if ([0, 401, 408, 429].includes(status) || status >= 500)
        throw new Error(reasonOf(error, status));
      else await operations.update(operation.sequence!, { error: error.message });
    }
  },
};
