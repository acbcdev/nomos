import { StrictMode } from "react";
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

function Screen() {
  if (path === "/ventas") return <Sales />;
  if (path === "/encargos") return <ScheduledOrders />;
  if (path === "/gastos") return <Expenses />;
  if (path === "/inventario") return <Inventory />;
  if (path === "/notas") return <Notes />;
  if (path === "/configuracion") return <BusinessSetup />;
  return <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {path === "/entrar" ? (
      <AccessPage />
    ) : path === "/viabilidad/local" ? (
      <LocalViability />
    ) : (
      <FrontDoor>
        <Screen />
      </FrontDoor>
    )}
  </StrictMode>,
);
