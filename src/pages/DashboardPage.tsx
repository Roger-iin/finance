import { CalendarDays, CreditCard, History, ReceiptText, ShieldCheck, WalletCards } from "lucide-react";
import { useMemo } from "react";
import { useApp } from "../store/AppContext";
import { competenceLabel, subtractMonths } from "../utils/dates";
import { formatCurrency } from "../utils/money";

export function DashboardPage() {
  const { workbook, transactions } = useApp();
  const profile = workbook!.profile;
  const current = profile.currentCompetence;
  const metrics = useMemo(() => {
    const monthly = transactions.filter((item) => item.area === "monthly" && item.competence === current);
    const active = transactions.filter((item) => item.area === "active-installment");
    const atSight = monthly.reduce((sum, item) => sum + item.amount, 0);
    const installments = active.reduce((sum, item) => sum + item.amount, 0);
    const byCard = new Map<string, number>();
    for (const item of [...monthly, ...active]) byCard.set(item.card, (byCard.get(item.card) ?? 0) + item.amount);
    return { monthly, active, atSight, installments, total: atSight + installments, byCard };
  }, [transactions, current]);

  const history = useMemo(() => {
    const competences = profile.monthlySheets.map((sheet) => sheet.competence).filter((value): value is string => Boolean(value)).sort();
    const totals = new Map(competences.map((value) => [value, 0]));
    for (const item of transactions.filter((entry) => entry.area === "monthly" && entry.competence)) {
      totals.set(item.competence!, (totals.get(item.competence!) ?? 0) + item.amount);
    }
    for (const item of transactions.filter((entry) => entry.area === "paid-installment")) {
      if (!item.paymentUntil?.match(/^\d{4}-\d{2}/) || !item.installment?.total) continue;
      const end = item.paymentUntil.slice(0, 7);
      const start = subtractMonths(end, item.installment.total - 1);
      for (const competence of competences) if (competence >= start && competence <= end) totals.set(competence, (totals.get(competence) ?? 0) + item.amount);
    }
    if (current) totals.set(current, (totals.get(current) ?? 0) + metrics.installments);
    return [...totals.entries()].map(([competence, value]) => ({ competence, value }));
  }, [metrics.installments, profile.monthlySheets, transactions, current]);
  const maxHistory = Math.max(...history.map((item) => item.value), 1);
  const maxCard = Math.max(...metrics.byCard.values(), 1);

  const dated = transactions.map((item) => item.date).filter((value): value is string => Boolean(value)).sort();
  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Visão geral</p><h1 className="page-title">{competenceLabel(current)}</h1></div>
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-4 py-2 text-sm font-medium text-emerald-700"><ShieldCheck size={17} />Processamento local</div>
      </div>
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={WalletCards} label="Gasto do mês" value={formatCurrency(metrics.total)} accent="blue" />
        {profile.model === 2 ? <>
          <Metric icon={ReceiptText} label="Lançamentos" value={String(metrics.monthly.length)} />
          <Metric icon={CreditCard} label="Tipos de pagamento" value={String(metrics.byCard.size)} />
        </> : <>
        <Metric icon={ReceiptText} label="À vista" value={formatCurrency(metrics.atSight)} detail={`${metrics.monthly.length} lançamentos`} />
        <Metric icon={CreditCard} label="Parcelas ativas" value={formatCurrency(metrics.installments)} detail={`${metrics.active.length} compromissos`} />
        </>}
        <Metric icon={History} label="Período carregado" value={`${profile.monthlySheets.length} meses`} detail={dated.length ? `${new Date(`${dated[0]}T12:00:00`).toLocaleDateString("pt-BR")} a ${new Date(`${dated.at(-1)}T12:00:00`).toLocaleDateString("pt-BR")}` : "Sem datas"} />
      </section>
      <section className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="panel min-w-0">
          <div className="panel-heading"><div><p className="eyebrow">Evolução</p><h2 className="section-title">Histórico mensal</h2></div><CalendarDays className="text-slate-400" size={21} /></div>
          <div className="mt-7 flex h-64 min-w-0 items-end gap-3 overflow-x-auto pb-1">
            {history.map((item) => (
              <div key={item.competence} className="flex min-w-16 flex-1 flex-col items-center gap-2">
                <div className="text-xs font-medium text-slate-500">{formatCurrency(item.value).replace("R$ ", "")}</div>
                <div className="flex h-44 w-full items-end rounded-xl bg-slate-100 p-1">
                  <div className={`w-full rounded-lg ${item.competence === current ? "bg-blue-600" : "bg-slate-300"}`} style={{ height: `${Math.max(5, item.value / maxHistory * 100)}%` }} />
                </div>
                <div className="text-xs font-medium text-slate-600">{item.competence.slice(5)}/{item.competence.slice(2, 4)}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel min-w-0">
          <div className="panel-heading"><div><p className="eyebrow">Distribuição</p><h2 className="section-title">{profile.model === 2 ? "Por tipo" : "Por cartão ou conta"}</h2></div><CreditCard className="text-slate-400" size={21} /></div>
          <div className="mt-6 space-y-5">
            {[...metrics.byCard.entries()].sort((a, b) => b[1] - a[1]).map(([card, value]) => (
              <div key={card}>
                <div className="mb-2 flex items-center justify-between gap-4 text-sm"><span className="font-medium text-slate-700">{card}</span><span className="text-slate-500">{formatCurrency(value)}</span></div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-400" style={{ width: `${value / maxCard * 100}%` }} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function Metric({ icon: Icon, label, value, detail, accent }: { icon: typeof WalletCards; label: string; value: string; detail?: string; accent?: "blue" }) {
  return <div className={`metric-card ${accent ? "bg-slate-950 text-white" : "bg-white"}`}><div className={`grid size-10 place-items-center rounded-xl ${accent ? "bg-blue-500" : "bg-slate-100 text-slate-700"}`}><Icon size={20} /></div><div className={`mt-5 text-sm ${accent ? "text-slate-300" : "text-slate-500"}`}>{label}</div><div className="mt-1 text-2xl font-semibold tracking-tight">{value}</div>{detail && <div className={`mt-2 text-xs ${accent ? "text-slate-400" : "text-slate-400"}`}>{detail}</div>}</div>;
}
