import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { useState } from "react";
import type { FormEvent } from "react";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { now } from "@/lib/utils";
import {
  permissions,
  type BackendClient,
  type Business,
  type Feedback,
  type Member,
  type Permission,
} from "./business-types";
import { TeamInvitations } from "./team-invitations";

const permissionLabel = Object.fromEntries(permissions) as Record<Permission, string>;

const permissionEffect: Record<Permission, string> = {
  "business.configure": "Cambia nombre, módulos, moneda y reglas de cobro.",
  "team.manage": "Invita personas y cambia sus permisos.",
  "catalog.manage": "Crea y edita productos y precios.",
  "devices.authorize": "Registra y renueva dispositivos.",
  "devices.revoke": "Revoca dispositivos o los declara perdidos.",
  "operations.review": "Resuelve cobros, horas y cierres por revisar.",
  "cash.open": "Abre y cierra la caja del turno.",
  "cash.collect": "Cobra en efectivo y registra movimientos de caja.",
  "orders.write": "Abre cuentas, toma pedidos y los entrega.",
  "tables.write": "Atiende cuentas de mesa y las traslada.",
  "scheduled_orders.write": "Toma encargos y los entrega.",
  "inventory.write": "Registra entradas y conteos de existencias.",
  "inventory.adjust": "Registra mermas, sobrantes y devoluciones físicas.",
  "expenses.write": "Registra gastos y sus comprobantes.",
  "notes.write": "Lee y escribe apuntes y recetas.",
  "costs.read": "Ve precios de compra y costos estimados.",
};

const permissionGroups: readonly [string, readonly Permission[]][] = [
  [
    "Administración",
    [
      "business.configure",
      "team.manage",
      "catalog.manage",
      "devices.authorize",
      "devices.revoke",
      "operations.review",
    ],
  ],
  ["Caja", ["cash.open", "cash.collect"]],
  ["Servicio", ["orders.write", "tables.write", "scheduled_orders.write"]],
  [
    "Gestión",
    ["inventory.write", "inventory.adjust", "expenses.write", "notes.write", "costs.read"],
  ],
];

const asPerms = (ids: readonly Permission[]): Record<string, boolean> =>
  Object.fromEntries(ids.map((id) => [id, true]));

const permissionPresets: readonly {
  id: string;
  name: string;
  perms: Record<string, boolean>;
}[] = [
  {
    id: "servicio",
    name: "Servicio",
    perms: asPerms(["orders.write", "tables.write", "cash.collect"]),
  },
  {
    id: "caja",
    name: "Caja",
    perms: asPerms([
      "cash.open",
      "cash.collect",
      "orders.write",
      "tables.write",
      "operations.review",
    ]),
  },
  {
    id: "gestion",
    name: "Inventario y gastos",
    perms: asPerms(["inventory.write", "expenses.write", "notes.write"]),
  },
  {
    id: "admin",
    name: "Administración",
    perms: asPerms(permissions.map(([id]) => id)),
  },
];

function samePerms(a: Record<string, boolean>, b: Record<string, boolean>) {
  return permissions.every(([id]) => Boolean(a[id]) === Boolean(b[id]));
}

function initialsFor(email: string) {
  const clean = email.includes("@") ? email.split("@")[0] : email;
  const parts = clean
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2);
  if (!parts.length) return "··";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function MemberCard({
  member,
  members,
  userId,
  working,
  onPermissionChange,
  onPresetApply,
}: {
  member: Member;
  members: Member[];
  userId?: string;
  working: boolean;
  onPermissionChange: (permission: Permission, value: boolean) => void;
  onPresetApply: (perms: Record<string, boolean>) => void;
}) {
  const managerCount = members.filter((m) => m.permissions["team.manage"]).length;
  const lastManager = Boolean(member.permissions["team.manage"]) && managerCount === 1;
  const activeCount = permissions.filter(([id]) => Boolean(member.permissions[id])).length;
  const label = member.name || member.email || "Invitado";

  return (
    <article className="rounded-xl border border-border bg-background/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-border bg-card text-[0.75rem] font-semibold tracking-[0.04em]"
          >
            {initialsFor(label)}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-[0.9375rem] font-semibold wrap-anywhere">{label}</strong>
              {member.user_id === userId && <Badge variant="outline">Tú</Badge>}
            </div>
            {member.name && (
              <p className="text-[0.75rem] wrap-anywhere text-muted-foreground">{member.email}</p>
            )}
            <p className="text-[0.8125rem] text-muted-foreground">
              {activeCount === 0
                ? "Sin permisos asignados"
                : `${activeCount} de ${permissions.length} permisos activos`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Plantillas de permisos">
          <span className="mr-1 text-[0.75rem] font-medium text-muted-foreground">Plantillas:</span>
          {permissionPresets.map((preset) => {
            const matched = samePerms(member.permissions, preset.perms);
            const blocked = lastManager && !preset.perms["team.manage"];
            return (
              <button
                key={preset.id}
                type="button"
                disabled={working || blocked}
                aria-pressed={matched}
                onClick={() => onPresetApply(preset.perms)}
                className={`min-h-8 rounded-md border px-2.5 text-[0.75rem] font-medium transition-colors disabled:opacity-45 ${
                  matched
                    ? "border-(--accent-ink) bg-primary/55 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>
      </div>

      {lastManager && (
        <p className="mt-3 text-[0.8125rem] text-muted-foreground">
          Debe quedar al menos una persona que gestione el equipo.
        </p>
      )}

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        {permissionGroups.map(([groupName, groupIds]) => (
          <div key={groupName} className="space-y-2">
            <h3 className="text-[0.75rem] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
              {groupName}
            </h3>
            <div className="divide-y divide-border/70 border-t border-border/70">
              {groupIds.map((id) => {
                const disabled = working || (lastManager && id === "team.manage");
                return (
                  <label
                    key={id}
                    className={`flex items-start gap-2.5 py-2.5 ${
                      disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 shrink-0 accent-(--accent-ink)"
                      checked={Boolean(member.permissions[id])}
                      disabled={disabled}
                      onChange={(event) => onPermissionChange(id, event.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="block text-[0.875rem] leading-snug font-medium">
                        {permissionLabel[id]}
                      </span>
                      <span className="block text-[0.75rem] leading-snug text-muted-foreground">
                        {permissionEffect[id]}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </article>
  );
}

export function BusinessTeam({
  client,
  business,
  members,
  userId,
  feedback,
  onMemberChange,
}: {
  client: BackendClient;
  business: Business;
  members: Member[];
  userId?: string;
  feedback: Feedback;
  onMemberChange: (member: Member) => void;
}) {
  const [memberEmail, setMemberEmail] = useState("");

  async function addMember(event: FormEvent) {
    event.preventDefault();
    await feedback.perform(async () => {
      feedback.fail("");
      const { error: addError } = await client.rpc("add_business_member_by_email", {
        p_business_id: business.id,
        p_email: memberEmail.trim(),
      });
      if (addError) feedback.fail(addError.message);
      else {
        setMemberEmail("");
        feedback.confirm("Persona añadida. Asigna sus permisos antes de que opere.");
      }
    });
  }

  async function savePermissions(
    member: Member,
    next: Record<string, boolean>,
    confirmation: string,
  ) {
    onMemberChange({ ...member, permissions: next });
    await feedback.perform(async () => {
      const { error: updateError } = await client.rpc("set_business_member_permissions", {
        p_business_id: business.id,
        p_user_id: member.user_id,
        p_permissions: next,
      });
      if (updateError) {
        feedback.fail(updateError.message);
        // Changing the notice reloads the team from the backend, undoing the optimistic change.
        feedback.confirm(String(now()));
      } else feedback.confirm(confirmation);
    });
  }

  return (
    <Card id="business-team">
      <CardHeader>
        <div>
          <CardEyebrow>02 / EQUIPO</CardEyebrow>
          <h2>
            <Users aria-hidden="true" /> Personas y permisos
          </h2>
        </div>
        <Badge variant="outline">Sin permisos por defecto</Badge>
      </CardHeader>
      <TeamInvitations
        client={client}
        businessId={business.id}
        presets={permissionPresets}
        feedback={feedback}
      />
      <p>
        La persona debe tener una cuenta. Añadirla al negocio no habilita acciones; puedes aplicar
        una plantilla o elegir permisos uno a uno.
      </p>
      <form
        className="my-5 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3.5 max-[541px]:grid-cols-1"
        onSubmit={(event) => void addMember(event)}
      >
        <Field>
          <FieldLabel htmlFor="team-email">Correo de una persona registrada</FieldLabel>
          <Input
            id="team-email"
            type="email"
            value={memberEmail}
            onChange={(event) => setMemberEmail(event.target.value)}
            required
          />
        </Field>
        <Button type="submit" disabled={feedback.working}>
          Añadir al equipo
        </Button>
      </form>
      <div className="grid gap-3">
        {members.map((member) => (
          <MemberCard
            key={member.user_id}
            member={member}
            members={members}
            userId={userId}
            working={feedback.working}
            onPermissionChange={(permission, value) =>
              void savePermissions(
                member,
                { ...member.permissions, [permission]: value },
                "Permiso actualizado.",
              )
            }
            onPresetApply={(perms) =>
              void savePermissions(member, perms, "Plantilla de permisos aplicada.")
            }
          />
        ))}
      </div>
    </Card>
  );
}
