import { useState, type FormEvent } from "react";
import {
  currencyScale,
  decimalSeparator,
  formatMinorUnits,
  parseMinorUnits,
} from "@/business/money";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { HomeBusiness } from "./home-view";

const openingSuggestions = [50_000, 100_000, 200_000];

export function OpenCash({
  business,
  blocked,
  onOpen,
}: {
  business: HomeBusiness;
  blocked: boolean;
  onOpen: (minorUnits: string) => void;
}) {
  const [raw, setRaw] = useState("");
  const [error, setError] = useState("");
  const currency = business.currency;

  function submit(event: FormEvent) {
    event.preventDefault();
    const minor = parseMinorUnits(
      raw || "0",
      currencyScale(currency, business.locale),
      decimalSeparator(business.locale),
    );
    setError(minor === null || minor < 0n ? "Escribe un fondo inicial válido." : "");
    if (minor !== null && minor >= 0n) onOpen(minor.toString());
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3">
      <Field>
        <FieldLabel htmlFor="start-opening">Efectivo con el que empieza</FieldLabel>
        <Input
          id="start-opening"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
        />
      </Field>
      {currency === "COP" && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Montos comunes">
          {openingSuggestions.map((value) => (
            <Button
              key={value}
              type="button"
              variant="outline"
              aria-pressed={raw === String(value)}
              onClick={() => setRaw(String(value))}
            >
              {formatMinorUnits(BigInt(value), currency, business.locale)}
            </Button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-[0.8125rem] text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={blocked}>
        {raw ? "Abrir caja" : "Abrir caja sin efectivo"}
      </Button>
    </form>
  );
}
