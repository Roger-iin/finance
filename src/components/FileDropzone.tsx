import { FileSpreadsheet, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";

export function FileDropzone({
  accept,
  label,
  description,
  onFile,
  compact = false,
}: {
  accept: string;
  label: string;
  description: string;
  onFile(file: File): void;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`group cursor-pointer rounded-3xl border-2 border-dashed transition ${dragging ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/40"} ${compact ? "p-6" : "p-10"}`}
      onClick={() => inputRef.current?.click()}
      onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onFile(file);
          event.currentTarget.value = "";
        }}
      />
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 grid size-14 place-items-center rounded-2xl bg-slate-950 text-white shadow-lg shadow-slate-950/15">
          {accept.includes("sheet") ? <FileSpreadsheet size={25} /> : <UploadCloud size={25} />}
        </div>
        <strong className="text-lg text-slate-950">{label}</strong>
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">{description}</p>
        <span className="mt-4 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Selecionar arquivo</span>
      </div>
    </div>
  );
}
