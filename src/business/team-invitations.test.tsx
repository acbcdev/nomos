import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { BackendClient, Feedback } from "./business-types";
import { TeamInvitations } from "./team-invitations";

test("invita con nombre, correo y plantilla, y cancela una invitación", async () => {
  let pending = [{ id: "i-1", name: "Sofía León", email: "sofia@correo.co" }];
  const rpc = vi.fn(async (name: string) => {
    if (name === "cancel_business_invitation") pending = [];
    return { data: name === "list_business_invitations" ? pending : null, error: null };
  });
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
      client={{ rpc } as unknown as BackendClient}
      businessId="biz-1"
      presets={[{ id: "servicio", name: "Servicio", perms: { "orders.write": true } }]}
      feedback={feedback}
    />,
  );

  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Mateo Silva" } });
  fireEvent.change(screen.getByLabelText("Correo"), { target: { value: "mateo@correo.co" } });
  fireEvent.change(screen.getByLabelText("Plantilla"), { target: { value: "servicio" } });
  fireEvent.click(screen.getByRole("button", { name: "Invitar" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("create_business_invitation", {
      p_business_id: "biz-1",
      p_name: "Mateo Silva",
      p_email: "mateo@correo.co",
      p_permissions: { "orders.write": true },
    }),
  );

  fireEvent.click(await screen.findByRole("button", { name: "Cancelar invitación de Sofía León" }));
  await waitFor(() => expect(screen.queryByText("sofia@correo.co")).not.toBeInTheDocument());
});
