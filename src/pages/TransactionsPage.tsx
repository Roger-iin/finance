import { ArrowUpDown, CalendarPlus, Check, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { personSummary } from "../features/transactions/people";
import { Modal } from "../components/Modal";
import { TransactionEditor } from "../components/TransactionEditor";
import { useApp } from "../store/AppContext";
import type { Transaction } from "../types/finance";
import { addMonths, competenceLabel } from "../utils/dates";
import { formatCurrency } from "../utils/money";
import { normalizeText } from "../utils/text";

export function TransactionsPage() {
  const { workbook, transactions, addTransaction, updateTransaction, deleteTransaction, createMonthlySheet } = useApp();
  const profile = workbook!.profile;
  const [search, setSearch] = useState("");
  const [card, setCard] = useState("");
  const [competence, setCompetence] = useState(profile.model === 2 ? profile.currentCompetence ?? "" : "");
  const [sort, setSort] = useState("date-desc");
  const [editing, setEditing] = useState<Transaction | "new">();
  const [creatingMonth, setCreatingMonth] = useState(false);
  const [newCompetence, setNewCompetence] = useState(() => addMonths(profile.currentCompetence ?? new Date().toISOString().slice(0, 7), 1));
  const [monthMessage, setMonthMessage] = useState("");
  const competenceSheets = useMemo(
    () => [...profile.monthlySheets].sort((a, b) => (b.competence ?? "").localeCompare(a.competence ?? "")),
    [profile.monthlySheets],
  );
  const monthly = useMemo(() => {
    const filtered = transactions.filter((item) => item.area === "monthly")
      .filter((item) => !search || normalizeText(`${item.description} ${item.card} ${item.who ?? ""}`).includes(normalizeText(search)))
      .filter((item) => !card || item.card === card)
      .filter((item) => !competence || item.competence === competence);
    return [...filtered].sort((a, b) => {
      if (sort === "value-desc") return b.amount - a.amount;
      if (sort === "description") return a.description.localeCompare(b.description, "pt-BR");
      return `${b.date ?? ""}${b.competence ?? ""}`.localeCompare(`${a.date ?? ""}${a.competence ?? ""}`);
    });
  }, [transactions, search, card, competence, sort]);

  const summary = useMemo(() => personSummary(transactions.filter(item =>
    item.area === "monthly" && item.competence === competence
  )), [transactions, competence]);

  function openMonthCreator() {
    setNewCompetence(addMonths(profile.currentCompetence ?? new Date().toISOString().slice(0, 7), 1));
    setCreatingMonth(true);
  }

  function submitMonth(event: FormEvent) {
    event.preventDefault();
    const result = createMonthlySheet(newCompetence);
    setMonthMessage(result.created
      ? `${result.sheetName} será incluída na próxima planilha exportada.`
      : `${result.sheetName} já está disponível.`);
    setCreatingMonth(false);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Histórico</p><h1 className="page-title">{profile.model === 2 ? "Lançamentos do mês" : "Lançamentos à vista"}</h1><p className="page-description">Dados das colunas {profile.model === 2 ? "B:F" : "A:D"} das abas mensais.</p></div>
        <div className="flex flex-wrap gap-3"><button className="secondary-button" onClick={openMonthCreator}><CalendarPlus size={18} />Criar novo mês</button><button className="primary-button" onClick={() => setEditing("new")}><Plus size={18} />Novo lançamento</button></div>
      </div>
      {monthMessage && <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><Check className="mt-0.5 shrink-0" size={18} />{monthMessage}</div>}
      <section className="panel min-w-0 overflow-hidden p-0">
        <div className="border-b border-slate-200 px-4 pt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Competência — abas do Excel</div>
          <div className="overflow-x-auto pb-3" aria-label="Filtrar por competência">
            <div className="inline-flex min-w-max gap-1 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                className={`tab-button ${!competence ? "tab-button-active" : ""}`}
                onClick={() => setCompetence("")}
                aria-pressed={!competence}
              >
                Todas
              </button>
              {competenceSheets.map((sheet) => (
                <button
                  key={sheet.name}
                  type="button"
                  className={`tab-button ${competence === sheet.competence ? "tab-button-active" : ""}`}
                  onClick={() => setCompetence(sheet.competence ?? "")}
                  aria-pressed={competence === sheet.competence}
                >
                  {sheet.name}
                </button>
              ))}
            </div>
          </div>
        </div>
        {profile.model === 2 && competence && (
          <section className="border-b border-slate-200 bg-slate-50 p-4">
            <h2 className="mb-2 text-sm font-semibold">Gastos por pessoa no mês</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              {summary.people.map(person => <div key={person.name} className="rounded-xl border border-slate-200 bg-white p-3">
                <div className="break-words text-xs font-semibold uppercase text-slate-500">{person.name}</div>
                <div className="mt-1 font-semibold">{formatCurrency(person.cents / 100)}</div>
              </div>)}
            </div>
            {!summary.people.length && <p className="text-sm text-slate-500">Preencha Quem para ver os totais.</p>}
            {summary.differences > 0 && <p className="mt-2 text-sm text-amber-800">Confira o campo Quem. Em {summary.differences} lançamento(s), a soma das partes difere do valor da compra. Mantivemos os valores informados.</p>}
          </section>
        )}
        <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-[minmax(0,1fr)_180px_180px]">
          <label className="relative"><Search className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="field-input pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={profile.model === 2 ? "Buscar descrição, tipo ou quem" : "Buscar descrição ou cartão"} /></label>
          <select className="field-input" value={card} onChange={(e) => setCard(e.target.value)}><option value="">{profile.model === 2 ? "Todos os tipos" : "Todos os cartões"}</option>{profile.cards.map((item) => <option key={item}>{item}</option>)}</select>
          <label className="relative"><ArrowUpDown className="pointer-events-none absolute left-3 top-3 text-slate-400" size={17} /><select className="field-input pl-10" value={sort} onChange={(e) => setSort(e.target.value)}><option value="date-desc">Mais recentes</option><option value="value-desc">Maior valor</option><option value="description">Descrição</option></select></label>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Data</th><th>Descrição</th><th>{profile.model === 2 ? "Tipo" : "Cartão"}</th>{profile.model === 2 && <th>Quem</th>}<th>Competência</th><th className="text-right">Valor</th><th aria-label="Ações" /></tr></thead>
            <tbody>{monthly.map((item) => <tr key={item.id}><td className="whitespace-nowrap">{item.date ? new Date(`${item.date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td><td><div className="font-medium text-slate-900">{item.description}</div>{item.formula && <div className="mt-1 text-xs text-amber-600">Valor agregado por fórmula</div>}</td><td><span className="badge">{item.card}</span></td>{profile.model === 2 && <td>{item.who}</td>}<td className="whitespace-nowrap">{competenceLabel(item.competence).replace(" de ", "/")}</td><td className="whitespace-nowrap text-right font-semibold">{formatCurrency(item.amount)}</td><td><div className="flex justify-end gap-1"><button className="icon-button" onClick={() => setEditing(item)} aria-label={`Editar ${item.description}`}><Pencil size={17} /></button><button className="icon-button text-red-600" onClick={() => { if (confirm(`Excluir “${item.description}”?`)) deleteTransaction(item.id); }} aria-label={`Excluir ${item.description}`}><Trash2 size={17} /></button></div></td></tr>)}</tbody>
          </table>
          {!monthly.length && <div className="p-12 text-center text-slate-500">Nenhum lançamento corresponde aos filtros.</div>}
        </div>
      </section>
      {editing && <Modal title={editing === "new" ? "Novo lançamento" : "Editar lançamento"} onClose={() => setEditing(undefined)}><TransactionEditor area="monthly" profile={profile.model === 2 && competence ? { ...profile, currentCompetence: competence } : profile} transaction={editing === "new" ? undefined : editing} onCancel={() => setEditing(undefined)} onSave={(value) => { if ("id" in value) updateTransaction(value); else addTransaction(value); setEditing(undefined); }} /></Modal>}
      {creatingMonth && <Modal title="Criar novo mês" onClose={() => setCreatingMonth(false)}><form onSubmit={submitMonth} className="space-y-5"><div><label className="field-label">Competência<input type="month" className="field-input" value={newCompetence} onChange={(event) => setNewCompetence(event.target.value)} required /></label><p className="mt-2 text-sm leading-6 text-slate-500">A nova aba copiará a estrutura, os estilos e as fórmulas do modelo mensal mais recente, sem copiar os lançamentos.</p></div><div className="flex justify-end gap-3"><button type="button" className="secondary-button" onClick={() => setCreatingMonth(false)}>Cancelar</button><button type="submit" className="primary-button"><CalendarPlus size={18} />Criar mês</button></div></form></Modal>}
    </div>
  );
}
