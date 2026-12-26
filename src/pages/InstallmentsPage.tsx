import { CheckCircle2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Modal } from "../components/Modal";
import { TransactionEditor } from "../components/TransactionEditor";
import { useApp } from "../store/AppContext";
import type { Transaction, TransactionArea } from "../types/finance";
import { formatCurrency } from "../utils/money";

export function InstallmentsPage() {
  const { workbook, transactions, addTransaction, updateTransaction, deleteTransaction } = useApp();
  const [tab, setTab] = useState<"active" | "paid">("active");
  const [editing, setEditing] = useState<Transaction | "new">();
  const items = transactions.filter((item) => item.area === (tab === "active" ? "active-installment" : "paid-installment"));
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const editingArea: TransactionArea = editing !== "new" && editing ? editing.area : "active-installment";
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Compromissos</p><h1 className="page-title">Parcelas</h1><p className="page-description">Registros ativos e histórico da aba Parcelas.</p></div>{tab === "active" && <button className="primary-button" onClick={() => setEditing("new")}><Plus size={18} />Nova parcela</button>}</div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-xl bg-slate-200 p-1"><button onClick={() => setTab("active")} className={`tab-button ${tab === "active" ? "tab-button-active" : ""}`}>Ativas</button><button onClick={() => setTab("paid")} className={`tab-button ${tab === "paid" ? "tab-button-active" : ""}`}>Encerradas</button></div>
        <div className="text-sm text-slate-500"><span className="font-semibold text-slate-950">{formatCurrency(total)}</span> por mês nesta lista</div>
      </div>
      <section className="panel overflow-hidden p-0"><div className="overflow-x-auto"><table className="data-table"><thead><tr><th>Produto</th><th>Cartão</th><th>Parcela</th><th>Pagamento até</th><th className="text-right">Valor mensal</th><th aria-label="Ações" /></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td className="font-medium text-slate-900">{item.description}</td><td><span className="badge">{item.card}</span></td><td>{item.installment?.current && item.installment.total ? <span className="font-medium">{item.installment.current}/{item.installment.total}</span> : item.installment?.label || "—"}</td><td className="whitespace-nowrap">{item.paymentUntil === "Sempre" ? "Sempre" : item.paymentUntil ? new Date(`${item.paymentUntil.slice(0, 7)}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" }) : "—"}</td><td className="text-right font-semibold">{formatCurrency(item.amount)}</td><td><div className="flex justify-end gap-1"><button className="icon-button" onClick={() => setEditing(item)} aria-label={`Editar ${item.description}`}><Pencil size={17} /></button><button className="icon-button text-red-600" onClick={() => { if (confirm(`Excluir “${item.description}”?`)) deleteTransaction(item.id); }} aria-label={`Excluir ${item.description}`}><Trash2 size={17} /></button></div></td></tr>)}</tbody></table>{!items.length && <div className="p-12 text-center text-slate-500"><CheckCircle2 className="mx-auto mb-3 text-emerald-500" />Nenhum registro nesta lista.</div>}</div></section>
      {editing && <Modal title={editing === "new" ? "Nova parcela" : "Editar parcela"} onClose={() => setEditing(undefined)}><TransactionEditor area={editingArea} profile={workbook!.profile} transaction={editing === "new" ? undefined : editing} onCancel={() => setEditing(undefined)} onSave={(value) => { if ("id" in value) updateTransaction(value); else addTransaction(value); setEditing(undefined); }} /></Modal>}
    </div>
  );
}
