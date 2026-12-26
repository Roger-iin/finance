import { AlertTriangle, CalendarPlus, Check, FileCheck2, LoaderCircle, RotateCcw } from "lucide-react";
import { useState } from "react";
import { FileDropzone } from "../components/FileDropzone";
import { parseInvoiceFile } from "../features/invoices/registry";
import { findDuplicate } from "../features/transactions/duplicates";
import { suggestDescription } from "../features/transactions/suggestions";
import { useApp } from "../store/AppContext";
import type { InvoiceTransaction, ParsedInvoice, Transaction } from "../types/finance";
import { addMonths } from "../utils/dates";
import { formatCurrency } from "../utils/money";

export function InvoiceImportPage() {
  const { workbook, transactions, addTransactions, createMonthlySheet } = useApp();
  const second = workbook?.profile.model === 2;
  const [invoice, setInvoice] = useState<ParsedInvoice>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function load(file: File) {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const parsed = await parseInvoiceFile(file);
      parsed.transactions = parsed.transactions.map((item) => {
        if (second) item = { ...item, card: "CRÉDITO", destination: "monthly" };
        const suggestion = suggestDescription(item, transactions);
        const candidate = { ...item, description: suggestion.description, recognizedDescription: suggestion.recognized };
        const duplicate = findDuplicate(candidate, transactions);
        return { ...candidate, possibleDuplicate: duplicate.duplicate, duplicateReason: duplicate.reason, selected: !duplicate.duplicate };
      });
      setInvoice(parsed);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível interpretar a fatura.");
    } finally {
      setLoading(false);
    }
  }

  function update(id: string, patch: Partial<InvoiceTransaction>) {
    setInvoice((current) => current ? { ...current, transactions: current.transactions.map((item) => item.id === id ? { ...item, ...patch } : item) } : current);
  }

  function importSelected() {
    if (!invoice) return;
    const selected = invoice.transactions.filter((item) => item.selected);
    const month = createMonthlySheet(invoice.statementCompetence);
    const mapped: Omit<Transaction, "id">[] = selected.map((item) => {
      const active = item.destination === "active-installment";
      let paymentUntil: string | undefined;
      let installment = item.installment;
      if (active && installment?.current != null && installment.total != null) {
        paymentUntil = `${addMonths(invoice.statementCompetence, installment.total - installment.current)}-01`;
      } else if (active && !installment) {
        installment = { label: "Anual" };
        paymentUntil = "Sempre";
      }
      return {
        area: active ? "active-installment" : "monthly",
        description: second && installment?.current && installment.total
          ? `${item.description} ${installment.current}/${installment.total}`
          : item.description,
        amount: item.amount,
        card: item.card,
        date: active ? undefined : item.date,
        competence: active ? undefined : invoice.statementCompetence,
        installment,
        paymentUntil,
        importedFrom: invoice.parserName,
        sourceCardLast4: item.sourceCardLast4,
        recognizedDescription: item.recognizedDescription,
      };
    });
    addTransactions(mapped);
    const monthMessage = month.created ? ` A aba ${month.sheetName} também será criada.` : "";
    setSuccess(`${mapped.length} ${mapped.length === 1 ? "lançamento foi adicionado" : "lançamentos foram adicionados"}.${monthMessage} As alterações ainda precisam ser exportadas.`);
    setInvoice(undefined);
  }

  if (!invoice) return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div><p className="eyebrow">Leitura automática</p><h1 className="page-title">Importar fatura</h1><p className="page-description">Compatível com os modelos Bradesco e Mercado Pago analisados.</p></div>
      {success && <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800"><Check className="mt-0.5 shrink-0" size={19} />{success}</div>}
      {loading ? <div className="panel grid min-h-72 place-items-center text-center"><div><LoaderCircle className="mx-auto animate-spin text-blue-600" size={34} /><div className="mt-4 font-semibold">Lendo e conferindo a fatura…</div><p className="mt-1 text-sm text-slate-500">O PDF não sai deste dispositivo.</p></div></div> : <FileDropzone accept="application/pdf,.pdf" label="Selecionar uma fatura" description="O modelo é detectado automaticamente. Nada será importado antes da revisão." onFile={(file) => void load(file)} />}
      {error && <div className="rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm leading-6 text-slate-600"><strong className="text-slate-900">O que não entra:</strong> pagamentos, créditos, totais, juros, limites, opções de parcelamento da fatura e textos informativos.</div>
    </div>
  );

  const selectedCount = invoice.transactions.filter((item) => item.selected).length;
  const sheetMissing = !workbook!.profile.monthlySheets.some((sheet) => sheet.competence === invoice.statementCompetence);
  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">Revisão</p><h1 className="page-title">{invoice.parserName}</h1><p className="page-description">{invoice.transactions.length} lançamentos encontrados em {invoice.fileName}.</p></div><button onClick={() => setInvoice(undefined)} className="secondary-button"><RotateCcw size={17} />Escolher outro arquivo</button></div>
      {sheetMissing && <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800"><CalendarPlus className="mt-0.5 shrink-0" size={19} /><div><strong>A aba {invoice.transactions[0]?.targetSheetName} ainda não existe.</strong><div className="mt-1 text-blue-700">Ela será criada a partir do modelo mensal da planilha quando você importar os lançamentos selecionados.</div></div></div>}
      {invoice.warnings.map((warning) => <div key={warning} className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">{warning}</div>)}
      <section className="panel overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4"><div className="flex gap-2"><button className="secondary-button py-2" onClick={() => setInvoice((value) => value && ({ ...value, transactions: value.transactions.map((item) => ({ ...item, selected: true })) }))}>Selecionar todos</button><button className="secondary-button py-2" onClick={() => setInvoice((value) => value && ({ ...value, transactions: value.transactions.map((item) => ({ ...item, selected: false })) }))}>Desmarcar todos</button></div><div className="text-sm text-slate-500"><strong className="text-slate-950">{selectedCount}</strong> selecionados</div></div>
        <div className="overflow-x-auto"><table className="data-table min-w-[1180px]"><thead><tr><th className="w-12" /><th>Data</th><th className="min-w-72">Descrição</th><th>{second ? "Tipo" : "Cartão"}</th><th>Parcela</th><th>Destino</th><th className="text-right">Valor</th><th>Status</th></tr></thead><tbody>{invoice.transactions.map((item) => <tr key={item.id} className={item.possibleDuplicate ? "bg-amber-50/60" : ""}><td><input type="checkbox" className="size-4 accent-blue-600" checked={item.selected} onChange={(event) => update(item.id, { selected: event.target.checked })} /></td><td><input type="date" className="table-input w-36" value={item.date} onChange={(event) => update(item.id, { date: event.target.value })} /></td><td><input className="table-input w-full" value={item.description} onChange={(event) => update(item.id, { description: event.target.value })} />{item.recognizedDescription && <div className="mt-1 text-xs text-blue-600">Descrição reconhecida pelo histórico</div>}</td><td><input className="table-input w-36" value={item.card} onChange={(event) => update(item.id, { card: event.target.value })} />{item.sourceCardLast4 && <div className="mt-1 text-xs text-slate-400">final {item.sourceCardLast4}</div>}</td><td>{item.installment ? <div className="flex items-center gap-1"><input type="number" min="1" className="table-input w-16" value={item.installment.current ?? ""} onChange={(event) => update(item.id, { installment: { ...item.installment!, current: Number(event.target.value), label: item.installment!.label } })} /><span>/</span><input type="number" min="1" className="table-input w-16" value={item.installment.total ?? ""} onChange={(event) => update(item.id, { installment: { ...item.installment!, total: Number(event.target.value), label: item.installment!.label } })} /></div> : "—"}</td><td><select disabled={second} className="table-input w-40" value={item.destination} onChange={(event) => update(item.id, { destination: event.target.value as InvoiceTransaction["destination"] })}><option value="monthly">{second ? "Aba mensal" : "À vista"}</option><option value="active-installment">Parcelas</option></select></td><td><input inputMode="decimal" className="table-input w-28 text-right font-semibold" value={item.amount} onChange={(event) => update(item.id, { amount: Number(event.target.value.replace(",", ".")) })} /></td><td>{item.possibleDuplicate ? <span className="inline-flex max-w-56 items-start gap-1.5 text-xs font-medium text-amber-700" title={item.duplicateReason}><AlertTriangle className="mt-0.5 shrink-0" size={15} />Possível lançamento duplicado</span> : <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700"><FileCheck2 size={15} />Pronto</span>}</td></tr>)}</tbody></table></div>
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 bg-white p-4"><div><div className="text-sm text-slate-500">Total selecionado</div><div className="text-xl font-semibold">{formatCurrency(invoice.transactions.filter((item) => item.selected).reduce((sum, item) => sum + item.amount, 0))}</div></div><button disabled={!selectedCount} onClick={importSelected} className="primary-button disabled:cursor-not-allowed disabled:opacity-40"><Check size={18} />Importar selecionados</button></div>
      </section>
    </div>
  );
}
