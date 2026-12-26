import type { InvoiceParser, InvoiceTransaction, ParsedInvoice, PdfDocumentText } from "../../../types/finance";
import { createId } from "../../../utils/text";
import { sheetNameForCompetence } from "../../../utils/dates";
import { competenceFromDueDate, parseDueDate, parseInstallmentText, parseStatementDate } from "../common";
import { parseBrazilianMoney } from "../../../utils/money";

const CITY_SUFFIXES = [
  /\s+GUARAREMA$/i,
  /\s+SAO JOSE DOS$/i,
  /\s+SAO PAULO$/i,
  /\s+BARUERI$/i,
];

export const bradescoParser: InvoiceParser = {
  id: "bradesco",
  name: "Bradesco Cartões",
  canParse(text: string) {
    return /Fatura\s+Mensal/i.test(text) && /Bradesco/i.test(text) && /Hist[oó]rico de Lan[çc]amentos/i.test(text);
  },
  parse(fileName: string, document: PdfDocumentText): ParsedInvoice {
    const dueDate = parseDueDate(document.text);
    const competence = competenceFromDueDate(dueDate);
    const transactions: InvoiceTransaction[] = [];
    let cardLast4 = "";
    for (const originalLine of document.lines.filter((line) => line.page >= 2)) {
      const line = originalLine.text;
      const cardMatch = line.match(/Cart[aã]o\s+\d+\s+X+\s+X+\s+(\d{4})/i);
      if (cardMatch) cardLast4 = cardMatch[1];
      const rowMatch = line.match(/^(\d{2}\/\d{2})\s+(.+)$/);
      if (!rowMatch) continue;
      const moneyMatch = rowMatch[2].match(/([\d.]+,\d{2})(-?)/);
      if (!moneyMatch || moneyMatch[2] === "-" || /PAG\s+BOLETO/i.test(line)) continue;
      let description = rowMatch[2].slice(0, moneyMatch.index).trim();
      const installment = parseInstallmentText(description);
      description = description.replace(/\b\d{2}\/\d{2}\b/, "").replace(/\s+/g, " ").trim();
      for (const suffix of CITY_SUFFIXES) description = description.replace(suffix, "").trim();
      transactions.push({
        id: createId("invoice"),
        date: parseStatementDate(rowMatch[1], dueDate),
        description,
        amount: parseBrazilianMoney(moneyMatch[1]),
        card: "Bradesco",
        sourceCardLast4: cardLast4 || undefined,
        installment,
        selected: true,
        possibleDuplicate: false,
        destination: installment ? "active-installment" : "monthly",
        targetSheetName: sheetNameForCompetence(competence),
      });
    }
    if (!transactions.length) throw new Error("Nenhum lançamento foi encontrado na fatura Bradesco.");
    return {
      parserId: this.id,
      parserName: this.name,
      fileName,
      dueDate,
      statementCompetence: competence,
      declaredPurchasesTotal: transactions.reduce((sum, item) => sum + item.amount, 0),
      transactions,
      warnings: [],
    };
  },
};
