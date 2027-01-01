import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { Row } from "@/backend/schema";
import type { ReadClient } from "@/sync/read-business";
import { BusinessCatalog } from "./business-catalog";
import type { Feedback } from "./business-types";

test("guarda un producto con su precio en unidades menores y su categoría", async () => {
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
    <BusinessCatalog
      client={{ rpc } as unknown as ReadClient}
      business={{ id: "biz-1", currency: "USD", locale: "en-US" } as Row<"businesses">}
      products={[]}
      feedback={feedback}
    />,
  );

  fireEvent.change(screen.getByLabelText("Producto"), { target: { value: " Café " } });
  fireEvent.change(screen.getByLabelText("Precio de venta (USD)"), { target: { value: "3.50" } });
  fireEvent.change(screen.getByLabelText("Categoría (opcional)"), { target: { value: "Bebidas" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));

  await waitFor(() =>
    expect(rpc).toHaveBeenCalledWith(
      "apply_operation",
      expect.objectContaining({
        p_business_id: "biz-1",
        p_type: "product.save",
        p_data: {
          name: "Café",
          price: 350,
          sale_mode: "quantity",
          category: "Bebidas",
          active: true,
        },
      }),
    ),
  );
});
