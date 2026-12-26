import * as XLSX from "xlsx";
import type { ParsedWorkbook, SheetProfile, Transaction, WorkbookProfile } from "../../types/finance";
import { dateToIso, parseSheetCompetence } from "../../utils/dates";

const MONTHLY_HEADERS = ["Data", "Produto", "Cartão", "Valor"];
const INSTALLMENT_HEADERS = ["Produto", "Parcelas", "Cartão", "Valor", "Pagamento até"];

function cellValue(sheet: XLSX.WorkSheet, address: string): unknown {
  return sheet[address]?.v;
}

function stringValue(sheet: XLSX.WorkSheet, address: string): string {
  const value = cellValue(sheet, address);
  return value == null ? "" : String(value).trim();
}

function numberValue(sheet: XLSX.WorkSheet, address: string): number | undefined {
  const value = cellValue(sheet, address);
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function dateValue(sheet: XLSX.WorkSheet, address: string): string | undefined {
  const value = cellValue(sheet, address);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return dateToIso(value);
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed) return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  return undefined;
}

function formulaAt(sheet: XLSX.WorkSheet, address: string): string | undefined {
  const formula = sheet[address]?.f;
  return formula ? `=${formula}` : undefined;
}

function formulaComponents(formula?: string): number[] | undefined {
  if (!formula || !/^=[\d.,+\s-]+$/.test(formula)) return undefined;
  const values = formula
    .slice(1)
    .split("+")
    .map((part) => Number(part.trim().replace(",", ".")))
    .filter(Number.isFinite);
  return values.length ? values : undefined;
}

function parseInstallmentLabel(value: string): Transaction["installment"] | undefined {
  if (!value) return undefined;
  const match = value.match(/^(\d{1,2})\s*\/\s*(\d{1,2})$/);
  if (!match) return { label: value };
  return { current: Number(match[1]), total: Number(match[2]), label: value };
}

function headersMatch(sheet: XLSX.WorkSheet, startColumn: number, headers: string[]): boolean {
  return headers.every((header, index) => {
    const address = XLSX.utils.encode_cell({ r: 1, c: startColumn + index });
    return stringValue(sheet, address).toLocaleLowerCase("pt-BR") === header.toLocaleLowerCase("pt-BR");
  });
}

function lastDataRow(sheet: XLSX.WorkSheet, columns: string[], startRow: number, maxRow = 998): number {
  let last = startRow - 1;
  for (let row = startRow; row <= maxRow; row += 1) {
    if (columns.some((column) => {
      const address = column + row;
      return sheet[address]?.f || stringValue(sheet, address) !== "";
    })) last = row;
  }
  return last;
}

function parseMonthlySheet(sheetName: string, sheet: XLSX.WorkSheet, model: 1 | 2): { profile: SheetProfile; transactions: Transaction[] } {
  const competence = parseSheetCompetence(sheetName);
  const second = model === 2;
  const valid = second
    ? headersMatch(sheet, 1, ["Data", "Tipo", "O que", "Quanto", "Quem"])
    : headersMatch(sheet, 0, MONTHLY_HEADERS);
  if (!competence || !valid) {
    throw new Error(`A aba “${sheetName}” não segue o cabeçalho mensal esperado.`);
  }
  const lastRow = second
    ? lastDataRow(sheet, ["B", "C", "D", "E", "F"], 3, XLSX.utils.decode_range(sheet["!ref"] ?? "A1").e.r + 1)
    : lastDataRow(sheet, ["A", "B", "C", "D"], 3);
  const transactions: Transaction[] = [];
  for (let row = 3; row <= lastRow; row += 1) {
    const description = stringValue(sheet, (second ? "D" : "B") + row);
    const card = stringValue(sheet, `C${row}`);
    const valueAddress = (second ? "E" : "D") + row;
    const amount = numberValue(sheet, valueAddress);
    if (!description || !card || amount == null) continue;
    const formula = formulaAt(sheet, valueAddress);
    transactions.push({
      id: `${sheetName}:monthly:${row}`,
      area: "monthly",
      description,
      card,
      amount,
      date: dateValue(sheet, (second ? "B" : "A") + row),
      who: second ? stringValue(sheet, "F" + row) : undefined,
      competence,
      formula,
      formulaComponents: formulaComponents(formula),
      origin: { sheetName, row, area: "monthly" },
    });
  }
  return {
    profile: { name: sheetName, kind: "monthly", competence, lastTransactionRow: lastRow },
    transactions,
  };
}

function parseInstallmentSheet(sheetName: string, sheet: XLSX.WorkSheet): { profile: SheetProfile; transactions: Transaction[] } {
  if (!headersMatch(sheet, 0, INSTALLMENT_HEADERS)) {
    throw new Error("A aba de parcelas não possui os cabeçalhos esperados em A2:E2.");
  }
  const transactions: Transaction[] = [];
  const lastActiveRow = lastDataRow(sheet, ["A", "B", "C", "D", "E"], 3);
  for (let row = 3; row <= lastActiveRow; row += 1) {
    const description = stringValue(sheet, `A${row}`);
    const card = stringValue(sheet, `C${row}`);
    const amount = numberValue(sheet, `D${row}`);
    if (!description || !card || amount == null) continue;
    transactions.push({
      id: `${sheetName}:active-installment:${row}`,
      area: "active-installment",
      description,
      card,
      amount,
      installment: parseInstallmentLabel(stringValue(sheet, `B${row}`)),
      paymentUntil: dateValue(sheet, `E${row}`) ?? (stringValue(sheet, `E${row}`) || undefined),
      origin: { sheetName, row, area: "active-installment" },
    });
  }

  const lastPaidRow = lastDataRow(sheet, ["L", "M", "N", "O", "P", "Q"], 3);
  for (let row = 3; row <= lastPaidRow; row += 1) {
    const description = stringValue(sheet, `L${row}`);
    const card = stringValue(sheet, `N${row}`);
    const amount = numberValue(sheet, `O${row}`);
    if (!description || !card || amount == null) continue;
    const totalLabel = stringValue(sheet, `M${row}`);
    const total = Number(totalLabel);
    const endDate = dateValue(sheet, `Q${row}`);
    transactions.push({
      id: `${sheetName}:paid-installment:${row}`,
      area: "paid-installment",
      description,
      card,
      amount,
      installment: {
        current: Number.isFinite(total) ? total : undefined,
        total: Number.isFinite(total) ? total : undefined,
        label: totalLabel,
      },
      paymentUntil: endDate ?? (stringValue(sheet, `Q${row}`) || undefined),
      origin: { sheetName, row, area: "paid-installment" },
    });
  }
  return {
    profile: { name: sheetName, kind: "installments", lastTransactionRow: lastActiveRow },
    transactions,
  };
}

export function parseWorkbook(buffer: ArrayBuffer, fileName: string, model: 1 | 2 = 1): ParsedWorkbook {
  const workbook = XLSX.read(buffer, {
    type: "array",
    cellDates: true,
    cellFormula: true,
    cellNF: true,
    cellStyles: true,
  });
  const installmentSheetName = workbook.SheetNames.find((name) => name.trim().toLowerCase() === "parcelas");
  if (model === 1 && !installmentSheetName) throw new Error("Esta planilha não possui a aba “Parcelas”.");

  const installmentResult = model === 1 && installmentSheetName
    ? parseInstallmentSheet(installmentSheetName, workbook.Sheets[installmentSheetName])
    : { transactions: [] };
  const monthlyResults = workbook.SheetNames
    .filter((name) => parseSheetCompetence(name))
    .map((name) => parseMonthlySheet(name, workbook.Sheets[name], model));
  if (!monthlyResults.length) throw new Error("Nenhuma aba mensal compatível foi encontrada.");

  const transactions = [
    ...installmentResult.transactions,
    ...monthlyResults.flatMap((result) => result.transactions),
  ];
  const cards = [...new Set(transactions.map((transaction) => transaction.card).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const currentSheet = [...monthlyResults].sort((a, b) => (b.profile.competence ?? "").localeCompare(a.profile.competence ?? ""))[0];
  const currentWorksheet = workbook.Sheets[currentSheet.profile.name];
  const salary = numberValue(currentWorksheet, "L10");
  const plannedRemainder = numberValue(currentWorksheet, "M10");
  const profile: WorkbookProfile = {
    fileName,
    sheetNames: workbook.SheetNames,
    model,
    installmentSheetName: model === 1 ? installmentSheetName! : "",
    monthlySheets: monthlyResults.map((result) => result.profile),
    cards,
    categories: [],
    currentCompetence: currentSheet.profile.competence,
    salary: model === 1 ? salary : undefined,
    plannedRemainder: model === 1 ? plannedRemainder : undefined,
  };
  return { buffer: buffer.slice(0), profile, transactions };
}
