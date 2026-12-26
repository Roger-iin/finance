import { useMemo, useState, type FormEvent } from "react";
import type { Transaction, TransactionArea, WorkbookProfile } from "../types/finance";

export function TransactionEditor({
  area,
  profile,
  transaction,
  onSave,
  onCancel,
}: {
  area: TransactionArea;
  profile: WorkbookProfile;
  transaction?: Transaction;
  onSave(value: Transaction | Omit<Transaction, "id">): void;
  onCancel(): void;
}) {
  const defaultCompetence = transaction?.competence ?? profile.currentCompetence ?? profile.monthlySheets[0]?.competence ?? "";
  const [description, setDescription] = useState(transaction?.description ?? "");
  const [who, setWho] = useState(transaction?.who ?? "");
  const [card, setCard] = useState(transaction?.card ?? profile.cards[0] ?? "");
  const [amount, setAmount] = useState(transaction?.amount?.toString() ?? "");
  const [date, setDate] = useState(transaction?.date ?? "");
  const [competence, setCompetence] = useState(defaultCompetence);
  const [current, setCurrent] = useState(transaction?.installment?.current?.toString() ?? "1");
  const [total, setTotal] = useState(transaction?.installment?.total?.toString() ?? "1");
  const label = transaction?.installment?.label ?? "";
  const recurringInitially = transaction?.paymentUntil?.toLowerCase() === "sempre";
  const [recurring, setRecurring] = useState(recurringInitially);
  const [endMonth, setEndMonth] = useState(transaction?.paymentUntil?.match(/^\d{4}-\d{2}/)?.[0] ?? "");
  const monthlySheets = useMemo(
    () => [...profile.monthlySheets].sort((a, b) => (b.competence ?? "").localeCompare(a.competence ?? "")),
    [profile.monthlySheets],
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const numericAmount = Number(amount.replace(",", "."));
    if (!description.trim() || !card.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;
    const base = {
      ...(transaction ?? {}),
      area,
      description: description.trim(),
      card: card.trim(),
      who: profile.model === 2 ? who.trim() : undefined,
      amount: numericAmount,
      formula: undefined,
      formulaComponents: undefined,
    } as Transaction;
    if (area === "monthly") {
      onSave({ ...base, date: date || undefined, competence, installment: undefined, paymentUntil: undefined });
      return;
    }
    const numericCurrent = Number(current);
    const numericTotal = Number(total);
    const installment = Number.isFinite(numericCurrent) && Number.isFinite(numericTotal)
      ? { current: numericCurrent, total: numericTotal, label: `${numericCurrent}/${numericTotal}` }
      : { label: label || "Anual" };
    onSave({
      ...base,
      installment,
      paymentUntil: recurring ? "Sempre" : endMonth ? `${endMonth}-01` : undefined,
      date: undefined,
      competence: undefined,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <label className="field-label">Descrição<input className="field-input" value={description} onChange={(event) => setDescription(event.target.value)} autoFocus required /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        {profile.model === 2 && <label className="field-label">Quem<input className="field-input" value={who} onChange={(e) => setWho(e.target.value)} /><span className="text-xs font-normal text-slate-500">Ex.: Pessoa A e Eu (R$ 10) ou Pessoa B (R$ 20) - Eu (R$ 30). Sem valores, a divisão é igual.</span></label>}
        <label className="field-label">{profile.model === 2 ? "Tipo" : "Cartão ou conta"}<input list="cards-list" className="field-input" value={card} onChange={(event) => setCard(event.target.value)} required /></label>
        <datalist id="cards-list">{profile.cards.map((item) => <option key={item} value={item} />)}</datalist>
        <label className="field-label">Valor<input className="field-input" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" required /></label>
      </div>
      {area === "monthly" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Data da compra<input type="date" className="field-input" value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label className="field-label">Competência<select className="field-input" value={competence} onChange={(event) => setCompetence(event.target.value)}>{monthlySheets.map((sheet) => <option key={sheet.name} value={sheet.competence}>{sheet.name}</option>)}</select></label>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="field-label">Parcela atual<input type="number" min="1" className="field-input" value={current} onChange={(event) => setCurrent(event.target.value)} /></label>
            <label className="field-label">Total de parcelas<input type="number" min="1" className="field-input" value={total} onChange={(event) => setTotal(event.target.value)} /></label>
          </div>
          <label className="flex items-center gap-3 rounded-2xl border border-slate-200 p-4 text-sm font-medium text-slate-700">
            <input type="checkbox" checked={recurring} onChange={(event) => setRecurring(event.target.checked)} className="size-4 accent-blue-600" />Cobrança recorrente sem mês final
          </label>
          {!recurring && <label className="field-label">Pagamento até<input type="month" className="field-input" value={endMonth} onChange={(event) => setEndMonth(event.target.value)} /></label>}
        </>
      )}
      <div className="flex justify-end gap-3 pt-2">
        <button type="button" onClick={onCancel} className="secondary-button">Cancelar</button>
        <button type="submit" className="primary-button">Salvar lançamento</button>
      </div>
    </form>
  );
}
