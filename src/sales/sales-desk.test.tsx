import { useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { copyWith } from "@/test/business-copy";

type Recorded = { id?: string; type: string; data: Record<string, unknown> };
const shared = vi.hoisted(() => ({ copy: null as unknown, recorded: [] as Recorded[][] }));

vi.mock("virtual:pwa-register/react", () => ({ useRegisterSW: () => ({}) }));
vi.mock("@/sync/use-business", () => ({
  client: {},
  useBusiness: () => {
    const [pending, setPending] = useState<object[]>([]);
    const copy = shared.copy as ReturnType<typeof copyWith>;
    const me = copy.members[0]!;
    const recordAll = async (operations: Recorded[]) => {
      shared.recorded.push(operations);
      setPending((now) => [
        ...now,
        ...operations.map((operation, index) => ({
          id: crypto.randomUUID(),
          ...operation,
          businessId: "biz",
          userId: "u1",
          recordedAt: new Date(Date.now() + index).toISOString(),
        })),
      ]);
    };
    return {
      member: { ...me, userId: "u1", businessId: "biz" },
      me,
      can: (permission: string) => (me.permissions as string[]).includes(permission),
      copy,
      pending,
      latest: () => ({ copy, pending }),
      loading: false,
      syncing: false,
      isOnline: true,
      error: "",
      record: (type: string, data: Record<string, unknown>, id?: string) =>
        recordAll([{ id, type, data }]),
      recordAll,
      applyNow: vi.fn(),
      sync: vi.fn(),
      discard: vi.fn(),
    };
  },
}));

const { SalesDesk } = await import("./sales-desk");
const { useSales } = await import("./use-sales");

function Desk() {
  const sales = useSales();
  return sales.ctx && <SalesDesk sales={sales} ctx={sales.ctx} />;
}
const press = (name: string | RegExp, within_ = screen as Pick<typeof screen, "getByRole">) =>
  fireEvent.click(within_.getByRole("button", { name }));
const types = () => shared.recorded.map((batch) => batch.map(({ type }) => type));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  shared.copy = copyWith();
  shared.recorded = [];
});

test("una venta directa se registra completa en un solo guardado y muestra el cambio", async () => {
  render(<Desk />);
  press("Venta directa");
  press("Agregar Tinto");
  press("Agregar Tinto");
  press(/^Cobrar 2/);
  const dialog = within(await screen.findByRole("dialog"));
  press(/5[.]000/, dialog);
  press(/^Cobrar · cambio/, dialog);

  expect(await screen.findByRole("heading", { name: /Cambio \$\s1[.]000/ })).toBeVisible();
  expect(types()).toEqual([["account.create", "item.add", "payment.create"]]);
  expect(shared.recorded[0]![2]!.data).toMatchObject({ amount: 4000, received: 5000 });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("tocar una mesa libre abre la cuenta con sus productos y deja el cobro a un toque", async () => {
  render(<Desk />);
  press(/^Mesa 1, disponible/);
  press("Agregar Tinto");
  press(/^Abrir cuenta con 1/);

  expect(await screen.findByRole("button", { name: /^Entregar 1 y cobrar/ })).toBeVisible();
  expect(types()).toEqual([["account.create", "item.add"]]);
  expect(shared.recorded[0]![0]!.data).toMatchObject({ table_id: "t1" });

  press("Cerrar Mesa 1");
  press(/^Lista, Mesa 1/);
  await waitFor(() => expect(types().at(-1)).toEqual(["item.prepare"]));
  expect(await screen.findByRole("button", { name: /^Entregar 1, Mesa 1/ })).toBeVisible();
});

test("con la caja cerrada pide abrirla y no deja vender", () => {
  shared.copy = copyWith({ cash_registers: [] });
  render(<Desk />);
  expect(screen.getByRole("heading", { name: "Abre la caja" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Venta directa" })).toBeDisabled();
});

test("sin mesas, la pantalla empieza en la venta directa", () => {
  shared.copy = copyWith({}, { modules: ["pedidos"] });
  render(<Desk />);
  expect(screen.getByRole("heading", { level: 1, name: "Ventas" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Agregar Tinto" })).toBeVisible();
});
