import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { muted } from "./home-panels";

export function TablesForm({
  blocked,
  onNone,
  onCreate,
}: {
  blocked: boolean;
  onNone: () => void;
  onCreate: (count: number) => void;
}) {
  const [count, setCount] = useState(6);
  return (
    <div className="grid gap-3">
      <Field>
        <FieldLabel htmlFor="start-tables">Cuántas mesas</FieldLabel>
        <Input
          id="start-tables"
          type="number"
          min={1}
          max={40}
          value={count}
          onChange={(event) =>
            setCount(Math.min(40, Math.max(1, Math.trunc(Number(event.target.value)) || 1)))
          }
        />
      </Field>
      <p className={muted}>El lugar de cada una se acomoda después en Configuración.</p>
      <Button type="button" disabled={blocked} onClick={() => onCreate(count)}>
        Crear {count} mesas
      </Button>
      <Button type="button" variant="outline" onClick={onNone}>
        No atiendo en mesas
      </Button>
    </div>
  );
}
