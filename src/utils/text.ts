const STOP_WORDS = new Set([
  "de",
  "da",
  "do",
  "das",
  "dos",
  "ltda",
  "sa",
  "br",
  "mp",
  "mercadopago",
  "mercadolivre",
]);

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function meaningfulTokens(value: string): string[] {
  return normalizeText(value)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function textSimilarity(a: string, b: string): number {
  const normalizedA = normalizeText(a);
  const normalizedB = normalizeText(b);
  if (!normalizedA || !normalizedB) return 0;
  if (normalizedA === normalizedB) return 1;
  if (Math.min(normalizedA.length, normalizedB.length) >= 4 && (normalizedA.includes(normalizedB) || normalizedB.includes(normalizedA))) return 0.86;
  const tokensA = new Set(meaningfulTokens(a));
  const tokensB = new Set(meaningfulTokens(b));
  const intersection = [...tokensA].filter((token) => tokensB.has(token)).length;
  const union = new Set([...tokensA, ...tokensB]).size;
  return union ? intersection / union : 0;
}

export function createId(prefix = "item"): string {
  return `${prefix}-${crypto.randomUUID()}`;
}
