import { CheckCircle2, FileLock2, LoaderCircle, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { FileDropzone } from "../components/FileDropzone";
import { useApp } from "../store/AppContext";

export function UploadPage() {
  const { loadWorkbook } = useApp();
  const [model, setModel] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load(file: File) {
    setError("");
    setLoading(true);
    try {
      await loadWorkbook(file, model);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Não foi possível ler a planilha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-emerald-400 text-slate-950"><FileLock2 size={23} /></div>
          <div><div className="font-semibold">Meu controle financeiro</div><div className="text-sm text-slate-400">Arquivo → memória → edição → download</div></div>
        </header>
        <div className="mt-16 grid items-center gap-12 lg:grid-cols-[1fr_0.9fr]">
          <section>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm text-emerald-300"><ShieldCheck size={16} />100% no seu navegador</span>
            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">Seu controle financeiro, sem editar células.</h1>
            <p className="mt-5 max-w-xl text-lg leading-8 text-slate-300">Carregue sua planilha atual para visualizar o histórico, revisar faturas e baixar o mesmo arquivo com as alterações aplicadas.</p>
            <ul className="mt-8 space-y-4 text-slate-300">
              {[
                "A estrutura, as fórmulas e os estilos originais são preservados.",
                "Nenhum dado é enviado para servidores ou serviços externos.",
                "Nada fica salvo ao fechar ou atualizar a página.",
              ].map((item) => <li key={item} className="flex gap-3"><CheckCircle2 className="mt-0.5 shrink-0 text-emerald-400" size={20} />{item}</li>)}
            </ul>
          </section>
          <section className="rounded-[2rem] bg-slate-100 p-3 text-slate-900 shadow-2xl shadow-blue-950/30 sm:p-5">
            <label className="mb-4 block px-2 text-sm font-semibold">Modelo de planilha
              <select className="field-input mt-2" disabled={loading} value={model}
                onChange={(event) => { setModel(event.target.value === "2" ? 2 : 1); setError(""); }}>
                <option value="1">Planilha 1 — Meses e aba Parcelas</option>
                <option value="2">Planilha 2 — Tipo, O que, Quanto e Quem</option>
              </select>
            </label>
            {loading ? (
              <div className="grid min-h-80 place-items-center rounded-3xl bg-white text-center"><div><LoaderCircle className="mx-auto animate-spin text-blue-600" size={34} /><div className="mt-4 font-semibold">Lendo sua planilha…</div><p className="mt-1 text-sm text-slate-500">Os dados permanecem neste dispositivo.</p></div></div>
            ) : (
              <FileDropzone accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" label="Carregar meu controle financeiro" description="Selecione o arquivo .xlsx usado atualmente." onFile={(file) => void load(file)} />
            )}
            {error && <div className="mx-2 mt-3 rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</div>}
          </section>
        </div>
      </div>
    </main>
  );
}
