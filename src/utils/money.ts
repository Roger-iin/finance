export function parseBrazilianMoney(value: string): number {
  const cleaned = value.replace(/R\$/gi, "").replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const number = Number(cleaned);
  if (!Number.isFinite(number)) throw new Error(`Valor monetário inválido: ${value}`);
  return number;
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
