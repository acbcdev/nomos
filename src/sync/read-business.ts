import type { SupabaseClient } from "@supabase/supabase-js";
import Dexie, { type Table } from "dexie";
import type { Row, Schema } from "@/backend/schema";
import { reasonOf } from "./failure";

export type ReadClient = SupabaseClient<Schema>;

const pageSize = 1000;

/** Each table a member works with, and the columns that keep its pages stable: together they must be unique. */
const tables = {
  members: "id",
  member_names: "id",
  // Who did each thing and when: the other rows only point here.
  operations: "id",
  products: "id",
  tables: "id",
  accounts: "id",
  account_items: "id",
  orders: "id",
  payments: "id",
  refunds: "id",
  cash_registers: "id",
  cash_register_balances: "id",
  cash_movements: "id",
  expenses: "id",
  inventory_items: "id",
  inventory_movements: "id",
  notes: "id",
  recipes: "id,version",
  recipe_ingredients: "recipe_id,version,position",
} as const;

type Name = keyof typeof tables;
type View = keyof Schema["public"]["Views"];
type Rows<T extends Name> = T extends View
  ? Schema["public"]["Views"][T]["Row"][]
  : Row<Exclude<T, View>>[];

/** What the signed-in member may see of their business, as the server had it. */
export type BusinessCopy = { id: string; business: Row<"businesses"> } & {
  [T in Name]: Rows<T>;
};

const db = new Dexie("nomos-business");
db.version(1).stores({ copies: "&id" });
// One copy per user: members of a shared phone do not see each other's.
db.version(2).stores({ copies: null, memberCopies: "" });
const copies: Table<BusinessCopy, string> = db.table("memberCopies");

// ponytail: reads whole tables on every refresh; filter history by date when volume asks for it.
async function readAll(client: ReadClient, name: string, columns: string, businessId: string) {
  // Pages are counted by position: a row another device adds meanwhile repeats one already read.
  const rows = new Map<string, unknown>();
  const keyOf = (row: Record<string, unknown>) =>
    columns
      .split(",")
      .map((column) => String(row[column]))
      .join("\u0000");
  for (let read = 0; ; ) {
    const { data, error, status } = await client
      .from(name as Exclude<Name, View>)
      .select("*")
      .eq((name === "businesses" ? "id" : "business_id") as "business_id", businessId)
      .order(columns as "id")
      .range(read, read + pageSize - 1);
    if (error) throw new Error(reasonOf(error, status));
    for (const row of data) rows.set(keyOf(row as Record<string, unknown>), row);
    read += data.length;
    if (data.length < pageSize) return [...rows.values()];
  }
}

/** Reads the business and keeps the copy for working offline. Row security decides what arrives. */
export async function readBusiness(client: ReadClient, businessId: string) {
  const { data, error } = await client.auth.getSession();
  if (error) throw new Error(reasonOf(error, error.status));
  const [business, ...rows] = await Promise.all([
    readAll(client, "businesses", "id", businessId),
    ...Object.entries(tables).map(([name, columns]) => readAll(client, name, columns, businessId)),
  ]);
  if (!data.session || !business[0]) throw new Error("No perteneces a este negocio.");
  const copy = {
    id: businessId,
    business: business[0],
    ...Object.fromEntries(Object.keys(tables).map((name, index) => [name, rows[index]])),
  } as BusinessCopy;
  await copies.put(copy, data.session.user.id);
  return copy;
}

/** The copy this user last read; a user belongs to one business. */
export function savedBusiness(userId: string) {
  return copies.get(userId);
}
