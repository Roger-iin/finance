import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { ParsedWorkbook, Transaction } from "../types/finance";
import { countChanges, exportWorkbook, updatedFileName } from "../services/spreadsheet/exporter";
import { createMonthlySheetProfile, pendingMonthlySheets } from "../services/spreadsheet/months";
import { parseWorkbook } from "../services/spreadsheet/parser";
import { createId } from "../utils/text";

interface AppContextValue {
  workbook?: ParsedWorkbook;
  transactions: Transaction[];
  originalTransactions: Transaction[];
  dirtyCount: number;
  loadWorkbook(file: File, model: 1 | 2): Promise<void>;
  addTransaction(transaction: Omit<Transaction, "id">): void;
  addTransactions(transactions: Omit<Transaction, "id">[]): void;
  updateTransaction(transaction: Transaction): void;
  deleteTransaction(id: string): void;
  createMonthlySheet(competence: string): { created: boolean; sheetName: string };
  downloadWorkbook(): Promise<void>;
  reset(): void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [workbook, setWorkbook] = useState<ParsedWorkbook>();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [originalTransactions, setOriginalTransactions] = useState<Transaction[]>([]);
  const dirtyCount = useMemo(() => {
    const transactionChanges = countChanges(transactions, originalTransactions);
    const sheetChanges = workbook ? pendingMonthlySheets(workbook.profile).length : 0;
    return transactionChanges + sheetChanges;
  }, [transactions, originalTransactions, workbook]);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirtyCount) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyCount]);

  async function loadWorkbook(file: File, model: 1 | 2) {
    if (!/\.xlsx$/i.test(file.name)) throw new Error("Selecione a planilha Excel no formato .xlsx.");
    const parsed = parseWorkbook(await file.arrayBuffer(), file.name, model);
    setWorkbook(parsed);
    setTransactions(parsed.transactions);
    setOriginalTransactions(parsed.transactions);
  }

  function addTransaction(transaction: Omit<Transaction, "id">) {
    setTransactions((items) => [...items, { ...transaction, id: createId("transaction") }]);
  }

  function addTransactions(items: Omit<Transaction, "id">[]) {
    setTransactions((current) => [
      ...current,
      ...items.map((item) => ({ ...item, id: createId("transaction") })),
    ]);
  }

  function updateTransaction(transaction: Transaction) {
    setTransactions((items) => items.map((item) => item.id === transaction.id ? transaction : item));
  }

  function deleteTransaction(id: string) {
    setTransactions((items) => items.filter((item) => item.id !== id));
  }

  function createMonthlySheet(competence: string) {
    if (!workbook) throw new Error("Carregue uma planilha antes de criar um mês.");
    const result = createMonthlySheetProfile(workbook.profile, competence);
    if (result.created) setWorkbook({ ...workbook, profile: result.profile });
    return { created: result.created, sheetName: result.sheet.name };
  }

  async function downloadWorkbook() {
    if (!workbook) return;
    const buffer = await exportWorkbook(workbook.buffer, workbook.profile, originalTransactions, transactions);
    const fileName = updatedFileName(workbook.profile.fileName);
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    URL.revokeObjectURL(url);
    const reparsed = parseWorkbook(buffer, workbook.profile.fileName, workbook.profile.model);
    setWorkbook(reparsed);
    setTransactions(reparsed.transactions);
    setOriginalTransactions(reparsed.transactions);
  }

  function reset() {
    setWorkbook(undefined);
    setTransactions([]);
    setOriginalTransactions([]);
  }

  return (
    <AppContext.Provider value={{
      workbook,
      transactions,
      originalTransactions,
      dirtyCount,
      loadWorkbook,
      addTransaction,
      addTransactions,
      updateTransaction,
      deleteTransaction,
      createMonthlySheet,
      downloadWorkbook,
      reset,
    }}>
      {children}
    </AppContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp precisa ser usado dentro de AppProvider.");
  return context;
}
