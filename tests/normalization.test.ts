import { describe, expect, it } from "vitest";
import { parseInstallmentText, parseStatementDate } from "../src/features/invoices/common";
import { findDuplicate } from "../src/features/transactions/duplicates";
import { parseBrazilianMoney } from "../src/utils/money";

describe("normalização", () => {
  it("normaliza valores brasileiros", () => {
    expect(parseBrazilianMoney("R$ 1.234,56")).toBe(1234.56);
  });

  it("normaliza datas que cruzam o ano", () => {
    expect(parseStatementDate("22/12", "2030-01-11")).toBe("2029-12-22");
    expect(parseStatementDate("04/04", "2030-05-11")).toBe("2030-04-04");
  });

  it("lê os dois formatos de parcela", () => {
    expect(parseInstallmentText("Parcela 6 de 24")).toMatchObject({ current: 6, total: 24 });
    expect(parseInstallmentText("LOJA EXEMPLO 04/04")).toMatchObject({ current: 4, total: 4 });
  });

  it("detecta duplicidade mesmo quando a descrição foi amigavelmente renomeada", () => {
    const result = findDuplicate(
      {
        id: "candidate",
        date: "2030-04-01",
        description: "Loja Virtual App",
        amount: 25.5,
        card: "Bradesco",
        selected: true,
        possibleDuplicate: false,
        destination: "monthly",
        targetSheetName: "Maio - 2030",
      },
      [{
        id: "existing",
        area: "monthly",
        description: "Loja virtual exemplo",
        amount: 25.5,
        card: "Bradesco",
        date: "2030-04-01",
        competence: "2030-05",
      }],
    );
    expect(result.duplicate).toBe(true);
  });
});
