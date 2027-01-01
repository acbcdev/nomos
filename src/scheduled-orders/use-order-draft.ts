import { useState, type FormEvent } from "react";
import type { Product } from "@/business/business-types";
import { currencyScale, decimalSeparator, parseMinorUnits } from "@/business/money";
import type { OtherMethod } from "@/sales/payment-methods";
import type { OrderBusiness } from "./order-model";

export type OrderMethod = OtherMethod | "efectivo";
export type OrderDraft = {
  customerName: string;
  customerPhone: string;
  dueDate: string;
  dueTime: string;
  /** With the price and name the customer saw, even if the catalog changes before syncing. */
  items: { product_id: string; quantity: number; price: number; name: string }[];
  advanceMinor: string;
  method: OrderMethod;
  note: string;
};

/** The order being written: its products, its delivery and what it still needs to be saved. */
export function useOrderDraft({
  business,
  products,
  today,
  time,
  methods,
  onSave,
}: {
  business: OrderBusiness;
  products: Product[];
  today: string;
  time: string;
  methods: OtherMethod[];
  onSave: (draft: OrderDraft) => void;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [dueTime, setDueTime] = useState("");
  const [advance, setAdvance] = useState("");
  const [note, setNote] = useState("");
  const [chosen, setMethod] = useState<OrderMethod>("efectivo");
  // The connection may drop after choosing: without it only cash can be charged.
  const method = methods.some((id) => id === chosen) ? chosen : "efectivo";

  const catalog = products.filter(
    (product) =>
      product.active && product.sale_mode === "quantity" && BigInt(product.price_minor_units) > 0n,
  );
  const lines = catalog
    .filter(({ id }) => quantities[id] > 0)
    .map((product) => ({
      product,
      quantity: quantities[product.id],
      amount: BigInt(product.price_minor_units) * BigInt(quantities[product.id]),
    }));
  const total = lines.reduce((sum, line) => sum + line.amount, 0n);
  const scale = currencyScale(business.currency, business.locale);
  const advanceMinor = advance
    ? parseMinorUnits(advance, scale, decimalSeparator(business.locale))
    : 0n;
  const past = dueDate !== "" && dueTime !== "" && `${dueDate}T${dueTime}` <= `${today}T${time}`;
  const missing = [
    !customerName.trim() && "cliente",
    !lines.length && "productos",
    (!dueDate || !dueTime) && "fecha y hora",
    past && "una hora que no haya pasado",
    (advanceMinor === null || advanceMinor < 0n || advanceMinor > total) &&
      "un anticipo que no supere el total",
  ].filter(Boolean);

  const setQuantity = (id: string, quantity: number) =>
    setQuantities((current) => ({
      ...current,
      [id]: Math.max(0, Math.min(999, Math.trunc(quantity) || 0)),
    }));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (missing.length || advanceMinor === null) return;
    onSave({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      dueDate,
      dueTime,
      items: lines.map(({ product, quantity }) => ({
        product_id: product.id,
        quantity,
        price: Number(product.price_minor_units),
        name: product.name,
      })),
      advanceMinor: advanceMinor.toString(),
      method,
      note: note.trim(),
    });
  }

  return {
    catalog,
    quantities,
    setQuantity,
    lines,
    total,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    dueDate,
    setDueDate,
    dueTime,
    setDueTime,
    advance,
    setAdvance,
    advanceMinor,
    note,
    setNote,
    method,
    setMethod,
    missing,
    submit,
  };
}

export type OrderDraftForm = ReturnType<typeof useOrderDraft>;
