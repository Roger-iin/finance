import type { ParsedInvoice } from "../../types/finance";
import { extractPdfText } from "./pdfText";
import { bradescoParser } from "./parsers/bradesco";
import { mercadoPagoParser } from "./parsers/mercadoPago";

export const invoiceParsers = [bradescoParser, mercadoPagoParser];

export async function parseInvoiceFile(file: File | { name: string; arrayBuffer(): Promise<ArrayBuffer> }): Promise<ParsedInvoice> {
  if (!file.name.toLowerCase().endsWith(".pdf")) throw new Error("Envie uma fatura em PDF.");
  const document = await extractPdfText(await file.arrayBuffer());
  const parser = invoiceParsers.find((candidate) => candidate.canParse(document.text));
  if (!parser) throw new Error("Não foi possível identificar este modelo de fatura.");
  return parser.parse(file.name, document);
}
