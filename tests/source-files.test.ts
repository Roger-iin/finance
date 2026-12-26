import * as XLSX from "xlsx";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bradescoParser } from "../src/features/invoices/parsers/bradesco";
import { mercadoPagoParser } from "../src/features/invoices/parsers/mercadoPago";
import { exportWorkbook } from "../src/services/spreadsheet/exporter";
import { createMonthlySheetProfile } from "../src/services/spreadsheet/months";
import { parseWorkbook } from "../src/services/spreadsheet/parser";

function sampleWorkbook(): ArrayBuffer {
  const book = XLSX.utils.book_new();
  const installments = XLSX.utils.aoa_to_sheet([
    [], ["Produto", "Parcelas", "Cartão", "Valor", "Pagamento até"],
    ["Compra", "1/2", "Banco", 10],
  ]);
  XLSX.utils.sheet_add_aoa(installments, [["Encerrada", 2, "Banco", 5, { t: "n", f: "O3*M3", v: 10 }]], { origin: "L3" });
  XLSX.utils.book_append_sheet(book, installments, "Parcelas");
  const month = XLSX.utils.aoa_to_sheet([
    ["Mensal"], ["Data", "Produto", "Cartão", "Valor"],
    [], [], [], [], ["-", "Exemplo", "Banco", { t: "n", f: "10+5", v: 15 }],
    [],
  ]);
  month["!merges"] = [XLSX.utils.decode_range("A1:D1")];
  XLSX.utils.sheet_add_aoa(month, [[{ t: "n", f: "SUM(D1:D998)", v: 15 }]], { origin: "H3" });
  XLSX.utils.book_append_sheet(book, month, "Maio - 2030");
  return XLSX.write(book, { type: "array", bookType: "xlsx" });
}

function statement(rows: string[]) {
  return {
    text: "Vencimento 05/05/2030\n" + rows.join("\n"),
    lines: rows.map((text, y) => ({ text, y, page: 2, items: [] })),
    pageCount: 2,
  };
}

describe("arquivos simulados", () => {
  it("lê a estrutura da planilha sem inventar categorias", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    expect(parsed.profile.sheetNames).toEqual([
      "Parcelas",
      "Maio - 2030",
    ]);
    expect(parsed.profile.categories).toEqual([]);
    expect(parsed.transactions.filter((item) => item.area === "active-installment")).toHaveLength(1);
    expect(parsed.transactions.filter((item) => item.area === "paid-installment")).toHaveLength(1);
    expect(parsed.transactions.some((item) => item.formulaComponents?.length)).toBe(true);
  });

  it("interpreta a fatura Bradesco e exclui o pagamento", async () => {
    const invoice = bradescoParser.parse("teste.pdf", statement([
      "Cartão 0000 XXXX XXXX 0001", "01/04 LOJA 01/04 10,00", "02/04 PAG BOLETO 20,00-", "03/04 EXEMPLO 15,00",
    ]));
    expect(invoice.parserId).toBe("bradesco");
    expect(invoice.transactions).toHaveLength(2);
    expect(invoice.transactions.reduce((sum, item) => sum + item.amount, 0)).toBeCloseTo(25, 2);
    expect(invoice.transactions.some((item) => /PAG BOLETO/i.test(item.description))).toBe(false);
    expect(invoice.transactions.find((item) => item.amount === 10)?.installment?.total).toBe(4);
  });

  it("interpreta os dois cartões da fatura Mercado Pago", async () => {
    const invoice = mercadoPagoParser.parse("teste.pdf", statement([
      "Consumos de 01/04 a 30/04 R$ 30,00", "Cartão Visa [****0001]", "01/04 LOJA R$ 10,00",
      "Cartão Visa [****0002]", "02/04 EXEMPLO R$ 20,00",
    ]));
    expect(invoice.parserId).toBe("mercado-pago");
    expect(invoice.transactions).toHaveLength(2);
    expect(invoice.transactions.reduce((sum, item) => sum + item.amount, 0)).toBeCloseTo(30, 2);
    expect(new Set(invoice.transactions.map((item) => item.sourceCardLast4))).toEqual(new Set(["0001", "0002"]));
    expect(invoice.warnings).toEqual([]);
  });

  it("devolve os mesmos bytes quando nada mudou", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    const exported = await exportWorkbook(buffer, parsed.profile, parsed.transactions, parsed.transactions);
    expect(new Uint8Array(exported)).toEqual(new Uint8Array(buffer));
  });

  it("altera somente a aba esperada e as propriedades de cálculo", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    const target = parsed.transactions.find((item) => item.origin?.sheetName === "Maio - 2030" && item.origin.row === 7);
    expect(target).toBeDefined();
    const edited = parsed.transactions.map((item) => item.id === target?.id ? { ...item, description: "Descrição revisada" } : item);
    const exported = await exportWorkbook(buffer, parsed.profile, parsed.transactions, edited);
    const originalZip = await JSZip.loadAsync(buffer);
    const exportedZip = await JSZip.loadAsync(exported);
    const changed: string[] = [];
    for (const name of Object.keys(originalZip.files)) {
      const before = await originalZip.file(name)?.async("uint8array");
      const after = await exportedZip.file(name)?.async("uint8array");
      if (before && after && !before.every((value, index) => value === after[index])) changed.push(name);
    }
    expect(changed.sort()).toEqual(["xl/workbook.xml", "xl/worksheets/sheet2.xml"]);
    const reparsed = parseWorkbook(exported, "resultado.xlsx");
    expect(reparsed.transactions.find((item) => item.origin?.sheetName === "Maio - 2030" && item.origin.row === 7)?.description).toBe("Descrição revisada");
  });

  it("acrescenta lançamentos nas duas regiões sem remover fórmulas", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    const additions = [
      ...parsed.transactions,
      {
        id: "new-monthly",
        area: "monthly" as const,
        description: "Teste exportação à vista",
        card: "Mercado Pago",
        amount: 23.45,
        date: "2030-04-30",
        competence: "2030-05",
      },
      {
        id: "new-installment",
        area: "active-installment" as const,
        description: "Teste exportação parcela",
        card: "Bradesco",
        amount: 12.34,
        installment: { current: 1, total: 3, label: "1/3" },
        paymentUntil: "2030-07-01",
      },
    ];
    const exported = await exportWorkbook(buffer, parsed.profile, parsed.transactions, additions);
    const reparsed = parseWorkbook(exported, "resultado.xlsx");
    expect(reparsed.transactions.some((item) => item.description === "Teste exportação à vista" && item.amount === 23.45)).toBe(true);
    expect(reparsed.transactions.some((item) => item.description === "Teste exportação parcela" && item.installment?.total === 3)).toBe(true);

    const originalZip = await JSZip.loadAsync(buffer);
    const exportedZip = await JSZip.loadAsync(exported);
    for (const sheetPath of ["xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) {
      const before = await originalZip.file(sheetPath)!.async("text");
      const after = await exportedZip.file(sheetPath)!.async("text");
      expect((after.match(/<f(?:\s|>)/g) ?? []).length).toBe((before.match(/<f(?:\s|>)/g) ?? []).length);
    }
  });

  it("cria uma nova aba mensal a partir do modelo e importa a fatura nela", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    const created = createMonthlySheetProfile(parsed.profile, "2030-09");
    const additions = [
      ...parsed.transactions,
      {
        id: "new-september-transaction",
        area: "monthly" as const,
        description: "Compra importada em setembro",
        card: "Bradesco",
        amount: 42.75,
        date: "2030-08-20",
        competence: "2030-09",
      },
    ];

    const exported = await exportWorkbook(buffer, created.profile, parsed.transactions, additions);
    const reparsed = parseWorkbook(exported, "resultado.xlsx");
    expect(reparsed.profile.sheetNames).toEqual([
      "Parcelas",
      "Setembro - 2030",
      "Maio - 2030",
    ]);
    expect(reparsed.transactions.filter((item) => item.competence === "2030-09")).toHaveLength(1);
    expect(reparsed.transactions.some((item) => item.description === "Compra importada em setembro" && item.amount === 42.75)).toBe(true);

    const originalZip = await JSZip.loadAsync(buffer);
    const exportedZip = await JSZip.loadAsync(exported);
    const originalSheets = new Set(Object.keys(originalZip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)));
    const newSheetPath = Object.keys(exportedZip.files).find((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name) && !originalSheets.has(name));
    expect(newSheetPath).toBeDefined();
    const newSheetXml = await exportedZip.file(newSheetPath!)!.async("text");
    expect(newSheetXml).toContain('<mergeCell ref="A1:D1"');
    expect(newSheetXml).toContain("SUM(D1:D998)");
    expect(newSheetXml).not.toContain("10+5");
    expect(exportedZip.file("xl/calcChain.xml")).toBeNull();
  });

  it("exporta um mês criado manualmente mesmo sem lançamentos", async () => {
    const buffer = sampleWorkbook();
    const parsed = parseWorkbook(buffer, "modelo.xlsx");
    const created = createMonthlySheetProfile(parsed.profile, "2030-06");
    const exported = await exportWorkbook(buffer, created.profile, parsed.transactions, parsed.transactions);
    const reparsed = parseWorkbook(exported, "resultado.xlsx");

    expect(reparsed.profile.sheetNames).toContain("Junho - 2030");
    expect(reparsed.transactions.filter((item) => item.competence === "2030-06")).toEqual([]);
  });
});
