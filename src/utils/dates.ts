const MONTHS: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  março: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function isoDate(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

export function dateToIso(value: Date): string {
  return isoDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
}

const shortMonths = MONTH_NAMES.map((name) => name.slice(0, 3).toUpperCase());

export function shortSheetName(competence: string): string {
  return shortMonths[Number(competence.slice(5)) - 1] + " " + competence.slice(2, 4);
}

export function parseSheetCompetence(name: string): string | undefined {
  const short = name.trim().toUpperCase().match(/^([A-Z]{3})\s+(\d{2})$/);
  if (short && shortMonths.includes(short[1])) {
    return "20" + short[2] + "-" + String(shortMonths.indexOf(short[1]) + 1).padStart(2, "0");
  }
  const match = name.trim().match(/^([A-Za-zÀ-ÿ]+)\s*-\s*(\d{4})$/u);
  if (!match) return undefined;
  const normalized = match[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const month = MONTHS[normalized];
  if (!month) return undefined;
  return `${match[2]}-${month.toString().padStart(2, "0")}`;
}

export function sheetNameForCompetence(competence: string): string {
  const [year, month] = competence.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} - ${year}`;
}

export function competenceLabel(competence?: string): string {
  if (!competence) return "Sem competência";
  const [year, month] = competence.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} de ${year}`;
}

export function addMonths(competence: string, months: number): string {
  const [year, month] = competence.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + months, 1));
  return `${date.getUTCFullYear()}-${(date.getUTCMonth() + 1).toString().padStart(2, "0")}`;
}

export function subtractMonths(competence: string, months: number): string {
  return addMonths(competence, -months);
}

export function compareCompetence(a?: string, b?: string): number {
  return (a ?? "").localeCompare(b ?? "");
}

export function dateFromDayMonth(day: number, month: number, dueDate: string): string {
  const due = new Date(`${dueDate}T00:00:00Z`);
  let year = due.getUTCFullYear();
  if (month > due.getUTCMonth() + 1) year -= 1;
  return isoDate(year, month, day);
}

export function excelSerialFromIso(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000 + 25_569;
}
