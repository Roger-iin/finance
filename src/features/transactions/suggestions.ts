import type { InvoiceTransaction, Transaction } from "../../types/finance";
import { textSimilarity } from "../../utils/text";

export function suggestDescription(candidate: InvoiceTransaction, history: Transaction[]): { description: string; recognized: boolean } {
  const best = history
    .map((item) => ({ item, score: textSimilarity(candidate.description, item.description) }))
    .sort((a, b) => b.score - a.score)[0];
  if (!best || best.score < 0.55) return { description: candidate.description, recognized: false };
  return { description: best.item.description, recognized: true };
}
