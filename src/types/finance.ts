export type TransactionArea = "monthly" | "active-installment" | "paid-installment";

export interface InstallmentInfo {
  current?: number;
  total?: number;
  label: string;
}

export interface TransactionOrigin {
  sheetName: string;
  row: number;
  area: TransactionArea;
}

export interface Transaction {
  id: string;
  area: TransactionArea;
  description: string;
  who?: string;
  card: string;
  amount: number;
  date?: string;
  competence?: string;
  installment?: InstallmentInfo;
  paymentUntil?: string;
  formula?: string;
  formulaComponents?: number[];
  origin?: TransactionOrigin;
  importedFrom?: string;
  sourceCardLast4?: string;
  recognizedDescription?: boolean;
}

export interface SheetProfile {
  name: string;
  kind: "installments" | "monthly";
  competence?: string;
  lastTransactionRow: number;
}

export interface WorkbookProfile {
  model?: 1 | 2;
  fileName: string;
  sheetNames: string[];
  installmentSheetName: string;
  monthlySheets: SheetProfile[];
  cards: string[];
  categories: string[];
  currentCompetence?: string;
  salary?: number;
  plannedRemainder?: number;
}

export interface ParsedWorkbook {
  buffer: ArrayBuffer;
  profile: WorkbookProfile;
  transactions: Transaction[];
}

export interface InvoiceTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  card: string;
  sourceCardLast4?: string;
  installment?: InstallmentInfo;
  selected: boolean;
  possibleDuplicate: boolean;
  duplicateReason?: string;
  destination: "monthly" | "active-installment";
  targetSheetName: string;
  recognizedDescription?: boolean;
}

export interface ParsedInvoice {
  parserId: string;
  parserName: string;
  fileName: string;
  dueDate: string;
  statementCompetence: string;
  declaredPurchasesTotal?: number;
  transactions: InvoiceTransaction[];
  warnings: string[];
}

export interface InvoiceParser {
  id: string;
  name: string;
  canParse(text: string): boolean;
  parse(fileName: string, document: PdfDocumentText): ParsedInvoice;
}

export interface PdfTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
}

export interface PdfLine {
  page: number;
  text: string;
  y: number;
  items: PdfTextItem[];
}

export interface PdfDocumentText {
  text: string;
  lines: PdfLine[];
  pageCount: number;
}
