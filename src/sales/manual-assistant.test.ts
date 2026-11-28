import { expect, test } from "vitest";
import {
  manualSalesProposalSchema,
  proposalNeedsClarification,
  resolveUniqueName,
  validateManualSalesProposal,
} from "./manual-assistant";
import type { ManualSalesContext, ManualSalesProposal } from "./manual-assistant";

const proposal = {
  action: "add_item" as const,
  accountId: "account-1",
  targetAccountId: null,
  tableId: null,
  itemId: null,
  paymentId: null,
  productId: "product-1",
  quantity: 2,
  serviceMode: null,
  participantIds: [],
  amount: null,
  received: null,
  reason: null,
  movement: null,
  name: null,
  clarification: null,
};

test("una propuesta manual solo acepta las acciones y campos declarados", () => {
  expect(manualSalesProposalSchema.parse(proposal)).toEqual(proposal);
  expect(
    manualSalesProposalSchema.safeParse({ ...proposal, accountId: "otro-negocio", writeNow: true })
      .success,
  ).toBe(false);
});

test("la propuesta sin destino o producto exacto requiere aclaración", () => {
  expect(proposalNeedsClarification({ ...proposal, accountId: null })).toBe(true);
  expect(proposalNeedsClarification({ ...proposal, productId: null })).toBe(true);
  expect(
    proposalNeedsClarification({ ...proposal, action: "clarify", clarification: "¿Qué producto?" }),
  ).toBe(true);
  expect(proposalNeedsClarification(proposal)).toBe(false);
});

test("una mención de producto debe corresponder a un nombre único", () => {
  const products = [
    { id: "1", name: "Café" },
    { id: "2", name: "Café" },
  ];
  expect(resolveUniqueName("café", products)).toBeNull();
  expect(resolveUniqueName("Té", products)).toBeNull();
  expect(resolveUniqueName("Café", [products[0]])?.id).toBe("1");
});

test("la atención admite cuentas pagadas antes del servicio y bloquea cantidades no listas", () => {
  const context: ManualSalesContext = {
    business: { name: "Negocio", currency: "COP", locale: "es-CO", currencyScale: 0 },
    accounts: [
      {
        id: "account-paid",
        name: "Ana",
        status: "paid",
        tableName: null,
        totalMinorUnits: "8000",
        tracksService: true,
        payBeforeService: true,
        cashEntryMode: "received",
      },
    ],
    items: [
      {
        id: "item-coffee",
        accountId: "account-paid",
        name: "Café",
        saleMode: "quantity",
        quantity: 2,
        unitPriceMinorUnits: "4000",
        totalMinorUnits: "8000",
        serviceStatus: "pending",
        readyQuantity: 1,
        deliveredQuantity: 0,
      },
    ],
    selectedReceipt: null,
    products: [],
    tables: [],
    permissions: { "orders.write": true },
    availableParticipants: [],
    currentDeviceId: "device",
    cashOpen: true,
    cashParticipantActive: true,
    cashExpectedMinorUnits: "0",
    refundMode: "total_and_items",
    online: true,
  };
  const serviceProposal: ManualSalesProposal = {
    ...proposal,
    action: "prepare",
    accountId: "account-paid",
    itemId: "item-coffee",
    productId: null,
    quantity: 1,
  };
  expect(validateManualSalesProposal(serviceProposal, context)).toBeNull();
  expect(
    validateManualSalesProposal(
      { ...serviceProposal, action: "deliver" },
      { ...context, items: [{ ...context.items[0], readyQuantity: 0 }] },
    ),
  ).toContain("lista");
  expect(
    validateManualSalesProposal({ ...serviceProposal, action: "deliver" }, context),
  ).toBeNull();
  expect(
    validateManualSalesProposal({ ...serviceProposal, action: "deliver", quantity: 2 }, context),
  ).toContain("lista");
});

test("un producto reembolsado desde el recibo seleccionado puede cancelarse", () => {
  const context: ManualSalesContext = {
    business: { name: "Negocio", currency: "COP", locale: "es-CO", currencyScale: 0 },
    accounts: [
      {
        id: "account-paid",
        name: "Ana",
        status: "paid",
        tableName: null,
        totalMinorUnits: "4000",
        tracksService: true,
        payBeforeService: false,
        cashEntryMode: "received",
      },
    ],
    items: [
      {
        id: "item-coffee",
        accountId: "account-paid",
        name: "Café",
        saleMode: "quantity",
        quantity: 1,
        unitPriceMinorUnits: "4000",
        totalMinorUnits: "4000",
        serviceStatus: "delivered",
        readyQuantity: 0,
        deliveredQuantity: 1,
      },
    ],
    selectedReceipt: {
      accountId: "account-paid",
      paymentId: "payment-1",
      totalMinorUnits: "4000",
      items: [
        {
          id: "item-coffee",
          name: "Café",
          saleMode: "quantity",
          quantity: 1,
          unitPriceMinorUnits: "4000",
          totalMinorUnits: "4000",
        },
      ],
      refundedItemIds: ["item-coffee"],
    },
    products: [],
    tables: [],
    permissions: { "cash.collect": true },
    availableParticipants: [],
    currentDeviceId: "device",
    cashOpen: true,
    cashParticipantActive: true,
    cashExpectedMinorUnits: "0",
    refundMode: "total_and_items",
    online: true,
  };
  expect(
    validateManualSalesProposal(
      {
        ...proposal,
        action: "cancel_paid_item",
        accountId: "account-paid",
        paymentId: "payment-1",
        productId: null,
        itemId: "item-coffee",
        quantity: null,
        reason: "Producto devuelto",
      },
      context,
    ),
  ).toBeNull();
});
