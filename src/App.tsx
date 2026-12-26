import { useState } from "react";
import { AppShell, type ViewName } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { InstallmentsPage } from "./pages/InstallmentsPage";
import { InvoiceImportPage } from "./pages/InvoiceImportPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { UploadPage } from "./pages/UploadPage";
import { useApp } from "./store/AppContext";

export default function App() {
  const { workbook } = useApp();
  const [view, setView] = useState<ViewName>("dashboard");
  if (!workbook) return <UploadPage />;
  return (
    <AppShell view={view} onView={setView}>
      {view === "dashboard" && <DashboardPage />}
      {view === "transactions" && <TransactionsPage />}
      {view === "installments" && <InstallmentsPage />}
      {view === "invoice" && <InvoiceImportPage />}
    </AppShell>
  );
}
