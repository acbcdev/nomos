import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { BackendClient, Feedback } from "./business-types";

type Invitation = { id: string; name: string; email: string };
type Preset = { id: string; name: string; perms: Record<string, boolean> };

/** Invites people who may not have an account yet. No email is sent: they enter with theirs. */
export function TeamInvitations({
  client,
  businessId,
  presets,
  feedback,
}: {
  client: BackendClient;
  businessId: string;
  presets: readonly Preset[];
  feedback: Feedback;
}) {
  const [pending, setPending] = useState<Invitation[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [presetId, setPresetId] = useState("");

  const read = useCallback(async () => {
    const { data } = await client.rpc("list_business_invitations", { p_business_id: businessId });
    return data ?? [];
  }, [client, businessId]);
  const reload = async () => setPending(await read());

  useEffect(() => {
    void read().then(setPending);
  }, [read]);

  function invite(event: FormEvent) {
    event.preventDefault();
    void feedback.perform(async () => {
      feedback.fail("");
      const { error } = await client.rpc("create_business_invitation", {
        p_business_id: businessId,
        p_name: name.trim(),
        p_email: email.trim(),
        p_permissions: presets.find((preset) => preset.id === presetId)?.perms ?? {},
      });
      if (error) return feedback.fail(error.message);
      setName("");
      setEmail("");
      await reload();
      feedback.confirm("Invitación pendiente. Avisa a la persona que entre con su correo.");
    });
  }

  function cancel(invitation: Invitation) {
    void feedback.perform(async () => {
      feedback.fail("");
      const { error } = await client.rpc("cancel_business_invitation", {
        p_business_id: businessId,
        p_invitation_id: invitation.id,
      });
      if (error) return feedback.fail(error.message);
      await reload();
      feedback.confirm("Invitación cancelada.");
    });
  }

  return (
    <div className="my-5 grid gap-3">
      <p>
        Invita por correo, aunque la persona no tenga cuenta. Entra en{" "}
        <a className="underline underline-offset-2" href="/entrar">
          {window.location.origin}/entrar
        </a>{" "}
        con un código.
      </p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={invite}>
        <Field className="min-w-40 flex-1">
          <FieldLabel htmlFor="invite-name">Nombre</FieldLabel>
          <Input
            id="invite-name"
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <Field className="min-w-48 flex-1">
          <FieldLabel htmlFor="invite-email">Correo</FieldLabel>
          <Input
            id="invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </Field>
        <label className="grid gap-1 text-[0.8125rem] font-medium">
          Plantilla
          <select
            className="min-h-10 rounded-lg border border-input bg-card px-2"
            value={presetId}
            onChange={(event) => setPresetId(event.target.value)}
          >
            <option value="">Solo consulta</option>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={feedback.working}>
          Invitar
        </Button>
      </form>
      {pending.length > 0 && (
        <ul
          aria-label="Invitaciones pendientes"
          className="divide-y divide-border border-y border-border"
        >
          {pending.map((invitation) => (
            <li key={invitation.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="min-w-0 wrap-anywhere">
                <b className="font-semibold">{invitation.name}</b>{" "}
                <span className="text-muted-foreground">{invitation.email}</span>
                <span className="text-faint"> · Pendiente</span>
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Cancelar invitación de ${invitation.name}`}
                disabled={feedback.working}
                onClick={() => cancel(invitation)}
              >
                Cancelar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
