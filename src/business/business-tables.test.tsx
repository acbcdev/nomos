import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BusinessTables } from "./business-tables";
import type { BackendClient, BusinessTable, Feedback } from "./business-types";

const initialTables: BusinessTable[] = [
  {
    id: "t-1",
    name: "Mesa 1",
    status: "available",
    area: "Salón",
    kind: "cuadrada",
    grid_col: 1,
    grid_row: 1,
  },
  {
    id: "t-2",
    name: "Mesa 2",
    status: "available",
    area: null,
    kind: "redonda",
    grid_col: null,
    grid_row: null,
  },
];

function makeFeedback(): Feedback {
  return {
    working: false,
    perform: async (task) => {
      await task();
    },
    fail: vi.fn(),
    confirm: vi.fn(),
  };
}

test("places an unplaced table on a grid cell and undoes the layout change", async () => {
  const rpc = vi.fn().mockImplementation(async (name: string, args: Record<string, unknown>) => {
    if (name === "set_business_table_layout") {
      return {
        data: {
          id: args.p_table_id,
          name: "Mesa 2",
          status: "available",
          area: args.p_area ?? null,
          kind: args.p_kind,
          grid_col: args.p_col ?? null,
          grid_row: args.p_row ?? null,
        },
        error: null,
      };
    }
    return { data: null, error: null };
  });
  const onTablesChange = vi.fn();

  render(
    <BusinessTables
      client={{ rpc } as unknown as BackendClient}
      businessId="biz-1"
      tables={initialTables}
      isOnline
      feedback={makeFeedback()}
      onTablesChange={onTablesChange}
    />,
  );

  fireEvent.click(screen.getByRole("button", { name: /Mesa 2/ }));
  fireEvent.click(screen.getByRole("button", { name: "Colocar en columna 2, fila 1" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("set_business_table_layout", {
      p_business_id: "biz-1",
      p_table_id: "t-2",
      p_kind: "redonda",
      p_area: "Salón",
      p_col: 2,
      p_row: 1,
    }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenLastCalledWith("set_business_table_layout", {
      p_business_id: "biz-1",
      p_table_id: "t-2",
      p_kind: "redonda",
      p_area: null,
      p_col: null,
      p_row: null,
    }),
  );
});

test("creates a table and changes table kind", async () => {
  const rpc = vi.fn().mockImplementation(async (name: string, args: Record<string, unknown>) => {
    if (name === "create_business_table") {
      return {
        data: {
          id: "t-3",
          name: args.p_name,
          status: "available",
          area: null,
          kind: "cuadrada",
          grid_col: null,
          grid_row: null,
        },
        error: null,
      };
    }
    if (name === "set_business_table_layout") {
      return {
        data: {
          id: args.p_table_id,
          name: "Mesa 1",
          status: "available",
          area: args.p_area ?? null,
          kind: args.p_kind,
          grid_col: args.p_col ?? null,
          grid_row: args.p_row ?? null,
        },
        error: null,
      };
    }
    return { data: null, error: null };
  });

  render(
    <BusinessTables
      client={{ rpc } as unknown as BackendClient}
      businessId="biz-1"
      tables={initialTables}
      isOnline
      feedback={makeFeedback()}
      onTablesChange={vi.fn()}
    />,
  );

  fireEvent.change(screen.getByLabelText("Nueva mesa"), { target: { value: "Mesa 3" } });
  fireEvent.click(screen.getByRole("button", { name: "Agregar mesa" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("create_business_table", {
      p_business_id: "biz-1",
      p_name: "Mesa 3",
    }),
  );

  fireEvent.click(screen.getByRole("button", { name: /Mesa 1/ }));
  fireEvent.click(screen.getByRole("button", { name: "Sofá (4)" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith("set_business_table_layout", {
      p_business_id: "biz-1",
      p_table_id: "t-1",
      p_kind: "sofa",
      p_area: "Salón",
      p_col: 1,
      p_row: 1,
    }),
  );
});

test("blocks layout edits when offline", () => {
  const rpc = vi.fn();
  render(
    <BusinessTables
      client={{ rpc } as unknown as BackendClient}
      businessId="biz-1"
      tables={initialTables}
      isOnline={false}
      feedback={makeFeedback()}
      onTablesChange={vi.fn()}
    />,
  );

  expect(screen.getByText(/Cambiar el plano necesita conexión/)).toBeVisible();
  expect(screen.getByRole("button", { name: "Agregar mesa" })).toBeDisabled();
});
