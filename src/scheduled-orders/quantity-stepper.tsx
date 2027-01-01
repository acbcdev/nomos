import { Minus, Plus } from "lucide-react";
import type { Product } from "@/business/business-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OrderDraftForm } from "./use-order-draft";

export function QuantityStepper({ product, form }: { product: Product; form: OrderDraftForm }) {
  const { quantities, setQuantity } = form;
  return (
    <div role="group" aria-label={product.name} className="flex items-center gap-1">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Quitar uno de ${product.name}`}
        disabled={!quantities[product.id]}
        onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) - 1)}
      >
        <Minus aria-hidden="true" />
      </Button>
      <Input
        inputMode="numeric"
        aria-label={`Cantidad de ${product.name}`}
        placeholder="0"
        className="w-14 px-1 text-center"
        value={quantities[product.id] || ""}
        onChange={(event) => setQuantity(product.id, Number(event.target.value.replace(/\D/g, "")))}
      />
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={`Agregar uno de ${product.name}`}
        onClick={() => setQuantity(product.id, (quantities[product.id] ?? 0) + 1)}
      >
        <Plus aria-hidden="true" />
      </Button>
    </div>
  );
}
