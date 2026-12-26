import { expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseWorkbook } from "../src/services/spreadsheet/parser";
import { exportWorkbook } from "../src/services/spreadsheet/exporter";
import { createMonthlySheetProfile } from "../src/services/spreadsheet/months";

function sample(): ArrayBuffer {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    [], ["", "DATA", "TIPO", "O QUE", "QUANTO", "QUEM "],
    ["", 46300, "CRÉDITO", "Compra 1/2", 15, "EU"],
    ["", 46301, "DÉBITO", "Outra", 5, "EU"],
  ]);
  XLSX.utils.book_append_sheet(book, sheet, "OUT 26");
  return XLSX.write(book, { type: "array", bookType: "xlsx" });
}

it("mantém tipo, descrição e responsável no modelo 2 e cria um mês sem copiar compras", async () => {
  const buffer = sample();
  expect(() => parseWorkbook(buffer, "teste.xlsx")).toThrow(/Parcelas/);
  const { transactions, profile } = parseWorkbook(buffer, "teste.xlsx", 2);
  expect(transactions).toHaveLength(2);
  expect(transactions[0]).toMatchObject({ date: "2026-10-05", competence: "2026-10", card: "CRÉDITO", who: "EU" });
  const next = createMonthlySheetProfile(profile, "2026-11");
  const edited = { ...transactions[0], who: "Teste" };
  const added = { ...edited, id: "new", origin: undefined, competence: "2026-11", amount: 99 };
  const result = await exportWorkbook(buffer, next.profile, transactions, [edited, added, ...transactions.slice(2)]);
  const parsed = parseWorkbook(result, "teste.xlsx", 2);
  expect(parsed.profile.sheetNames).toContain("NOV 26");
  expect(parsed.transactions).toHaveLength(transactions.length);
  expect(parsed.transactions.find(t => t.id === edited.id)).toMatchObject(edited);
  expect(parsed.transactions.filter(t => t.competence === "2026-11")).toMatchObject([{ amount: 99, who: "Teste" }]);
  const sheets = XLSX.read(result).Sheets;
  expect(sheets["NOV 26"].H60.v).toBe("TOTAL TESTE");
  expect(sheets["NOV 26"].H61.v).toBe(99);
  expect(sheets["NOV 26"].H63).toBeUndefined();
});

it("mantém a Planilha 1 como padrão e separa as parcelas", async () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    [], ["Data", "Produto", "Cartão", "Valor"], [46300, "Compra", "Banco", 10],
  ]), "Outubro - 2026");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    [], ["Produto", "Parcelas", "Cartão", "Valor", "Pagamento até"], ["Teste", "1/2", "Banco", 20],
  ]), "Parcelas");
  const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" });
  const { profile, transactions } = parseWorkbook(buffer, "teste.xlsx");
  expect(profile.model).toBe(1);
  expect(transactions.map(t => t.area)).toEqual(["active-installment", "monthly"]);
  const edited = transactions.map(t => ({ ...t, amount: t.amount + 1 }));
  const result = await exportWorkbook(buffer, profile, transactions, edited);
  expect(parseWorkbook(result, "teste.xlsx").transactions.map(t => t.amount)).toEqual([21, 11]);
});


it("recalcula três quadros em outubro e dois em novembro e remove os antigos", async () => {
  const first = parseWorkbook(sample(), "teste.xlsx", 2);
  const { profile } = createMonthlySheetProfile(first.profile, "2026-11");
  const [a,b] = first.transactions;
  const items = [
    { ...a, amount: 40, who: "Pessoa A (R$10,25) - Pessoa B (10,25) - Eu (R$19,50)" },
    { ...b, who: "EU" },
    { ...a, id: "novo", origin: undefined, competence: "2026-11", amount: 30, who: "Pessoa C e Eu (R$ 15,00)" },
  ];
  const result = await exportWorkbook(first.buffer, profile, first.transactions, items);
  const sheets = XLSX.read(result).Sheets;
  const oct = sheets["OUT 26"];
  const nov = sheets["NOV 26"];
  expect([oct.H60.v, oct.H61.v, oct.H63.v, oct.H64.v, oct.H66.v, oct.H67.v]).toEqual([
    "TOTAL PESSOA A", 10.25, "TOTAL PESSOA B", 10.25, "TOTAL EU", 24.5,
  ]);
  expect(oct.H69).toBeUndefined();
  expect([nov.H60.v, nov.H61.v, nov.H63.v, nov.H64.v]).toEqual(["TOTAL PESSOA C", 15, "TOTAL EU", 15]);
  expect(nov.H66).toBeUndefined();
  const reopened = parseWorkbook(result, "teste.xlsx", 2);
  const updated = await exportWorkbook(result, reopened.profile, reopened.transactions, [b]);
  const last = XLSX.read(updated).Sheets;
  expect(last["OUT 26"].H60.v).toBe("TOTAL EU");
  expect(last["OUT 26"].H63).toBeUndefined();
  expect(last["NOV 26"].H60).toBeUndefined();
});

it("monta os quadros no primeiro download mesmo sem editar compras", async () => {
  const buffer = sample();
  const { profile, transactions } = parseWorkbook(buffer, "teste.xlsx", 2);
  const result = await exportWorkbook(buffer, profile, transactions, transactions);
  const sheet = XLSX.read(result, { cellStyles: true }).Sheets["OUT 26"];
  expect(sheet.H60.v).toBe("TOTAL EU");
  expect(sheet.H61.v).toBe(20);
});
