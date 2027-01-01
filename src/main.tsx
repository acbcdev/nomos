import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./app.tsx";
import { LocalViability } from "./local/local-viability";
import { BusinessSetup } from "./business/business-setup";
import { Sales } from "./sales/sales";
import { Expenses } from "./expenses/expenses";
import { Inventory } from "./inventory/inventory";
import { Notes } from "./notes/notes";
import { ScheduledOrders } from "./scheduled-orders/scheduled-orders";
import { AccessPage } from "./access/access-page";
import { FrontDoor } from "./access/front-door";

const path = window.location.pathname;

const screens: Record<string, ReactNode> = {
  "/ventas": <Sales />,
  "/encargos": <ScheduledOrders />,
  "/gastos": <Expenses />,
  "/inventario": <Inventory />,
  "/notas": <Notes />,
  "/configuracion": <BusinessSetup />,
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {path === "/entrar" ? (
      <AccessPage />
    ) : path === "/viabilidad/local" ? (
      <LocalViability />
    ) : (
      <FrontDoor>{screens[path] ?? <App />}</FrontDoor>
    )}
  </StrictMode>,
);
