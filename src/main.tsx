import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { LocalViability } from "./local/LocalViability";
import { SyncViability } from "./sync/SyncViability";
import { BusinessSetup } from "./business/BusinessSetup";
import { Sales } from "./sales/Sales";
import { Expenses } from "./expenses/Expenses";
import { Inventory } from "./inventory/Inventory";
import { Notes } from "./notes/Notes";

const path = window.location.pathname;
if (path === "/turno") {
  window.location.replace("/configuracion#dispositivos");
} else
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      {path === "/ventas" ? (
        <Sales />
      ) : path === "/gastos" ? (
        <Expenses />
      ) : path === "/inventario" ? (
        <Inventory />
      ) : path === "/notas" ? (
        <Notes />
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
