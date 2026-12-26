import {
  ChartNoAxesCombined,
  CreditCard,
  Download,
  FileUp,
  LayoutDashboard,
  LogOut,
  ReceiptText,
  ShieldCheck,
} from "lucide-react";
import type { ReactNode } from "react";
import { useApp } from "../store/AppContext";

export type ViewName = "dashboard" | "transactions" | "installments" | "invoice";

const navigation: { id: ViewName; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Visão geral", icon: LayoutDashboard },
  { id: "transactions", label: "Lançamentos", icon: ReceiptText },
  { id: "installments", label: "Parcelas", icon: CreditCard },
  { id: "invoice", label: "Importar fatura", icon: FileUp },
];

export function AppShell({ view, onView, children }: { view: ViewName; onView(view: ViewName): void; children: ReactNode }) {
  const { workbook, dirtyCount, downloadWorkbook, reset } = useApp();
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-slate-950 px-4 py-6 text-white lg:flex">
        <div className="flex items-center gap-3 px-3">
          <div className="grid size-10 place-items-center rounded-xl bg-emerald-400 text-slate-950"><ChartNoAxesCombined size={22} /></div>
          <div><div className="font-semibold">Meu controle</div><div className="text-xs text-slate-400">Dados locais</div></div>
        </div>
        <nav className="mt-9 space-y-1">
          {navigation.filter((item) => workbook?.profile.model !== 2 || item.id !== "installments").map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} onClick={() => onView(item.id)} className={`nav-item ${view === item.id ? "nav-item-active" : ""}`}>
                <Icon size={19} />{item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4 text-sm text-slate-300">
            <div className="flex items-center gap-2 font-medium text-white"><ShieldCheck size={17} className="text-emerald-400" />Privado por padrão</div>
            <p className="mt-2 text-xs leading-5 text-slate-400">Nenhum arquivo ou valor sai deste navegador.</p>
          </div>
          <button onClick={reset} className="nav-item text-slate-400"><LogOut size={18} />Trocar planilha</button>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-64">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-950">{workbook?.profile.fileName}</div>
              <div className={`mt-0.5 text-xs ${dirtyCount ? "text-amber-600" : "text-slate-500"}`}>
                {dirtyCount ? `${dirtyCount} ${dirtyCount === 1 ? "alteração ainda não exportada" : "alterações ainda não exportadas"}` : "Planilha carregada"}
              </div>
            </div>
            <button onClick={() => void downloadWorkbook()} className="primary-button shrink-0"><Download size={18} /> <span className="hidden sm:inline">Baixar planilha atualizada</span><span className="sm:hidden">Baixar</span></button>
          </div>
          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {navigation.filter((item) => workbook?.profile.model !== 2 || item.id !== "installments").map((item) => {
              const Icon = item.icon;
              return <button key={item.id} onClick={() => onView(item.id)} className={`mobile-nav ${view === item.id ? "mobile-nav-active" : ""}`}><Icon size={17} />{item.label}</button>;
            })}
          </nav>
        </header>
        <main className="min-w-0 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
