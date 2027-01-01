import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BusinessTeam } from "./business-team";
import type { BackendClient, Business, Feedback, Member } from "./business-types";

const business = {
  id: "biz-1",
  name: "Café Laurel",
} as Business;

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
  const client = { rpc } as unknown as BackendClient;
  const onMemberChange = vi.fn();
  const members: Member[] = [
    {
      user_id: "u1",
      email: "camila@cafelaurel.co",
      permissions: { "team.manage": true, "orders.write": true },
    },
    {
      user_id: "u2",
      email: "mateo@cafelaurel.co",
      permissions: {},
    },
  ];

  render(
    <BusinessTeam
      client={client}
      business={business}
      members={members}
      userId="u2"
      feedback={feedback}
      onMemberChange={onMemberChange}
    />,
  );

  // Even though userId is u2, u1 is the only team.manage holder and must be locked.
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
    expect(rpc).toHaveBeenCalledWith("set_business_member_permissions", {
      p_business_id: "biz-1",
      p_user_id: "u2",
      p_permissions: {
        "orders.write": true,
        "tables.write": true,
        "cash.collect": true,
      },
    }),
  );
  expect(onMemberChange).toHaveBeenCalled();
});
