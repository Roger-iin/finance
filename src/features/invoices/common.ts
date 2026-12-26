import type { InstallmentInfo } from "../../types/finance";
import { dateFromDayMonth } from "../../utils/dates";
import { parseBrazilianMoney } from "../../utils/money";

export function parseDueDate(text: string): string {
  const match = text.match(/(?:Vencimento|Vence em)\s*:?[\s\S]{0,180}?(\d{2})\/(\d{2})\/(\d{4})/i);
  if (!match) throw new Error("Não foi possível identificar o vencimento da fatura.");
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function parseStatementDate(value: string, dueDate: string): string {
  const match = value.match(/^(\d{2})\/(\d{2})$/);
  if (!match) throw new Error(`Data inválida na fatura: ${value}`);
  return dateFromDayMonth(Number(match[1]), Number(match[2]), dueDate);
}

export function parseInstallmentText(value: string): InstallmentInfo | undefined {
  const mercadoPago = value.match(/Parcela\s+(\d{1,2})\s+de\s+(\d{1,2})/i);
  if (mercadoPago) {
    return { current: Number(mercadoPago[1]), total: Number(mercadoPago[2]), label: `${mercadoPago[1]}/${mercadoPago[2]}` };
  }
  const bradesco = value.match(/\b(\d{2})\/(\d{2})\b/);
  if (bradesco) {
    return { current: Number(bradesco[1]), total: Number(bradesco[2]), label: `${bradesco[1]}/${bradesco[2]}` };
  }
  return undefined;
}

export function amountAtEnd(value: string): { amount: number; negative: boolean } | undefined {
  const match = value.match(/(?:R\$\s*)?([\d.]+,\d{2})(-?)\s*$/);
  if (!match) return undefined;
  return { amount: parseBrazilianMoney(match[1]), negative: match[2] === "-" };
}

export function competenceFromDueDate(dueDate: string): string {
  return dueDate.slice(0, 7);
}
