import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BusinessTeam } from "./business-team";
import type { Feedback } from "./business-types";
import type { Row } from "@/backend/schema";
import type { ReadClient } from "@/sync/read-business";

const feedback: Feedback = {
  working: false,
  perform: async (task) => {
    await task();
  },
  fail: vi.fn(),
  confirm: vi.fn(),
};

test("BusinessTeam agrupa permisos, aplica plantillas y protege a la única persona que gestiona el equipo", async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const client = { rpc } as unknown as ReadClient;
  const members = [
    {
      id: "m1",
      user_id: "u1",
      email: "camila@cafelaurel.co",
      permissions: ["members.write", "orders.write"],
    },
    { id: "m2", user_id: "u2", email: "mateo@cafelaurel.co", permissions: [] },
  ] as unknown as Row<"members">[];

  render(
    <BusinessTeam
      client={client}
      businessId="biz-1"
      members={members}
      userId="u2"
      feedback={feedback}
    />,
  );

  // Even though userId is u2, u1 is the only members.write holder and must be locked.
  expect(
    screen.getByText("Debe quedar al menos una persona que gestione el equipo."),
  ).toBeVisible();
  const teamManageCheckboxes = screen.getAllByLabelText(/Gestionar equipo/);
  expect(teamManageCheckboxes[0]).toBeDisabled();
  expect(teamManageCheckboxes[1]).toBeEnabled();

  // Apply "Servicio" preset to Mateo (second member).
  const servicioButtons = screen.getAllByRole("button", { name: "Servicio" });
  fireEvent.click(servicioButtons[1]!);

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "apply_operation",
      expect.objectContaining({
        p_business_id: "biz-1",
        p_type: "member.permissions",
        p_data: {
          member_id: "m2",
          permissions: ["accounts.write", "tables.write", "payments.write"],
        },
      }),
    ),
  );
});
