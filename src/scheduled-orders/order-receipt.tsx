import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { methodLabel } from "@/sales/payment-methods";
import { code, money, owed, type OrderBusiness, type ScheduledOrder } from "./order-model";

/** What was charged when the order was handed over. */
export function OrderReceipt({
  order,
  method,
  receivedMinor,
  business,
  onClose,
}: {
  order: ScheduledOrder;
  method: string;
  receivedMinor: bigint;
  business: OrderBusiness;
  onClose: () => void;
}) {
  const amount = (label: string, value: bigint) => (
    <p className="flex justify-between gap-3">
      <span>{label}</span> <span className="tabular-nums">{money(value, business)}</span>
    </p>
  );
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader className="text-left">
          <DialogTitle className="font-serif text-[1.375rem] font-normal">
            Recibo {code(order.number)}
          </DialogTitle>
          <DialogDescription>{order.customer_name}</DialogDescription>
        </DialogHeader>
        <ul>
          {order.items.map((item) => (
            <li key={item.product_id}>
              {item.quantity} × {item.name}
            </li>
          ))}
        </ul>
        <div className="grid gap-1 border-t border-border pt-3">
          {amount("Total", BigInt(order.total_minor_units))}
          {amount("Anticipo", BigInt(order.advance_minor_units))}
          <p className="font-semibold">
            Saldo cobrado {money(owed(order), business)} · {methodLabel(method)}
          </p>
          {receivedMinor > owed(order) && amount("Cambio", receivedMinor - owed(order))}
        </div>
        <Button type="button" onClick={onClose}>
          Listo
        </Button>
      </DialogContent>
    </Dialog>
  );
}
