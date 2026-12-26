import type { InvoiceTransaction, Transaction } from "../../types/finance";
import { normalizeText, textSimilarity } from "../../utils/text";

export interface DuplicateMatch {
  duplicate: boolean;
  reason?: string;
  matched?: Transaction;
}

function sameMoney(a: number, b: number): boolean {
  return Math.abs(a - b) <= 0.01;
}

export function findDuplicate(candidate: InvoiceTransaction, existing: Transaction[]): DuplicateMatch {
  const exact = existing.find((item) => {
    if (!sameMoney(candidate.amount, item.amount) || normalizeText(candidate.card) !== normalizeText(item.card)) return false;
    if (candidate.installment && item.installment) {
      return candidate.installment.current === item.installment.current
        && candidate.installment.total === item.installment.total
        && textSimilarity(candidate.description, item.description) >= 0.25;
    }
    return candidate.date === item.date;
  });
  if (exact) return { duplicate: true, reason: "Mesma data, valor e cartão já aparecem na planilha.", matched: exact };

  const aggregated = existing.find((item) =>
    normalizeText(item.card) === normalizeText(candidate.card)
    && item.formulaComponents?.some((value) => sameMoney(value, candidate.amount))
    && textSimilarity(candidate.description, item.description) >= 0.25,
  );
  if (aggregated) return { duplicate: true, reason: "O valor pode estar dentro de um lançamento agregado por fórmula.", matched: aggregated };

  const installment = existing.find((item) =>
    item.area !== "monthly"
    && sameMoney(candidate.amount, item.amount)
    && normalizeText(candidate.card) === normalizeText(item.card)
    && textSimilarity(candidate.description, item.description) >= 0.25,
  );
  if (installment) return { duplicate: true, reason: "Parcela com valor, cartão e descrição semelhantes já existe.", matched: installment };
  return { duplicate: false };
}
