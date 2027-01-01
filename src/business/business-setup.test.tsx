import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

const session = vi.hoisted(() => {
  vi.stubEnv("VITE_SUPABASE_URL", "http://127.0.0.1:9");
  vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "test-key");
  return { user: { id: "user-1", email: "a@b.co" } };
});

vi.mock("@/backend/client", () => ({
  getSession: async () => session,
  createBackendClient: () => ({
    from: () => ({ select: () => ({ eq: async () => ({ data: [{ business_id: "b-1" }] }) }) }),
    auth: { onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
  }),
}));

vi.mock("@/sync/read-business", () => ({
  savedBusiness: async () => null,
  readBusiness: async () => ({
    id: "b-1",
    business: { name: "Café", modules: [], accent: "#000000" },
    members: [{ user_id: "user-1", permissions: [] }],
    tables: [],
    payments: [],
    products: [],
  }),
}));

test("loads the business of whoever signed in", async () => {
  vi.stubGlobal("matchMedia", () => ({ addEventListener() {}, removeEventListener() {} }));
  const { BusinessSetup } = await import("./business-setup");
  render(<BusinessSetup />);
  expect(await screen.findByText("Acceso de consulta")).toBeDefined();
});
