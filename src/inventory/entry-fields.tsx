import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { units, type Unit } from "./inventory-model";
import type { InventoryEntryForm } from "./use-inventory-entry";

export function PurchaseFields({ form }: { form: InventoryEntryForm }) {
  const {
    presentations,
    presentationId,
    choosePresentation,
    presentationName,
    setPresentationName,
    savePresentation,
    canSavePresentation,
    packageCount,
    setPackageCount,
    packageContent,
    setPackageContent,
    packageUnit,
    setPackageUnit,
  } = form;
  return (
    <>
      <Field>
        <FieldLabel htmlFor="saved-presentation">Presentación guardada</FieldLabel>
        <select
          id="saved-presentation"
          value={presentationId}
          onChange={(event) => choosePresentation(event.target.value)}
        >
          <option value="">Usar datos nuevos</option>
          {presentations.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name} · {row.package_content} {row.package_unit}
            </option>
          ))}
        </select>
      </Field>
      <Field>
        <FieldLabel htmlFor="package-count">Cantidad de paquetes</FieldLabel>
        <Input
          id="package-count"
          type="number"
          min="1"
          step="1"
          value={packageCount}
          onChange={(event) => setPackageCount(event.target.value)}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="package-content">Contenido de cada paquete (opcional)</FieldLabel>
        <Input
          id="package-content"
          type="number"
          min="0"
          step="any"
          value={packageContent}
          onChange={(event) => setPackageContent(event.target.value)}
          placeholder="Vacío si no se conoce"
        />
      </Field>
      {packageContent && (
        <Field>
          <FieldLabel htmlFor="package-unit">Unidad del contenido</FieldLabel>
          <select
            id="package-unit"
            value={packageUnit}
            onChange={(event) => setPackageUnit(event.target.value as Unit)}
          >
            {units.map((unit) => (
              <option key={unit}>{unit}</option>
            ))}
          </select>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor="presentation-name">Guardar presentación frecuente</FieldLabel>
        <Input
          id="presentation-name"
          value={presentationName}
          onChange={(event) => setPresentationName(event.target.value)}
          maxLength={80}
          placeholder="Ej. Bolsa de 1 kg"
        />
        <Button
          type="button"
          variant="outline"
          disabled={!canSavePresentation}
          onClick={() => void savePresentation()}
        >
          Guardar presentación
        </Button>
      </Field>
    </>
  );
}

export function ManualFields({ form }: { form: InventoryEntryForm }) {
  const { quantity, setQuantity, entryUnit, setEntryUnit } = form;
  return (
    <>
      <Field>
        <FieldLabel htmlFor="manual-quantity">Cantidad recibida</FieldLabel>
        <Input
          id="manual-quantity"
          type="number"
          min="0.000001"
          step="any"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          required
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="entry-unit">Unidad</FieldLabel>
        <select
          id="entry-unit"
          value={entryUnit}
          onChange={(event) => setEntryUnit(event.target.value as Unit)}
        >
          {units.map((unit) => (
            <option key={unit}>{unit}</option>
          ))}
        </select>
      </Field>
    </>
  );
}
