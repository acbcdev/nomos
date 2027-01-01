import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./app.tsx";
import { LocalViability } from "./local/local-viability";
import { SyncViability } from "./sync/sync-viability";
import { BusinessSetup } from "./business/business-setup";
import { Sales } from "./sales/sales";
import { Expenses } from "./expenses/expenses";
import { Inventory } from "./inventory/inventory";
import { Notes } from "./notes/notes";
import { ScheduledOrders } from "./scheduled-orders/scheduled-orders";
import { AccessPage } from "./access/access-page";

const path = window.location.pathname;
if (path === "/turno") {
  window.location.replace("/configuracion#dispositivos");
} else
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {path === "/ventas" ? (
        <Sales />
      ) : path === "/encargos" ? (
        <ScheduledOrders />
      ) : path === "/gastos" ? (
        <Expenses />
      ) : path === "/inventario" ? (
        <Inventory />
      ) : path === "/notas" ? (
        <Notes />
      ) : path === "/entrar" ? (
        <AccessPage />
      ) : path === "/configuracion" ? (
        <BusinessSetup />
      ) : path === "/viabilidad/local" ? (
        <LocalViability />
      ) : path === "/viabilidad/sync" ? (
        <SyncViability />
      ) : (
        <App />
      )}
    </StrictMode>,
  );
