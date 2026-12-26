import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { PdfDocumentText, PdfLine, PdfTextItem } from "../../types/finance";

interface RawTextItem {
  str: string;
  transform: number[];
  width: number;
}

function isTextItem(item: unknown): item is RawTextItem {
  return typeof item === "object" && item !== null && "str" in item && "transform" in item;
}

function makeLine(page: number, y: number, items: PdfTextItem[]): PdfLine {
  const sorted = [...items].sort((a, b) => a.x - b.x);
  let text = "";
  let previousEnd = 0;
  for (const item of sorted) {
    const gap = item.x - previousEnd;
    if (text && gap > 1.5) text += " ";
    text += item.text;
    previousEnd = item.x + item.width;
  }
  return { page, y, items: sorted, text: text.replace(/\s+/g, " ").trim() };
}

export async function extractPdfText(data: ArrayBuffer): Promise<PdfDocumentText> {
  const { GlobalWorkerOptions, getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined") GlobalWorkerOptions.workerSrc = workerUrl;
  const loadingTask = getDocument({ data: new Uint8Array(data), useSystemFonts: true });
  const pdf = await loadingTask.promise;
  const lines: PdfLine[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const groups: { y: number; items: PdfTextItem[] }[] = [];
    for (const rawItem of content.items as unknown[]) {
      if (!isTextItem(rawItem) || !rawItem.str.trim()) continue;
      const item: PdfTextItem = {
        text: rawItem.str,
        x: rawItem.transform[4],
        y: rawItem.transform[5],
        width: rawItem.width,
      };
      let group = groups.find((candidate) => Math.abs(candidate.y - item.y) <= 1.8);
      if (!group) {
        group = { y: item.y, items: [] };
        groups.push(group);
      }
      group.items.push(item);
    }
    groups
      .sort((a, b) => b.y - a.y)
      .forEach((group) => lines.push(makeLine(pageNumber, group.y, group.items)));
  }
  const text = lines.map((line) => line.text).join("\n");
  return { text, lines, pageCount: pdf.numPages };
}
