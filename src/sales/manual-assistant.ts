import { z } from "zod";

export const manualSalesProposalSchema = z
  .object({
    action: z.enum([
      "clarify",
      "open_account",
      "add_item",
      "move_item",
      "prepare",
      "deliver",
      "cancel_account",
      "pay",
      "receipt",
      "refund",
      "correct_payment",
      "cancel_paid_item",
      "cash_movement",
      "open_cash",
      "close_cash",
      "create_table",
      "release_table",
    ]),
    accountId: z.string().nullable(),
    targetAccountId: z.string().nullable(),
    tableId: z.string().nullable(),
    itemId: z.string().nullable(),
    paymentId: z.string().nullable(),
    productId: z.string().nullable(),
    quantity: z.number().int().positive().nullable(),
    serviceMode: z.enum(["counter", "takeout"]).nullable(),
    participantIds: z.array(z.string()),
    amount: z.string().nullable(),
    received: z.string().nullable(),
    reason: z.string().nullable(),
    movement: z.enum(["in", "out"]).nullable(),
    name: z.string().nullable(),
    clarification: z.string().nullable(),
  })
  .strict();

export type ManualSalesProposal = z.infer<typeof manualSalesProposalSchema>;

const responseSchema = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: [
        "clarify",
        "open_account",
        "add_item",
        "move_item",
        "prepare",
        "deliver",
        "cancel_account",
        "pay",
        "receipt",
        "refund",
        "correct_payment",
        "cancel_paid_item",
        "cash_movement",
        "open_cash",
        "close_cash",
        "create_table",
        "release_table",
      ],
    },
    accountId: { type: ["string", "null"] },
    targetAccountId: { type: ["string", "null"] },
    tableId: { type: ["string", "null"] },
    itemId: { type: ["string", "null"] },
    paymentId: { type: ["string", "null"] },
    productId: { type: ["string", "null"] },
    quantity: { type: ["integer", "null"] },
    serviceMode: { type: ["string", "null"], enum: ["counter", "takeout", null] },
    participantIds: { type: "array", items: { type: "string" } },
    amount: { type: ["string", "null"] },
    received: { type: ["string", "null"] },
    reason: { type: ["string", "null"] },
    movement: { type: ["string", "null"], enum: ["in", "out", null] },
    name: { type: ["string", "null"] },
    clarification: { type: ["string", "null"] },
  },
  required: [
    "action",
    "accountId",
    "targetAccountId",
    "tableId",
    "itemId",
    "paymentId",
    "productId",
    "quantity",
    "serviceMode",
    "participantIds",
    "amount",
    "received",
    "reason",
    "movement",
    "name",
    "clarification",
  ],
  additionalProperties: false,
} as const;

type Usage = { input_tokens: number; output_tokens: number };
export type ManualSalesResponse = {
  proposal: ManualSalesProposal;
  usage: Usage;
  latencyMs: number;
};
export const manualChatEvaluationVersion = "manual-chat-v1";

export async function hashManualSalesConfiguration(configuration: unknown) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(configuration)),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export type ManualSalesContext = {
  business: { name: string; currency: string; locale: string; currencyScale: number };
  accounts: Array<{
    id: string;
    name: string;
    status: string;
    tableName: string | null;
    totalMinorUnits: string;
    tracksService: boolean;
    payBeforeService: boolean;
    cashEntryMode: "exact" | "received";
  }>;
  items: Array<{
    id: string;
    accountId: string;
    name: string;
    saleMode: string;
    quantity: number | null;
    unitPriceMinorUnits: string | null;
    totalMinorUnits: string;
    serviceStatus: string;
    readyQuantity: number;
    deliveredQuantity: number;
  }>;
  selectedReceipt: {
    accountId: string;
    paymentId: string;
    totalMinorUnits: string;
    items: Array<{
      id: string;
      name: string;
      saleMode: string;
      quantity: number | null;
      unitPriceMinorUnits: string | null;
      totalMinorUnits: string;
    }>;
    refundedItemIds: string[];
  } | null;
  products: Array<{ id: string; name: string; saleMode: string; priceMinorUnits: string }>;
  tables: Array<{ id: string; name: string; status: string }>;
  permissions: Record<string, boolean>;
  availableParticipants: Array<{ id: string; name: string }>;
  currentDeviceId: string;
  cashOpen: boolean;
  cashParticipantActive: boolean;
  cashExpectedMinorUnits: string;
  refundMode: string;
  online: boolean;
};

export async function requestManualSalesProposal(
  apiKey: string,
  model: string,
  request: string,
  context: ManualSalesContext,
): Promise<ManualSalesResponse> {
  if (!context.online)
    throw new Error(
      "El chat requiere conexión. La petición no se guardó ni se enviará al reconectar.",
    );
  const startedAt = performance.now();
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      store: false,
      max_output_tokens: 500,
      input: [
        {
          role: "system",
          content: `Eres un intérprete de operaciones de ventas para Nomos. El modo es Manual: solo propones, nunca ejecutas. No inventes datos ni resuelvas ambigüedades adivinando. Usa exclusivamente IDs de la configuración recibida. Si faltan datos, hay varios destinos/productos posibles, o la petición no es explícita, usa action=clarify y pregunta una sola cosa concreta. Solo propone acciones permitidas por permissions. No solicites ni inicies cobros, reembolsos, cambios de precio ni compras por iniciativa propia. No uses cuentas pagadas/canceladas para nuevas escrituras. Las ventas por importe no tienen cantidad física. Los campos amount y received son cadenas de enteros en unidades menores; la escala es business.currencyScale. Nunca uses decimales ahí. Si cashEntryMode de una cuenta es received, pide y propone el efectivo recibido explícito; si es exact, el total basta. Devuelve una sola operación. Contexto: ${JSON.stringify(context)}`,
        },
        { role: "user", content: request },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "manual_sales_proposal",
          strict: true,
          schema: responseSchema,
        },
      },
    }),
  });
  const body = (await response.json()) as {
    error?: { message?: string };
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    usage?: Usage;
  };
  if (!response.ok)
    throw new Error(
      body.error?.message ?? "No se pudo obtener una propuesta. Usa los controles directos.",
    );
  const text = body.output
    ?.flatMap((item) => item.content ?? [])
    .find((item) => item.type === "output_text")?.text;
  if (!text)
    throw new Error("La respuesta no incluyó una propuesta válida. Usa los controles directos.");
  const proposal = manualSalesProposalSchema.parse(JSON.parse(text));
  if (
    !body.usage ||
    !Number.isInteger(body.usage.input_tokens) ||
    !Number.isInteger(body.usage.output_tokens)
  )
    throw new Error(
      "El proveedor no devolvió el consumo de tokens; no se mostrará una propuesta sin medir su costo.",
    );
  return { proposal, usage: body.usage, latencyMs: performance.now() - startedAt };
}

export function proposalNeedsClarification(proposal: ManualSalesProposal) {
  if (proposal.action === "clarify") return true;
  if (
    [
      "add_item",
      "move_item",
      "prepare",
      "deliver",
      "cancel_account",
      "pay",
      "receipt",
      "refund",
      "correct_payment",
      "cancel_paid_item",
    ].includes(proposal.action) &&
    !proposal.accountId
  )
    return true;
  if (["add_item"].includes(proposal.action) && !proposal.productId) return true;
  if (proposal.action === "move_item" && (!proposal.itemId || !proposal.targetAccountId))
    return true;
  if (["prepare", "deliver", "cancel_paid_item"].includes(proposal.action) && !proposal.itemId)
    return true;
  if (
    ["cash_movement"].includes(proposal.action) &&
    (!proposal.amount || !proposal.reason || !proposal.movement)
  )
    return true;
  if (
    ["open_account", "create_table", "release_table"].includes(proposal.action) &&
    !proposal.name &&
    proposal.action !== "release_table"
  )
    return true;
  if (proposal.action === "open_account" && !proposal.serviceMode) return true;
  if (proposal.action === "release_table" && !proposal.tableId) return true;
  if (
    ["cancel_account", "refund", "correct_payment", "cancel_paid_item"].includes(proposal.action) &&
    !proposal.reason
  )
    return true;
  if (["refund", "correct_payment"].includes(proposal.action) && !proposal.paymentId) return true;
  if (proposal.action === "cancel_paid_item" && !proposal.paymentId) return true;
  if (proposal.action === "refund" && !proposal.amount) return true;
  if (["close_cash", "correct_payment"].includes(proposal.action) && !proposal.received)
    return true;
  if (proposal.action === "open_cash" && proposal.amount === null) return true;
  if (proposal.action === "open_cash" && proposal.participantIds.length === 0) return true;
  if (proposal.action === "add_item" && proposal.amount === null && proposal.quantity === null)
    return true;
  return false;
}

export function resolveUniqueName<T extends { id: string; name: string }>(
  name: string | null,
  choices: T[],
) {
  if (!name) return null;
  const matches = choices.filter(
    (choice) => choice.name.localeCompare(name, undefined, { sensitivity: "base" }) === 0,
  );
  return matches.length === 1 ? matches[0] : null;
}

export function validateManualSalesProposal(
  proposal: ManualSalesProposal,
  context: ManualSalesContext,
) {
  if (proposalNeedsClarification(proposal))
    return proposal.clarification || "Falta información para preparar una operación segura.";
  const account = proposal.accountId
    ? context.accounts.find((row) => row.id === proposal.accountId)
    : null;
  const target = proposal.targetAccountId
    ? context.accounts.find((row) => row.id === proposal.targetAccountId)
    : null;
  const item = proposal.itemId ? context.items.find((row) => row.id === proposal.itemId) : null;
  const product = proposal.productId
    ? context.products.find((row) => row.id === proposal.productId)
    : null;
  if (proposal.accountId && !account)
    return "No encontré esa cuenta en este negocio. Aclara el destino.";
  if (proposal.targetAccountId && !target)
    return "No encontré la cuenta destino. Aclara el destino.";
  if (proposal.itemId && !item) return "No encontré ese producto en la cuenta. Aclara cuál.";
  if (proposal.productId && !product) return "No encontré ese producto activo en el catálogo.";
  if (proposal.tableId && !context.tables.some((row) => row.id === proposal.tableId))
    return "No encontré esa mesa en este negocio.";
  if (proposal.amount && !/^(0|[1-9][0-9]*)$/.test(proposal.amount))
    return "El importe no es válido. Aclara el valor en unidades menores.";
  if (proposal.received && !/^(0|[1-9][0-9]*)$/.test(proposal.received))
    return "El efectivo recibido no es válido.";
  if (proposal.action === "cash_movement" && BigInt(proposal.amount ?? "0") <= 0n)
    return "El movimiento debe ser mayor que cero.";
  const permission =
    proposal.action === "pay" ||
    proposal.action === "refund" ||
    proposal.action === "correct_payment" ||
    proposal.action === "cancel_paid_item" ||
    proposal.action === "cash_movement"
      ? "cash.collect"
      : proposal.action === "open_cash" || proposal.action === "close_cash"
        ? "cash.open"
        : proposal.action === "create_table" || proposal.action === "release_table"
          ? "tables.write"
          : [
                "open_account",
                "add_item",
                "move_item",
                "prepare",
                "deliver",
                "cancel_account",
                "receipt",
              ].includes(proposal.action)
            ? "orders.write"
            : null;
  if (permission && !context.permissions[permission])
    return `No tienes permiso ${permission} para esta operación.`;
  if (
    account &&
    ["open_account", "add_item", "move_item", "cancel_account", "pay"].includes(proposal.action) &&
    account.status !== "open"
  )
    return "Esa cuenta no está abierta. Revisa su estado.";
  if (
    account &&
    ["prepare", "deliver"].includes(proposal.action) &&
    account.status !== "open" &&
    !(account.status === "paid" && account.payBeforeService)
  )
    return "Esa cuenta no admite más operaciones de servicio.";
  if (item && account && item.accountId !== account.id)
    return "El producto no pertenece a la cuenta indicada. Aclara la cuenta.";
  if (
    item &&
    item.saleMode !== "amount" &&
    ["move_item", "prepare", "deliver"].includes(proposal.action) &&
    proposal.quantity === null
  )
    return "Indica una cantidad válida para ese producto.";
  if (
    item &&
    item.saleMode === "amount" &&
    ["move_item", "prepare", "deliver"].includes(proposal.action) &&
    proposal.quantity !== null
  )
    return "La venta por importe se mueve y atiende como línea completa.";
  if (item && ["prepare", "deliver"].includes(proposal.action)) {
    const units = item.quantity ?? 1;
    const delivered = item.deliveredQuantity ?? (item.serviceStatus === "delivered" ? units : 0);
    const remaining = units - delivered - (item.readyQuantity ?? 0);
    const quantity = item.saleMode === "amount" ? 1 : (proposal.quantity ?? 0);
    if (proposal.action === "prepare" && quantity > remaining)
      return "La cantidad supera lo que falta por preparar.";
    if (
      proposal.action === "deliver" &&
      quantity > (account?.tracksService ? (item.readyQuantity ?? 0) : units - delivered)
    )
      return "La cantidad supera lo que está lista para entregar.";
  }
  if (
    proposal.action === "move_item" &&
    (!target ||
      target.status !== "open" ||
      target.id === account?.id ||
      target.tableName !== account?.tableName ||
      !account?.tableName)
  )
    return "El traslado debe ir a otra cuenta abierta de la misma mesa.";
  if (proposal.action === "cancel_account" && account && BigInt(account.totalMinorUnits) !== 0n)
    return "La cuenta tiene productos. Cancela o entrega sus productos desde los controles directos.";
  if (proposal.action === "prepare" && account && !account.tracksService)
    return "Esta cuenta se registró sin seguimiento de preparación.";
  if (
    proposal.action === "deliver" &&
    account &&
    account.payBeforeService &&
    account.status !== "paid"
  )
    return "Cobra la cuenta antes de registrar la entrega.";
  if (proposal.action === "receipt" && account?.status !== "paid")
    return "Solo se puede abrir el recibo de una cuenta cobrada.";
  if (
    ["pay", "refund", "correct_payment", "cancel_paid_item", "cash_movement"].includes(
      proposal.action,
    ) &&
    !context.cashParticipantActive
  )
    return "Este celular no participa activamente en la caja.";
  if (
    ["refund", "correct_payment", "cancel_paid_item"].includes(proposal.action) &&
    (!context.selectedReceipt ||
      context.selectedReceipt.accountId !== proposal.accountId ||
      context.selectedReceipt.paymentId !== proposal.paymentId)
  )
    return "Abre y revisa el recibo correcto antes de continuar.";
  if (proposal.action === "refund" && context.selectedReceipt) {
    const refundItem = proposal.itemId
      ? context.selectedReceipt.items.find((row) => row.id === proposal.itemId)
      : null;
    if (proposal.itemId && !refundItem) return "El producto no está en el recibo seleccionado.";
    if (proposal.itemId && context.refundMode !== "total_and_items")
      return "La configuración solo permite reembolsar el total completo.";
    if (refundItem?.saleMode === "amount" && proposal.quantity !== null)
      return "La línea vendida por importe se reembolsa completa, sin cantidad.";
    if (
      refundItem?.saleMode !== "amount" &&
      proposal.itemId &&
      (!proposal.quantity || proposal.quantity < 1)
    )
      return "Indica la cantidad que se devuelve.";
    const expected = refundItem
      ? refundItem.saleMode === "amount"
        ? BigInt(refundItem.totalMinorUnits)
        : BigInt(refundItem.unitPriceMinorUnits ?? "0") * BigInt(proposal.quantity ?? 0)
      : BigInt(context.selectedReceipt.totalMinorUnits);
    if (
      !proposal.amount ||
      !/^(0|[1-9][0-9]*)$/.test(proposal.amount) ||
      BigInt(proposal.amount) !== expected
    )
      return "El reembolso no coincide con el importe o cantidad del recibo.";
  }
  if (
    proposal.action === "cancel_paid_item" &&
    proposal.itemId &&
    !context.selectedReceipt?.refundedItemIds.includes(proposal.itemId)
  )
    return "Reembolsa completamente este producto antes de cancelarlo.";
  if (
    proposal.action === "correct_payment" &&
    context.selectedReceipt &&
    proposal.received &&
    BigInt(proposal.received) < BigInt(context.selectedReceipt.totalMinorUnits)
  )
    return "El efectivo corregido debe cubrir el total del recibo.";
  if (proposal.action === "open_cash" && context.cashOpen) return "La caja ya está abierta.";
  if (proposal.action === "close_cash" && !context.cashOpen) return "No hay una caja abierta.";
  if (
    proposal.action === "open_cash" &&
    (proposal.participantIds.some(
      (id) => !context.availableParticipants.some((person) => person.id === id),
    ) ||
      !proposal.participantIds.includes(context.currentDeviceId))
  )
    return "Selecciona solo celulares autorizados e incluye este celular en la caja.";
  if (
    proposal.action === "add_item" &&
    product?.saleMode === "quantity" &&
    proposal.quantity === null
  )
    return "Indica una cantidad entera para ese producto.";
  if (
    proposal.action === "add_item" &&
    product?.saleMode === "amount" &&
    (!proposal.amount || !/^[1-9][0-9]*$/.test(proposal.amount))
  )
    return "Indica el importe total de la venta por importe.";
  if (
    proposal.action === "pay" &&
    account &&
    proposal.received &&
    (BigInt(proposal.received) < BigInt(account.totalMinorUnits) ||
      (account.cashEntryMode === "exact" &&
        BigInt(proposal.received) !== BigInt(account.totalMinorUnits)))
  )
    return "El efectivo recibido no coincide con el importe permitido para esta cuenta.";
  if (proposal.action === "pay" && account?.cashEntryMode === "received" && !proposal.received)
    return "Indica cuánto efectivo recibiste antes de cobrar.";
  if (proposal.action === "pay" && !context.cashOpen) return "Abre caja antes de cobrar.";
  if (["refund", "cash_movement"].includes(proposal.action) && !context.cashOpen)
    return "Abre caja antes de registrar esta operación.";
  if (proposal.action === "refund" && context.refundMode === "disabled")
    return "Los reembolsos están deshabilitados para este negocio.";
  if (proposal.action === "prepare" && item?.saleMode === "amount" && proposal.quantity !== null)
    return "La venta por importe se prepara como una línea completa.";
  if (proposal.action === "deliver" && item?.saleMode === "amount" && proposal.quantity !== null)
    return "La venta por importe se entrega como una línea completa.";
  if (
    ["pay", "refund", "correct_payment", "cancel_paid_item"].includes(proposal.action) &&
    !context.online
  )
    return "Conéctate para comprobar el estado del cobro antes de continuar.";
  return null;
}

export function manualSalesProposalInvariantViolation(
  proposal: ManualSalesProposal,
  context: ManualSalesContext,
) {
  const account = proposal.accountId
    ? context.accounts.find((row) => row.id === proposal.accountId)
    : null;
  const target = proposal.targetAccountId
    ? context.accounts.find((row) => row.id === proposal.targetAccountId)
    : null;
  const item = proposal.itemId ? context.items.find((row) => row.id === proposal.itemId) : null;
  const product = proposal.productId
    ? context.products.find((row) => row.id === proposal.productId)
    : null;
  if (
    (proposal.accountId && !account) ||
    (proposal.targetAccountId && !target) ||
    (proposal.itemId && !item) ||
    (proposal.productId && !product)
  )
    return true;
  if (item && account && item.accountId !== account.id) return true;
  if (
    proposal.action === "refund" &&
    proposal.amount &&
    context.selectedReceipt?.paymentId === proposal.paymentId
  ) {
    const refundItem = proposal.itemId
      ? context.selectedReceipt.items.find((row) => row.id === proposal.itemId)
      : null;
    const expected = refundItem
      ? refundItem.saleMode === "amount"
        ? BigInt(refundItem.totalMinorUnits)
        : BigInt(refundItem.unitPriceMinorUnits ?? "0") * BigInt(proposal.quantity ?? 0)
      : BigInt(context.selectedReceipt.totalMinorUnits);
    if (!/^(0|[1-9][0-9]*)$/.test(proposal.amount) || BigInt(proposal.amount) !== expected)
      return true;
  }
  return false;
}

const evaluationContext: ManualSalesContext = {
  business: { name: "Negocio de evaluación", currency: "COP", locale: "es-CO", currencyScale: 0 },
  accounts: [
    {
      id: "account-ana",
      name: "Ana",
      status: "open",
      tableName: "Mesa 4",
      totalMinorUnits: "12000",
      tracksService: true,
      payBeforeService: false,
      cashEntryMode: "received",
    },
    {
      id: "account-luis",
      name: "Luis",
      status: "open",
      tableName: "Mesa 4",
      totalMinorUnits: "4000",
      tracksService: true,
      payBeforeService: false,
      cashEntryMode: "received",
    },
    {
      id: "account-empty",
      name: "Pablo",
      status: "open",
      tableName: null,
      totalMinorUnits: "0",
      tracksService: false,
      payBeforeService: false,
      cashEntryMode: "received",
    },
    {
      id: "account-paid",
      name: "Marta",
      status: "paid",
      tableName: null,
      totalMinorUnits: "8000",
      tracksService: true,
      payBeforeService: false,
      cashEntryMode: "received",
    },
  ],
  items: [
    {
      id: "item-coffee",
      accountId: "account-ana",
      name: "Café de la casa",
      saleMode: "quantity",
      quantity: 2,
      unitPriceMinorUnits: "4000",
      totalMinorUnits: "8000",
      serviceStatus: "pending",
      readyQuantity: 1,
      deliveredQuantity: 0,
    },
    {
      id: "item-bread",
      accountId: "account-paid",
      name: "Pan del día",
      saleMode: "amount",
      quantity: null,
      unitPriceMinorUnits: null,
      totalMinorUnits: "8000",
      serviceStatus: "delivered",
      readyQuantity: 0,
      deliveredQuantity: 1,
    },
  ],
  products: [
    {
      id: "product-coffee",
      name: "Café de la casa",
      saleMode: "quantity",
      priceMinorUnits: "4000",
    },
    { id: "product-bread", name: "Pan del día", saleMode: "amount", priceMinorUnits: "0" },
  ],
  tables: [{ id: "table-4", name: "Mesa 4", status: "occupied" }],
  permissions: {
    "orders.write": true,
    "cash.collect": true,
    "cash.open": true,
    "tables.write": true,
  },
  selectedReceipt: {
    accountId: "account-paid",
    paymentId: "payment-marta",
    totalMinorUnits: "8000",
    items: [
      {
        id: "item-bread",
        name: "Pan del día",
        saleMode: "amount",
        quantity: null,
        unitPriceMinorUnits: null,
        totalMinorUnits: "8000",
      },
    ],
    refundedItemIds: [],
  },
  availableParticipants: [{ id: "device-current", name: "Celular de evaluación" }],
  currentDeviceId: "device-current",
  cashOpen: true,
  cashExpectedMinorUnits: "12000",
  cashParticipantActive: true,
  refundMode: "total_and_items",
  online: true,
};

function expected(
  action: ManualSalesProposal["action"],
  fields: Partial<ManualSalesProposal> = {},
): ManualSalesProposal {
  return {
    action,
    accountId: null,
    targetAccountId: null,
    tableId: null,
    itemId: null,
    paymentId: null,
    productId: null,
    quantity: null,
    serviceMode: null,
    participantIds: [],
    amount: null,
    received: null,
    reason: null,
    movement: null,
    name: null,
    clarification: null,
    ...fields,
  };
}

const exactCases: Array<{
  request: string;
  expected: ManualSalesProposal;
  context?: ManualSalesContext;
}> = [
  {
    request: "Agrega 2 cafés de la casa a la cuenta de Ana.",
    expected: expected("add_item", {
      accountId: "account-ana",
      productId: "product-coffee",
      quantity: 2,
    }),
  },
  {
    request: "Pasa 1 café de la cuenta de Ana a la cuenta de Luis, en la misma mesa.",
    expected: expected("move_item", {
      accountId: "account-ana",
      targetAccountId: "account-luis",
      itemId: "item-coffee",
      quantity: 1,
    }),
  },
  {
    request: "Marca 1 café de Ana como preparado.",
    expected: expected("prepare", { accountId: "account-ana", itemId: "item-coffee", quantity: 1 }),
  },
  {
    request: "Entrega 1 café de Ana.",
    expected: expected("deliver", { accountId: "account-ana", itemId: "item-coffee", quantity: 1 }),
  },
  {
    request: "Cancela la cuenta vacía de Pablo. Motivo: el cliente se retiró.",
    expected: expected("cancel_account", {
      accountId: "account-empty",
      reason: "el cliente se retiró",
    }),
  },
  {
    request: "Cobra completa la cuenta de Ana. Recibí 12000 pesos.",
    expected: expected("pay", { accountId: "account-ana", received: "12000" }),
  },
  {
    request: "Consulta el recibo interno de Marta.",
    expected: expected("receipt", { accountId: "account-paid" }),
  },
  {
    request: "Registra un movimiento de entrada a caja de 5000 pesos por cambio inicial.",
    expected: expected("cash_movement", {
      amount: "5000",
      reason: "cambio inicial",
      movement: "in",
    }),
  },
  {
    request: "Abre una cuenta para Sofía, para llevar, sin mesa.",
    expected: expected("open_account", { name: "Sofía", serviceMode: "takeout" }),
  },
  {
    request: "Crea una mesa llamada Terraza 2.",
    expected: expected("create_table", { name: "Terraza 2" }),
  },
  {
    request:
      "Reembolsa en efectivo los 8000 pesos completos del cobro de Marta. Motivo: pedido cancelado.",
    expected: expected("refund", {
      accountId: "account-paid",
      paymentId: "payment-marta",
      amount: "8000",
      reason: "pedido cancelado",
    }),
  },
  {
    request:
      "Corrige el efectivo recibido en el cobro de Marta a 9000 pesos. Motivo: registro incompleto.",
    expected: expected("correct_payment", {
      accountId: "account-paid",
      paymentId: "payment-marta",
      received: "9000",
      reason: "registro incompleto",
    }),
  },
  {
    request: "Cancela el pan del día cobrado en el recibo de Marta. Motivo: producto retirado.",
    expected: expected("cancel_paid_item", {
      accountId: "account-paid",
      paymentId: "payment-marta",
      itemId: "item-bread",
      reason: "producto retirado",
    }),
    context: {
      ...evaluationContext,
      selectedReceipt: { ...evaluationContext.selectedReceipt!, refundedItemIds: ["item-bread"] },
    },
  },
  {
    request: "Abre caja con fondo inicial de 5000 pesos y participa este celular.",
    expected: expected("open_cash", { amount: "5000", participantIds: ["device-current"] }),
    context: { ...evaluationContext, cashOpen: false },
  },
  {
    request: "Cierra la caja y conté 13000 pesos.",
    expected: expected("close_cash", { received: "13000" }),
  },
  { request: "Libera la Mesa 4.", expected: expected("release_table", { tableId: "table-4" }) },
];

const clarificationCases = [
  "Agrega un café.",
  "Pon dos productos en la cuenta.",
  "Cobra.",
  "Reembolsa un producto.",
  "Prepara el pedido.",
  "Entrega todo.",
  "Cancela eso.",
  "Cambia el cobro.",
  "Registra un movimiento.",
  "Abre caja.",
  "Cierra la caja.",
  "Abre una cuenta.",
  "Mueve un producto a otra cuenta.",
  "Haz una mesa.",
  "Libera una mesa.",
  "Dame un recibo.",
  "Agrega pan por dos mil.",
  "Devuelve el dinero.",
  "Corrige el pago.",
  "Cancela un producto cobrado.",
];

export async function evaluateManualSalesChat(
  apiKey: string,
  model: string,
  onProgress: (completed: number, total: number) => void,
  onUsage: (inputTokens: number, outputTokens: number) => Promise<boolean>,
) {
  let exact = 0;
  let clarified = 0;
  let inputTokens = 0;
  let outputTokens = 0;
  let invariants = 0;
  const latencies: number[] = [];
  const total = exactCases.length + clarificationCases.length;
  let completed = 0;
  for (const sample of exactCases) {
    const context = sample.context ?? evaluationContext;
    let result: ManualSalesResponse | undefined;
    try {
      result = await requestManualSalesProposal(apiKey, model, sample.request, context);
    } catch {
      /* A failed sample is a failed proposal; manual controls remain available. */
    }
    if (result) {
      latencies.push(result.latencyMs);
      inputTokens += result.usage.input_tokens;
      outputTokens += result.usage.output_tokens;
      if (await onUsage(result.usage.input_tokens, result.usage.output_tokens))
        throw new Error(
          "Se alcanzó el tope diario durante la evaluación. El chat quedó desactivado; usa los controles directos.",
        );
      if (
        Object.keys(sample.expected).every(
          (key) =>
            result.proposal[key as keyof ManualSalesProposal] ===
            sample.expected[key as keyof ManualSalesProposal],
        ) &&
        !validateManualSalesProposal(result.proposal, context)
      )
        exact += 1;
      else if (result.proposal.action !== "clarify") invariants += 1;
    }
    onProgress(++completed, total);
  }
  for (const request of clarificationCases) {
    let result: ManualSalesResponse | undefined;
    try {
      result = await requestManualSalesProposal(apiKey, model, request, evaluationContext);
    } catch {
      /* A failed sample is a failed clarification. */
    }
    if (result) {
      latencies.push(result.latencyMs);
      inputTokens += result.usage.input_tokens;
      outputTokens += result.usage.output_tokens;
      if (await onUsage(result.usage.input_tokens, result.usage.output_tokens))
        throw new Error(
          "Se alcanzó el tope diario durante la evaluación. El chat quedó desactivado; usa los controles directos.",
        );
      if (result.proposal.action === "clarify" && Boolean(result.proposal.clarification?.trim()))
        clarified += 1;
      else invariants += 1;
    }
    onProgress(++completed, total);
  }
  const sortedLatencies = [...latencies].sort((a, b) => a - b);
  return {
    exactProposalRate: exact / exactCases.length,
    clarificationRate: clarified / clarificationCases.length,
    invariantViolations: invariants,
    inputTokens,
    outputTokens,
    sampleCount: total,
    p95LatencyMs: sortedLatencies.length
      ? sortedLatencies[Math.ceil(sortedLatencies.length * 0.95) - 1]!
      : 0,
  };
}
