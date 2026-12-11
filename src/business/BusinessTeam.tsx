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

function MemberCard({
  member,
  members,
  userId,
  working,
  onPermissionChange,
}: {
  member: Member;
  members: Member[];
  userId?: string;
  working: boolean;
  onPermissionChange: (permission: Permission, value: boolean) => void;
}) {
  const lastManager =
    member.user_id === userId && members.filter((m) => m.permissions["team.manage"]).length === 1;
  return (
    <article className="member-card">
      <div className="member-heading">
        <strong>{member.email || "Invitado"}</strong>
        {member.user_id === userId && <Badge variant="outline">Tú</Badge>}
      </div>
      <div className="permission-grid">
        {permissions.map(([id, label]) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={!!member.permissions[id]}
              disabled={working || (lastManager && id === "team.manage")}
              onChange={(event) => onPermissionChange(id, event.target.checked)}
            />
            <span>{label}</span>
          </label>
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

  async function changePermission(member: Member, permission: Permission, value: boolean) {
    const next = { ...member.permissions, [permission]: value };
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
      } else feedback.confirm("Permiso actualizado.");
    });
  }

  return (
    <section id="business-team" className="business-card">
      <div className="business-section-title">
        <div>
          <p className="eyebrow">02 / EQUIPO</p>
          <h2>
            <Users aria-hidden="true" /> Personas y permisos
          </h2>
        </div>
        <Badge variant="outline">Sin permisos por defecto</Badge>
      </div>
      <p className="small-note">
        La persona debe tener una cuenta. Añadirla al negocio no habilita acciones.
      </p>
      <form className="inline-form" onSubmit={(event) => void addMember(event)}>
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
      <div className="member-list">
        {members.map((member) => (
          <MemberCard
            key={member.user_id}
            member={member}
            members={members}
            userId={userId}
            working={feedback.working}
            onPermissionChange={(permission, value) =>
              void changePermission(member, permission, value)
            }
          />
        ))}
      </div>
    </section>
  );
}
