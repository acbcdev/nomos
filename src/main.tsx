import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { LocalViability } from "./local/LocalViability";
import { SyncViability } from "./sync/SyncViability";
import { BusinessSetup } from "./business/BusinessSetup";
import { DeviceTurn } from "./devices/DeviceTurn";
import { Sales } from "./sales/Sales";
import { Expenses } from "./expenses/Expenses";
import { Inventory } from "./inventory/Inventory";
import { Notes } from "./notes/Notes";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {window.location.pathname === "/turno" ? (
      <DeviceTurn />
    ) : window.location.pathname === "/ventas" ? (
      <Sales />
    ) : window.location.pathname === "/gastos" ? (
      <Expenses />
    ) : window.location.pathname === "/inventario" ? (
      <Inventory />
    ) : window.location.pathname === "/notas" ? (
      <Notes />
    ) : window.location.pathname === "/configuracion" ? (
      <BusinessSetup />
    ) : window.location.pathname === "/viabilidad/local" ? (
      <LocalViability />
    ) : window.location.pathname === "/viabilidad/sync" ? (
      <SyncViability />
    ) : (
      <App />
    )}
  </StrictMode>,
);
