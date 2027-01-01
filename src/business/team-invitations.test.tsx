import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { ReadClient } from "@/sync/read-business";
import type { Feedback } from "./business-types";
import { TeamInvitations } from "./team-invitations";

test("invita con nombre, correo y plantilla, y cancela una invitación", async () => {
  const rpc = vi.fn(async () => ({ data: null, error: null }));
  const feedback: Feedback = {
    working: false,
    perform: async (task) => {
      await task();
    },
    fail: vi.fn(),
    confirm: vi.fn(),
  };
  render(
    <TeamInvitations
      client={{ rpc } as unknown as ReadClient}
      businessId="biz-1"
      pending={[{ id: "m-1", name: "Sofía León", email: "sofia@correo.co" }]}
      presets={[{ id: "servicio", name: "Servicio", perms: ["orders.write"] }]}
      feedback={feedback}
    />,
  );

  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Mateo Silva" } });
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "mateo@correo.co" } });
  fireEvent.change(screen.getByLabelText("Plantilla"), { target: { value: "servicio" } });
  fireEvent.click(screen.getByRole("button", { name: "Invitar" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "apply_operation",
      expect.objectContaining({
        p_business_id: "biz-1",
        p_type: "member.invite",
        p_data: { name: "Mateo Silva", email: "mateo@correo.co", permissions: ["orders.write"] },
      }),
    ),
  );

  fireEvent.click(screen.getByRole("button", { name: "Cancelar invitación de Sofía León" }));
  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "apply_operation",
      expect.objectContaining({
        p_business_id: "biz-1",
        p_type: "member.cancel",
        p_data: { member_id: "m-1" },
      }),
    ),
  );
});
