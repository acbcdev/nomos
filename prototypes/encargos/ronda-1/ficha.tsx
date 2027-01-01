import {
  Advance,
  Client,
  Note,
  Products,
  SaveBar,
  useDraft,
  When,
  type CreateProps,
} from "../parts";

// Ficha: one sheet, top to bottom, the way you'd fill it on the phone with the customer in front of you.
export function Ficha(props: CreateProps) {
  const draft = useDraft();
  return (
    <form className="e-form" onSubmit={(e) => e.preventDefault()}>
      <fieldset className="n-field">
        <legend>Cliente</legend>
        <Client draft={draft} />
      </fieldset>
      <fieldset className="n-field">
        <legend>Entrega</legend>
        <When draft={draft} />
      </fieldset>
      <fieldset className="n-field">
        <legend>Productos</legend>
        <Products draft={draft} />
        <Note draft={draft} />
      </fieldset>
      <fieldset className="n-field">
        <legend>Anticipo</legend>
        <Advance draft={draft} />
      </fieldset>
      <SaveBar draft={draft} {...props} />
    </form>
  );
}
