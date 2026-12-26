import type { Transaction } from "../../types/finance";

export function personSummary(items: Transaction[]) {
  const totals = new Map<string, { name: string; cents: number }>();
  let differences = 0;
  for (const item of items) {
    if (!item.who?.trim()) continue;
    const amount = Math.round(item.amount * 100);
    const shares = item.who.split(/\s+[-–—]\s+|[;\n]/).flatMap(group => {
      const match = group.match(/\(\s*(?:R\$\s*)?([\d.,]+)\s*\)\s*$/i);
      const value = match?.[1].replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
      const cents = value && Number.isFinite(Number(value)) ? Math.round(Number(value) * 100) : undefined;
      return group.slice(0, match?.index).split(/\s+e\s+|[,/&]/i)
        .map(name => name.trim().replace(/\s+/g, " ")).filter(Boolean)
        .map(name => ({ name, cents }));
    });
    let remaining = amount - shares.reduce((sum, share) => sum + (share.cents ?? 0), 0);
    let missing = shares.filter(share => share.cents == null).length;
    if (remaining < 0 || (!missing && remaining !== 0)) differences++;
    for (const share of shares) {
      let cents = share.cents;
      if (cents == null) {
        cents = Math.ceil(Math.max(remaining, 0) / missing);
        remaining -= cents;
        missing--;
      }
      const key = share.name.toLocaleUpperCase("pt-BR");
      const total = totals.get(key) ?? { name: share.name, cents: 0 };
      total.cents += cents;
      totals.set(key, total);
    }
  }
  return { people: [...totals.values()], differences };
}
