import { personSummary } from "../../features/transactions/people";
import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import type { Transaction, TransactionArea, WorkbookProfile } from "../../types/finance";
import { excelSerialFromIso, parseSheetCompetence } from "../../utils/dates";
import { pendingMonthlySheets } from "./months";

const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const CONTENT_TYPES_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
const VT_NS = "http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes";

function transactionSignature(transaction: Transaction): string {
  return JSON.stringify({
    area: transaction.area,
    description: transaction.description,
    card: transaction.card,
    who: transaction.who,
    amount: transaction.amount,
    date: transaction.date,
    competence: transaction.competence,
    installment: transaction.installment,
    paymentUntil: transaction.paymentUntil,
    origin: transaction.origin,
  });
}

export function countChanges(current: Transaction[], original: Transaction[]): number {
  const originalById = new Map(original.map((item) => [item.id, item]));
  const currentById = new Map(current.map((item) => [item.id, item]));
  let changes = 0;
  for (const [id, item] of currentById) {
    const before = originalById.get(id);
    if (!before || transactionSignature(before) !== transactionSignature(item)) changes += 1;
  }
  for (const id of originalById.keys()) if (!currentById.has(id)) changes += 1;
  return changes;
}

function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, "application/xml") as unknown as Document;
}

function serializeXml(document: Document): string {
  return new XMLSerializer().serializeToString(document as never);
}

function columnNumber(reference: string): number {
  const letters = reference.match(/^[A-Z]+/)?.[0] ?? "A";
  return [...letters].reduce((value, letter) => value * 26 + letter.charCodeAt(0) - 64, 0);
}

function rowNumber(reference: string): number {
  return Number(reference.match(/\d+$/)?.[0] ?? 0);
}

function columnLetters(column: number): string {
  let value = column;
  let result = "";
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result || "A";
}

function childElements(node: Element): Element[] {
  return Array.from(node.childNodes).filter((child): child is Element => child.nodeType === 1);
}

function getSheetData(document: Document): Element {
  const value = document.getElementsByTagNameNS(MAIN_NS, "sheetData")[0];
  if (!value) throw new Error("A planilha não contém sheetData.");
  return value as unknown as Element;
}

function ensureRow(document: Document, sheetData: Element, rowIndex: number): Element {
  const existing = Array.from(sheetData.getElementsByTagNameNS(MAIN_NS, "row")).find(
    (row) => Number(row.getAttribute("r")) === rowIndex,
  );
  if (existing) return existing as unknown as Element;
  const row = document.createElementNS(MAIN_NS, "row") as unknown as Element;
  row.setAttribute("r", String(rowIndex));
  const nextRow = childElements(sheetData).find((candidate) => Number(candidate.getAttribute("r")) > rowIndex);
  sheetData.insertBefore(row, nextRow ?? null);
  return row;
}

function findTemplateStyle(document: Document, column: string, targetRow: number): string | undefined {
  const cells = Array.from(document.getElementsByTagNameNS(MAIN_NS, "c"))
    .filter((cell) => cell.getAttribute("r")?.startsWith(column))
    .map((cell) => ({ cell, distance: Math.abs(rowNumber(cell.getAttribute("r") ?? "") - targetRow) }))
    .sort((a, b) => a.distance - b.distance);
  return cells[0]?.cell.getAttribute("s") ?? undefined;
}

function ensureCell(document: Document, row: Element, reference: string): Element {
  const existing = childElements(row).find((cell) => cell.localName === "c" && cell.getAttribute("r") === reference);
  if (existing) return existing;
  const cell = document.createElementNS(MAIN_NS, "c") as unknown as Element;
  cell.setAttribute("r", reference);
  const style = findTemplateStyle(document, reference.match(/^[A-Z]+/)?.[0] ?? "A", rowNumber(reference));
  if (style) cell.setAttribute("s", style);
  const nextCell = childElements(row).find(
    (candidate) => candidate.localName === "c" && columnNumber(candidate.getAttribute("r") ?? "A1") > columnNumber(reference),
  );
  row.insertBefore(cell, nextCell ?? null);
  return cell;
}

function expandDimension(document: Document, reference: string): void {
  const dimension = document.getElementsByTagNameNS(MAIN_NS, "dimension")[0];
  if (!dimension) return;
  const current = dimension.getAttribute("ref") ?? "A1";
  const [start, end = start] = current.split(":");
  const lastColumn = Math.max(columnNumber(end), columnNumber(reference));
  const lastRow = Math.max(rowNumber(end), rowNumber(reference));
  dimension.setAttribute("ref", `${start}:${columnLetters(lastColumn)}${lastRow}`);
}

function clearCell(cell: Element): void {
  for (const child of [...childElements(cell)]) cell.removeChild(child);
  cell.removeAttribute("t");
}

function clearMonthlyTransactions(document: Document, second: boolean): void {
  for (const cell of Array.from(document.getElementsByTagNameNS(MAIN_NS, "c"))) {
    const reference = cell.getAttribute("r") ?? "";
    if (rowNumber(reference) >= 3 && (second ? columnNumber(reference) >= 2 && columnNumber(reference) <= 6 : columnNumber(reference) <= 4)) clearCell(cell as unknown as Element);
  }
}

function maxPackageIndex(zip: JSZip, pattern: RegExp): number {
  return Object.keys(zip.files).reduce((maximum, name) => {
    const match = name.match(pattern);
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
}

function resolvePackageTarget(sourcePart: string, target: string): string {
  const parts = `${sourcePart.slice(0, sourcePart.lastIndexOf("/"))}/${target}`.split("/");
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") resolved.pop();
    else resolved.push(part);
  }
  return resolved.join("/");
}

function removeElement(element: Element): void {
  element.parentNode?.removeChild(element);
}

function insertMonthlySheetElement(sheets: Element, sheet: Element, competence: string): void {
  const nextOlderSheet = childElements(sheets).find((candidate) => {
    const candidateCompetence = parseSheetCompetence(candidate.getAttribute("name") ?? "");
    return candidateCompetence != null && candidateCompetence < competence;
  });
  sheets.insertBefore(sheet, nextOlderSheet ?? null);
}

async function updateExtendedProperties(zip: JSZip, sheetNames: string[]): Promise<void> {
  const xml = await zip.file("docProps/app.xml")?.async("text");
  if (!xml) return;
  const document = parseXml(xml);
  const headingPairs = document.getElementsByTagName("HeadingPairs")[0];
  const sheetCount = headingPairs?.getElementsByTagNameNS(VT_NS, "i4")[0];
  if (sheetCount) sheetCount.textContent = String(sheetNames.length);
  const titles = document.getElementsByTagName("TitlesOfParts")[0];
  const vector = titles?.getElementsByTagNameNS(VT_NS, "vector")[0] as unknown as Element | undefined;
  if (vector) {
    while (vector.firstChild) vector.removeChild(vector.firstChild);
    vector.setAttribute("size", String(sheetNames.length));
    for (const name of sheetNames) {
      const item = document.createElementNS(VT_NS, "vt:lpstr");
      item.appendChild(document.createTextNode(name));
      vector.appendChild(item);
    }
  }
  zip.file("docProps/app.xml", serializeXml(document));
}

async function addPendingMonthlySheets(zip: JSZip, profile: WorkbookProfile): Promise<void> {
  const pending = pendingMonthlySheets(profile);
  if (!pending.length && !(profile.model === 2 && zip.file("xl/calcChain.xml"))) return;

  const paths = await sheetPathMap(zip);
  const originalNames = new Set(profile.sheetNames);
  const template = profile.monthlySheets
    .filter((sheet) => originalNames.has(sheet.name))
    .sort((a, b) => (b.competence ?? "").localeCompare(a.competence ?? ""))[0];
  const templatePath = template ? paths.get(template.name) : undefined;
  const templateXml = templatePath ? await zip.file(templatePath)?.async("text") : undefined;
  if (!template || !templatePath || !templateXml) {
    throw new Error("Não foi possível localizar uma aba mensal para usar como modelo.");
  }

  const workbookXml = await zip.file("xl/workbook.xml")?.async("text");
  const relationshipsXml = await zip.file("xl/_rels/workbook.xml.rels")?.async("text");
  const contentTypesXml = await zip.file("[Content_Types].xml")?.async("text");
  if (!workbookXml || !relationshipsXml || !contentTypesXml) {
    throw new Error("O arquivo Excel está incompleto e não permite criar uma nova aba.");
  }

  const workbook = parseXml(workbookXml);
  const relationships = parseXml(relationshipsXml);
  const contentTypes = parseXml(contentTypesXml);
  const sheets = workbook.getElementsByTagNameNS(MAIN_NS, "sheets")[0] as unknown as Element;
  const relationshipRoot = relationships.documentElement as unknown as Element;
  const contentTypesRoot = contentTypes.documentElement as unknown as Element;
  let worksheetIndex = maxPackageIndex(zip, /^xl\/worksheets\/sheet(\d+)\.xml$/);
  let printerIndex = maxPackageIndex(zip, /^xl\/printerSettings\/printerSettings(\d+)\.bin$/);
  let relationshipIndex = Array.from(relationships.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))
    .reduce((maximum, relation) => Math.max(maximum, Number(relation.getAttribute("Id")?.match(/\d+$/)?.[0] ?? 0)), 0);
  let sheetId = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "sheet"))
    .reduce((maximum, item) => Math.max(maximum, Number(item.getAttribute("sheetId") ?? 0)), 0);

  const templateFileName = templatePath.slice(templatePath.lastIndexOf("/") + 1);
  const templateRelationshipPath = `xl/worksheets/_rels/${templateFileName}.rels`;
  const templateRelationshipXml = await zip.file(templateRelationshipPath)?.async("text");

  for (const newProfile of [...pending].sort((a, b) => (a.competence ?? "").localeCompare(b.competence ?? ""))) {
    worksheetIndex += 1;
    relationshipIndex += 1;
    sheetId += 1;
    const worksheetPath = `xl/worksheets/sheet${worksheetIndex}.xml`;
    const relationshipId = `rId${relationshipIndex}`;
    const worksheet = parseXml(templateXml);
    clearMonthlyTransactions(worksheet, profile.model === 2);
    worksheet.documentElement.removeAttributeNS("http://schemas.microsoft.com/office/spreadsheetml/2014/revision", "uid");
    worksheet.documentElement.removeAttribute("xr:uid");
    zip.file(worksheetPath, serializeXml(worksheet));

    if (templateRelationshipXml) {
      const sheetRelationships = parseXml(templateRelationshipXml);
      for (const relation of Array.from(sheetRelationships.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))) {
        if (!(relation.getAttribute("Type") ?? "").endsWith("/printerSettings")) continue;
        const sourcePrinterPath = resolvePackageTarget(templatePath, relation.getAttribute("Target") ?? "");
        const printerData = await zip.file(sourcePrinterPath)?.async("uint8array");
        if (!printerData) continue;
        printerIndex += 1;
        const newPrinterPath = `xl/printerSettings/printerSettings${printerIndex}.bin`;
        zip.file(newPrinterPath, printerData);
        relation.setAttribute("Target", `../printerSettings/printerSettings${printerIndex}.bin`);
      }
      zip.file(`xl/worksheets/_rels/sheet${worksheetIndex}.xml.rels`, serializeXml(sheetRelationships));
    } else {
      const pageSetup = worksheet.getElementsByTagNameNS(MAIN_NS, "pageSetup")[0];
      pageSetup?.removeAttributeNS(REL_NS, "id");
      pageSetup?.removeAttribute("r:id");
      zip.file(worksheetPath, serializeXml(worksheet));
    }

    const relationship = relationships.createElementNS(PACKAGE_REL_NS, "Relationship") as unknown as Element;
    relationship.setAttribute("Id", relationshipId);
    relationship.setAttribute("Type", `${REL_NS}/worksheet`);
    relationship.setAttribute("Target", `worksheets/sheet${worksheetIndex}.xml`);
    relationshipRoot.appendChild(relationship);

    const sheet = workbook.createElementNS(MAIN_NS, "sheet") as unknown as Element;
    sheet.setAttribute("name", newProfile.name);
    sheet.setAttribute("sheetId", String(sheetId));
    sheet.setAttributeNS(REL_NS, "r:id", relationshipId);
    insertMonthlySheetElement(sheets, sheet, newProfile.competence ?? "");

    const override = contentTypes.createElementNS(CONTENT_TYPES_NS, "Override") as unknown as Element;
    override.setAttribute("PartName", `/${worksheetPath}`);
    override.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml");
    contentTypesRoot.appendChild(override);
  }

  for (const relation of Array.from(relationships.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))) {
    if ((relation.getAttribute("Type") ?? "").endsWith("/calcChain")) removeElement(relation as unknown as Element);
  }
  for (const override of Array.from(contentTypes.getElementsByTagNameNS(CONTENT_TYPES_NS, "Override"))) {
    if (override.getAttribute("PartName") === "/xl/calcChain.xml") removeElement(override as unknown as Element);
  }
  zip.remove("xl/calcChain.xml");

  const orderedNames = childElements(sheets).map((sheet) => sheet.getAttribute("name") ?? "");
  zip.file("xl/workbook.xml", serializeXml(workbook));
  zip.file("xl/_rels/workbook.xml.rels", serializeXml(relationships));
  zip.file("[Content_Types].xml", serializeXml(contentTypes));
  await updateExtendedProperties(zip, orderedNames);
}

function setCell(document: Document, sheetData: Element, reference: string, value: string | number | undefined, kind: "string" | "number" | "date"): void {
  expandDimension(document, reference);
  const row = ensureRow(document, sheetData, rowNumber(reference));
  const cell = ensureCell(document, row, reference);
  clearCell(cell);
  if (value == null || value === "") return;
  if (kind === "string") {
    cell.setAttribute("t", "inlineStr");
    const inline = document.createElementNS(MAIN_NS, "is");
    const text = document.createElementNS(MAIN_NS, "t");
    if (String(value).trim() !== String(value)) text.setAttribute("xml:space", "preserve");
    text.appendChild(document.createTextNode(String(value)));
    inline.appendChild(text);
    cell.appendChild(inline);
    return;
  }
  const numeric = kind === "date" ? excelSerialFromIso(String(value)) : Number(value);
  const output = document.createElementNS(MAIN_NS, "v");
  output.appendChild(document.createTextNode(String(numeric)));
  cell.appendChild(output);
}

function clearRange(document: Document, columns: string[], rowIndex: number): void {
  const sheetData = getSheetData(document);
  for (const column of columns) setCell(document, sheetData, `${column}${rowIndex}`, undefined, "string");
}

function installmentLabel(transaction: Transaction): string {
  const { installment } = transaction;
  if (!installment) return "";
  if (installment.current != null && installment.total != null) {
    return `${String(installment.current).padStart(2, "0")}/${String(installment.total).padStart(2, "0")}`;
  }
  return installment.label;
}

function patchTransaction(document: Document, transaction: Transaction, rowIndex: number, second: boolean): void {
  const sheetData = getSheetData(document);
  if (second) {
    setCell(document, sheetData, "B" + rowIndex, transaction.date, "date");
    setCell(document, sheetData, "C" + rowIndex, transaction.card, "string");
    setCell(document, sheetData, "D" + rowIndex, transaction.description, "string");
    setCell(document, sheetData, "E" + rowIndex, transaction.amount, "number");
    setCell(document, sheetData, "F" + rowIndex, transaction.who, "string");
    return;
  }
  if (transaction.area === "monthly") {
    setCell(document, sheetData, `A${rowIndex}`, transaction.date ?? "-", transaction.date ? "date" : "string");
    setCell(document, sheetData, `B${rowIndex}`, transaction.description, "string");
    setCell(document, sheetData, `C${rowIndex}`, transaction.card, "string");
    setCell(document, sheetData, `D${rowIndex}`, transaction.amount, "number");
    return;
  }
  if (transaction.area === "active-installment") {
    setCell(document, sheetData, `A${rowIndex}`, transaction.description, "string");
    setCell(document, sheetData, `B${rowIndex}`, installmentLabel(transaction), "string");
    setCell(document, sheetData, `C${rowIndex}`, transaction.card, "string");
    setCell(document, sheetData, `D${rowIndex}`, transaction.amount, "number");
    const paymentUntil = transaction.paymentUntil;
    setCell(document, sheetData, `E${rowIndex}`, paymentUntil, paymentUntil?.match(/^\d{4}-\d{2}-\d{2}$/) ? "date" : "string");
    return;
  }
  setCell(document, sheetData, `L${rowIndex}`, transaction.description, "string");
  setCell(document, sheetData, `M${rowIndex}`, transaction.installment?.total ?? transaction.installment?.label, transaction.installment?.total != null ? "number" : "string");
  setCell(document, sheetData, `N${rowIndex}`, transaction.card, "string");
  setCell(document, sheetData, `O${rowIndex}`, transaction.amount, "number");
  const paymentUntil = transaction.paymentUntil;
  setCell(document, sheetData, `Q${rowIndex}`, paymentUntil, paymentUntil?.match(/^\d{4}-\d{2}-\d{2}$/) ? "date" : "string");
}

function areaColumns(area: TransactionArea): string[] {
  if (area === "monthly") return ["A", "B", "C", "D"];
  if (area === "active-installment") return ["A", "B", "C", "D", "E"];
  return ["L", "M", "N", "O", "P", "Q"];
}

async function sheetPathMap(zip: JSZip): Promise<Map<string, string>> {
  const workbookXml = await zip.file("xl/workbook.xml")?.async("text");
  const relsXml = await zip.file("xl/_rels/workbook.xml.rels")?.async("text");
  if (!workbookXml || !relsXml) throw new Error("O arquivo Excel está incompleto.");
  const workbook = parseXml(workbookXml);
  const rels = parseXml(relsXml);
  const targets = new Map<string, string>();
  for (const relation of Array.from(rels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))) {
    targets.set(relation.getAttribute("Id") ?? "", relation.getAttribute("Target") ?? "");
  }
  const result = new Map<string, string>();
  for (const sheet of Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "sheet"))) {
    const id = sheet.getAttributeNS(REL_NS, "id") ?? sheet.getAttribute("r:id") ?? "";
    const target = targets.get(id);
    if (target) result.set(sheet.getAttribute("name") ?? "", `xl/${target.replace(/^\//, "")}`);
  }
  return result;
}

function updateCalculationProperties(xml: string): string {
  const document = parseXml(xml);
  const calcPr = document.getElementsByTagNameNS(MAIN_NS, "calcPr")[0];
  if (calcPr) {
    calcPr.setAttribute("calcMode", "auto");
    calcPr.setAttribute("fullCalcOnLoad", "1");
    calcPr.setAttribute("forceFullCalc", "1");
  }
  return serializeXml(document);
}

// The second template reserves pairs H60:H61, H63:H64, ... for personal totals.
function updatePeople(document: Document, items: Transaction[], strings: string[]) {
  const data = getSheetData(document);
  const cells = new Map<number, Element>();
  for (const cell of Array.from(data.getElementsByTagNameNS(MAIN_NS, "c"))) {
    const ref = cell.getAttribute("r") ?? "";
    if (/^H\d+$/.test(ref)) cells.set(rowNumber(ref), cell as unknown as Element);
  }
  let titleStyle: string | null = null;
  let amountStyle: string | null = null;
  for (const [row, cell] of cells) {
    if (row < 60 || (row - 60) % 3 !== 0) continue;
    const text = cell.getAttribute("t") === "s" ? strings[Number(cell.textContent)] : cell.textContent;
    if (!/^TOTAL\s+/i.test(text?.trim() ?? "")) continue;
    const amount = cells.get(row + 1);
    titleStyle ??= cell.getAttribute("s");
    amountStyle ??= amount?.getAttribute("s") ?? null;
    removeElement(cell);
    if (amount) removeElement(amount);
    cells.delete(row);
    cells.delete(row + 1);
  }
  let row = 60;
  for (const person of personSummary(items).people) {
    while (cells.get(row)?.hasChildNodes() || cells.get(row + 1)?.hasChildNodes()) row += 3;
    setCell(document, data, "H" + row, "TOTAL " + person.name.toLocaleUpperCase("pt-BR"), "string");
    setCell(document, data, "H" + (row + 1), person.cents / 100, "number");
    if (titleStyle) ensureCell(document, ensureRow(document, data, row), "H" + row).setAttribute("s", titleStyle);
    if (amountStyle) ensureCell(document, ensureRow(document, data, row + 1), "H" + (row + 1)).setAttribute("s", amountStyle);
    row += 3;
  }
}

export async function exportWorkbook(
  originalBuffer: ArrayBuffer,
  profile: WorkbookProfile,
  original: Transaction[],
  current: Transaction[],
): Promise<ArrayBuffer> {
  const newMonthlySheets = pendingMonthlySheets(profile);
  if (profile.model !== 2 && countChanges(current, original) === 0 && newMonthlySheets.length === 0) return originalBuffer.slice(0);
  const zip = await JSZip.loadAsync(originalBuffer);
  await addPendingMonthlySheets(zip, profile);
  const paths = await sheetPathMap(zip);
  const documents = new Map<string, Document>();
  const getDocument = async (sheetName: string): Promise<Document> => {
    const existing = documents.get(sheetName);
    if (existing) return existing;
    const path = paths.get(sheetName);
    const xml = path ? await zip.file(path)?.async("text") : undefined;
    if (!path || !xml) throw new Error(`Não foi possível localizar a aba “${sheetName}” no arquivo.`);
    const document = parseXml(xml);
    documents.set(sheetName, document);
    return document;
  };

  const currentById = new Map(current.map((item) => [item.id, item]));
  const second = profile.model === 2;
  const relocated = new Set<string>();
  for (const before of original) {
    if (!before.origin) continue;
    const after = currentById.get(before.id);
    if (!after) {
      const document = await getDocument(before.origin.sheetName);
      clearRange(document, second ? ["B", "C", "D", "E", "F"] : areaColumns(before.origin.area), before.origin.row);
    } else if (transactionSignature(before) !== transactionSignature(after)) {
      const targetSheetName = after.area === "monthly"
        ? profile.monthlySheets.find((sheet) => sheet.competence === after.competence)?.name
        : profile.installmentSheetName;
      const moved = targetSheetName !== before.origin.sheetName || after.area !== before.origin.area;
      const document = await getDocument(before.origin.sheetName);
      if (moved) {
        clearRange(document, second ? ["B", "C", "D", "E", "F"] : areaColumns(before.origin.area), before.origin.row);
        relocated.add(after.id);
      } else {
        patchTransaction(document, after, before.origin.row, second);
      }
    }
  }

  const maxRows = new Map<string, number>();
  if (second) {
    for (const sheet of profile.monthlySheets) maxRows.set(sheet.name + "|monthly", sheet.lastTransactionRow);
  }
  for (const item of original) {
    if (!item.origin) continue;
    const key = `${item.origin.sheetName}|${item.origin.area}`;
    maxRows.set(key, Math.max(maxRows.get(key) ?? 2, item.origin.row));
  }
  for (const item of current.filter((transaction) => !transaction.origin || relocated.has(transaction.id))) {
    const sheetName = item.area === "monthly"
      ? profile.monthlySheets.find((sheet) => sheet.competence === item.competence)?.name
      : profile.installmentSheetName;
    if (!sheetName) throw new Error(`A planilha não possui uma aba para a competência ${item.competence ?? "informada"}.`);
    const key = `${sheetName}|${item.area}`;
    const row = (maxRows.get(key) ?? 2) + 1;
    maxRows.set(key, row);
    const document = await getDocument(sheetName);
    patchTransaction(document, item, row, second);
  }

  if (second) {
    const xml = await zip.file("xl/sharedStrings.xml")?.async("text");
    const strings = xml ? Array.from(parseXml(xml).getElementsByTagNameNS(MAIN_NS, "si"), node => node.textContent ?? "") : [];
    for (const sheet of profile.monthlySheets) {
      const items = current.filter(item => item.area === "monthly" && item.competence === sheet.competence);
      updatePeople(await getDocument(sheet.name), items, strings);
    }
  }

  for (const [sheetName, document] of documents) {
    const path = paths.get(sheetName);
    if (path) zip.file(path, serializeXml(document));
  }
  const workbookXml = await zip.file("xl/workbook.xml")?.async("text");
  if (workbookXml) zip.file("xl/workbook.xml", updateCalculationProperties(workbookXml));
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

export function updatedFileName(fileName: string): string {
  const match = fileName.match(/^(.*?)(\.[^.]+)$/);
  return match ? `${match[1]}-atualizado${match[2]}` : `${fileName}-atualizado.xlsx`;
}
