import type { InvoiceParser, InvoiceTransaction, ParsedInvoice, PdfDocumentText } from "../../../types/finance";
import { sheetNameForCompetence } from "../../../utils/dates";
import { parseBrazilianMoney, roundMoney } from "../../../utils/money";
import { createId } from "../../../utils/text";
import { amountAtEnd, competenceFromDueDate, parseDueDate, parseInstallmentText, parseStatementDate } from "../common";

function declaredConsumption(text: string): number | undefined {
  const match = text.match(/Consumos de\s+\d{2}\/\d{2}\s+a\s+\d{2}\/\d{2}\s+R\$\s*([\d.]+,\d{2})/i);
  return match ? parseBrazilianMoney(match[1]) : undefined;
}

export const mercadoPagoParser: InvoiceParser = {
  id: "mercado-pago",
  name: "Mercado Pago",
  canParse(text: string) {
    return /Mercado\s+Pago/i.test(text) && /Detalhes\s+de\s+consumo/i.test(text) && /Cart[aã]o\s+Visa/i.test(text);
  },
  parse(fileName: string, document: PdfDocumentText): ParsedInvoice {
    const dueDate = parseDueDate(document.text);
    const competence = competenceFromDueDate(dueDate);
    const transactions: InvoiceTransaction[] = [];
    let cardLast4 = "";
    for (const line of document.lines.filter((item) => item.page >= 2 && item.page <= 6)) {
      const cardMatch = line.text.match(/Cart[aã]o\s+Visa\s+\[\*+(\d{4})\]/i);
      if (cardMatch) {
        cardLast4 = cardMatch[1];
        continue;
      }
      if (!cardLast4) continue;
      const rowMatch = line.text.match(/^(\d{2}\/\d{2})\s+(.+)$/);
      if (!rowMatch) continue;
      const money = amountAtEnd(line.text);
      if (!money || money.negative) continue;
      let description = rowMatch[2]
        .replace(/(?:R\$\s*)?[\d.]+,\d{2}\s*$/, "")
        .trim();
      const installment = parseInstallmentText(description);
      description = description.replace(/Parcela\s+\d{1,2}\s+de\s+\d{1,2}/i, "").replace(/\s+/g, " ").trim();
      transactions.push({
        id: createId("invoice"),
        date: parseStatementDate(rowMatch[1], dueDate),
        description,
        amount: money.amount,
        card: "Mercado Pago",
        sourceCardLast4: cardLast4,
        installment,
        selected: true,
        possibleDuplicate: false,
        destination: installment ? "active-installment" : "monthly",
        targetSheetName: sheetNameForCompetence(competence),
      });
    }
    if (!transactions.length) throw new Error("Nenhum lançamento foi encontrado na fatura Mercado Pago.");
    const declaredPurchasesTotal = declaredConsumption(document.text);
    const parsedTotal = roundMoney(transactions.reduce((sum, item) => sum + item.amount, 0));
    const warnings: string[] = [];
    if (declaredPurchasesTotal != null && Math.abs(declaredPurchasesTotal - parsedTotal) > 0.01) {
      warnings.push(`O total extraído (${parsedTotal.toFixed(2)}) difere do total de consumos (${declaredPurchasesTotal.toFixed(2)}).`);
    }
    return {
      parserId: this.id,
      parserName: this.name,
      fileName,
      dueDate,
      statementCompetence: competence,
      declaredPurchasesTotal,
      transactions,
      warnings,
    };
  },
};
