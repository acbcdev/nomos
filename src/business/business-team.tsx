import { Card, CardEyebrow, CardHeader } from "@/components/ui/card";
import { Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Row } from "@/backend/schema";
import type { ReadClient } from "@/sync/read-business";
import { applyNow } from "@/sync/outbox";
import type { Feedback } from "./business-types";
import { permissions, type Permission } from "./permissions";
import { TeamInvitations } from "./team-invitations";

const permissionLabel = Object.fromEntries(permissions) as Record<Permission, string>;

const permissionEffect: Record<Permission, string> = {
  "businesses.write": "Cambia nombre, módulos, moneda y reglas de cobro.",
  "members.write": "Invita personas y cambia sus permisos.",
  "products.write": "Crea y edita productos y precios.",
  "accounts.write": "Abre cuentas, toma pedidos y los entrega.",
  "orders.write": "Toma encargos y los entrega.",
  "tables.write": "Organiza las mesas en el plano.",
  "cash_registers.write": "Abre y cierra la caja.",
  "payments.write": "Cobra, devuelve y registra movimientos de caja.",
  "payments.review": "Resuelve cobros y devoluciones por revisar.",
  "inventory.write": "Registra entradas y conteos de existencias.",
  "inventory.adjust": "Registra mermas, sobrantes y devoluciones físicas.",
  "expenses.write": "Registra gastos y sus comprobantes.",
  "notes.write": "Lee y escribe apuntes y recetas.",
  "costs.read": "Ve precios de compra y costos estimados.",
};

const permissionGroups: readonly [string, readonly Permission[]][] = [
  ["Administración", ["businesses.write", "members.write", "products.write", "tables.write"]],
  ["Caja", ["cash_registers.write", "payments.write", "payments.review"]],
  ["Servicio", ["accounts.write", "orders.write"]],
  [
    "Gestión",
    ["inventory.write", "inventory.adjust", "expenses.write", "notes.write", "costs.read"],
  ],
];

const permissionPresets: readonly {
  id: string;
  name: string;
  perms: readonly Permission[];
}[] = [
  { id: "servicio", name: "Servicio", perms: ["accounts.write", "tables.write", "payments.write"] },
  {
    id: "caja",
    name: "Caja",
    perms: [
      "cash_registers.write",
      "payments.write",
      "accounts.write",
      "tables.write",
      "payments.review",
    ],
  },
  {
    id: "gestion",
    name: "Inventario y gastos",
    perms: ["inventory.write", "expenses.write", "notes.write"],
  },
  { id: "admin", name: "Administración", perms: permissions.map(([id]) => id) },
];

type Member = Row<"members">;
const has = (member: Member, permission: Permission) => member.permissions!.includes(permission);

function samePerms(member: Member, perms: readonly Permission[]) {
  return permissions.every(([id]) => has(member, id) === perms.includes(id));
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
  onPresetApply: (perms: readonly Permission[]) => void;
}) {
  const managerCount = members.filter((m) => has(m, "members.write")).length;
  const lastManager = has(member, "members.write") && managerCount === 1;
  const activeCount = permissions.filter(([id]) => has(member, id)).length;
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
            const matched = samePerms(member, preset.perms);
            const blocked = lastManager && !preset.perms.includes("members.write");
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
                const disabled = working || (lastManager && id === "members.write");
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
                      checked={has(member, id)}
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
  businessId,
  members,
  userId,
  feedback,
}: {
  client: ReadClient;
  businessId: string;
  members: Member[];
  userId?: string;
  feedback: Feedback;
}) {
  // A member without a user has not accepted the invitation yet.
  const joined = members.filter((member) => member.user_id);

  async function savePermissions(
    member: Member,
    next: readonly Permission[],
    confirmation: string,
  ) {
    await feedback.perform(async () => {
      feedback.fail("");
      const failure = await applyNow(client, businessId, "member.permissions", {
        member_id: member.id,
        permissions: [...next],
      });
      if (failure) feedback.fail(failure);
      else feedback.confirm(confirmation);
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
        businessId={businessId}
        pending={members.filter((member) => !member.user_id)}
        presets={permissionPresets}
        feedback={feedback}
      />
      <div className="grid gap-3">
        {joined.map((member) => (
          <MemberCard
            key={member.id}
            member={member}
            members={joined}
            userId={userId}
            working={feedback.working}
            onPermissionChange={(permission, value) =>
              void savePermissions(
                member,
                permissions
                  .map(([id]) => id)
                  .filter((id) => (id === permission ? value : has(member, id))),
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
