import { estimateTotal, parseQuantity, rawTotal } from './calc';
import { parseRef } from './colref';
import { colLetter, numberAt, type Item, type Shop, type WorkbookModel } from './model';
import { findEntry, readText, readZip, writeText, writeZip } from './zip';
import { childElements, firstChild, parseXml, serializeXml } from './xml';

export interface ChangeSet {
  values: Map<string, number | null>;
  invalid: string[];
}

const SIGNED_FORMAT = '+0;-0;0';

function originalValues(model: WorkbookModel): Map<string, number | null> {
  const map = new Map<string, number | null>();
  for (const item of model.items) {
    for (const key of Object.keys(item.cells)) {
      const cell = item.cells[Number(key)];
      map.set(cell.ref, typeof cell.value === 'number' ? cell.value : null);
    }
  }
  return map;
}

export function collectChanges(
  model: WorkbookModel,
  edits: Map<string, string>,
): ChangeSet {
  const originals = originalValues(model);
  const values = new Map<string, number | null>();
  const invalid: string[] = [];

  for (const [ref, text] of edits) {
    const trimmed = text.trim();
    const next = parseQuantity(trimmed);
    if (trimmed !== '' && next === null) {
      invalid.push(ref);
      continue;
    }
    const prev = originals.has(ref) ? (originals.get(ref) ?? null) : null;
    if (next === null && prev === null) continue;
    if (next !== null && prev !== null && next === prev) continue;
    values.set(ref, next);
  }

  return { values, invalid };
}

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(15)));
}

function cellColumn(el: Element): number {
  const ref = el.getAttribute('r');
  if (!ref) return 0;
  return parseRef(ref).col;
}

function findCell(rowEl: Element, ref: string): Element | null {
  for (const cell of childElements(rowEl, 'c')) {
    if (cell.getAttribute('r') === ref) return cell;
  }
  return null;
}

function styleForColumn(sheetData: Element, col: number, targetRow: number): string | null {
  let bestStyle: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const rowEl of childElements(sheetData, 'row')) {
    const rowNumber = Number(rowEl.getAttribute('r'));
    if (!Number.isFinite(rowNumber)) continue;
    for (const cell of childElements(rowEl, 'c')) {
      if (cellColumn(cell) !== col) continue;
      const s = cell.getAttribute('s');
      if (!s) continue;
      const distance = Math.abs(rowNumber - targetRow);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestStyle = s;
      }
    }
  }
  return bestStyle;
}

function makeElement(doc: Document, name: string, reference?: Element | null): Element {
  const ns = reference?.namespaceURI ?? doc.documentElement.namespaceURI;
  if (ns) return doc.createElementNS(ns, name);
  return doc.createElement(name);
}

function insertCellInOrder(rowEl: Element, cellEl: Element, col: number): void {
  for (const existing of childElements(rowEl, 'c')) {
    if (cellColumn(existing) > col) {
      rowEl.insertBefore(cellEl, existing);
      return;
    }
  }
  rowEl.appendChild(cellEl);
}

function updateSpans(rowEl: Element, col: number): void {
  const spans = rowEl.getAttribute('spans');
  if (!spans) return;
  const [minText, maxText] = spans.split(':');
  const min = Number(minText);
  const max = Number(maxText);
  if (!Number.isFinite(min) || !Number.isFinite(max)) return;
  rowEl.setAttribute('spans', `${Math.min(min, col)}:${Math.max(max, col)}`);
}

function findOrCreateRow(doc: Document, sheetData: Element, rowNumber: number): Element {
  let previous: Element | null = null;
  for (const rowEl of childElements(sheetData, 'row')) {
    const r = Number(rowEl.getAttribute('r'));
    if (r === rowNumber) return rowEl;
    if (r > rowNumber) {
      const row = makeElement(doc, 'row', sheetData);
      row.setAttribute('r', String(rowNumber));
      sheetData.insertBefore(row, rowEl);
      return row;
    }
    previous = rowEl;
  }
  const row = makeElement(doc, 'row', sheetData);
  row.setAttribute('r', String(rowNumber));
  if (previous) sheetData.insertBefore(row, previous.nextSibling);
  else sheetData.appendChild(row);
  return row;
}

function writeNumber(doc: Document, cellEl: Element, value: number | null): void {
  cellEl.removeAttribute('t');
  for (const v of childElements(cellEl, 'v')) cellEl.removeChild(v);
  if (value !== null) {
    const vEl = makeElement(doc, 'v', cellEl);
    vEl.textContent = formatNumber(value);
    cellEl.appendChild(vEl);
  }
}

function setCellValue(doc: Document, ref: string, value: number | null, style?: string): void {
  const { row, col } = parseRef(ref);
  const sheetData = childElements(doc.documentElement, 'sheetData')[0];
  if (!sheetData) throw new Error('工作表缺少 sheetData');

  const rowEl = findOrCreateRow(doc, sheetData, row);
  let cellEl = findCell(rowEl, ref);

  if (!cellEl) {
    if (value === null && style === undefined) return;
    cellEl = makeElement(doc, 'c', rowEl);
    cellEl.setAttribute('r', ref);
    const resolved = style ?? styleForColumn(sheetData, col, row);
    if (resolved) cellEl.setAttribute('s', resolved);
    insertCellInOrder(rowEl, cellEl, col);
    updateSpans(rowEl, col);
  } else if (style !== undefined) {
    cellEl.setAttribute('s', style);
  }

  writeNumber(doc, cellEl, value);
}

function touchModified(archive: ReturnType<typeof readZip>): void {
  const corePath = findEntry(archive, 'core.xml');
  if (!corePath) return;
  const text = readText(archive, corePath);
  if (!text) return;
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const next = text.replace(
    /(<dcterms:modified[^>]*>)[^<]*(<\/dcterms:modified>)/,
    `$1${now}$2`,
  );
  if (next !== text) writeText(archive, corePath, next);
}

interface SignedStyles {
  styleMap: Map<string, string>;
}

function applySignedNumberFormat(
  archive: ReturnType<typeof readZip>,
  stylesPath: string,
  sourceStyleIds: string[],
): SignedStyles {
  const styleMap = new Map<string, string>();
  if (sourceStyleIds.length === 0) return { styleMap };

  const text = readText(archive, stylesPath);
  if (!text) return { styleMap };
  const doc = parseXml(text);
  const root = doc.documentElement;

  let maxId = 163;
  for (const m of text.matchAll(/numFmtId="(\d+)"/g)) {
    const id = Number(m[1]);
    if (Number.isFinite(id) && id > maxId) maxId = id;
  }
  const newFmtId = maxId + 1;

  let numFmts = childElements(root, 'numFmts')[0];
  if (!numFmts) {
    numFmts = makeElement(doc, 'numFmts', root);
    numFmts.setAttribute('count', '0');
    const fonts = childElements(root, 'fonts')[0];
    if (fonts) root.insertBefore(numFmts, fonts);
    else root.appendChild(numFmts);
  }
  const fmt = makeElement(doc, 'numFmt', numFmts);
  fmt.setAttribute('numFmtId', String(newFmtId));
  fmt.setAttribute('formatCode', SIGNED_FORMAT);
  numFmts.appendChild(fmt);
  numFmts.setAttribute('count', String(childElements(numFmts, 'numFmt').length));

  const cellXfs = childElements(root, 'cellXfs')[0];
  if (!cellXfs) return { styleMap };

  const xfs = childElements(cellXfs, 'xf');
  const unique = [...new Set(sourceStyleIds)];
  unique.sort((a, b) => Number(a) - Number(b));

  for (const styleId of unique) {
    const index = Number(styleId);
    const source = xfs[index];
    if (!source) continue;
    const clone = source.cloneNode(true) as Element;
    clone.setAttribute('numFmtId', String(newFmtId));
    clone.setAttribute('applyNumberFormat', '1');
    cellXfs.appendChild(clone);
    styleMap.set(styleId, String(xfs.length + unique.indexOf(styleId)));
  }

  cellXfs.setAttribute('count', String(childElements(cellXfs, 'xf').length));
  writeText(archive, stylesPath, serializeXml(doc));

  return { styleMap };
}

function cellIndex(doc: Document): Map<string, Element> {
  const map = new Map<string, Element>();
  const sheetData = childElements(doc.documentElement, 'sheetData')[0];
  if (!sheetData) return map;
  for (const rowEl of childElements(sheetData, 'row')) {
    for (const cell of childElements(rowEl, 'c')) {
      const ref = cell.getAttribute('r');
      if (ref) map.set(ref, cell);
    }
  }
  return map;
}

function fiveShopIds(model: WorkbookModel, index: Map<string, Element>): Set<string> {
  const byColumn = new Map<number, string>();
  for (const shop of model.shops) byColumn.set(shop.totalCol, shop.id);

  for (let row = 1; row <= 200; row += 1) {
    const cell = index.get(`G${row}`);
    if (!cell) continue;
    const f = firstChild(cell, 'f');
    const text = f?.textContent ?? '';
    const m = /SUM\(([^)]*)\)/.exec(text);
    if (!m) continue;
    const ids = new Set<string>();
    for (const part of m[1].split(',')) {
      const colText = part.trim().replace(/\d+$/, '');
      if (!colText) continue;
      const id = byColumn.get(parseRef(`${colText}1`).col);
      if (id) ids.add(id);
    }
    if (ids.size > 0) return ids;
  }
  return new Set();
}

function adjIndex(model: WorkbookModel): Map<string, { item: Item; shop: Shop }> {
  const map = new Map<string, { item: Item; shop: Shop }>();
  for (const item of model.items) {
    for (const shop of model.shops) {
      const cell = item.cells[shop.adjCol];
      if (cell) map.set(cell.ref, { item, shop });
    }
  }
  return map;
}

function readableNumericCell(cell: Element | undefined): number | null {
  if (!cell) return null;
  const hasFormula = firstChild(cell, 'f') !== null;
  const v = firstChild(cell, 'v');
  if (!hasFormula || !v) return null;
  const n = Number(v.textContent ?? '');
  return Number.isFinite(n) ? n : null;
}

function setCachedValue(
  doc: Document,
  cell: Element | undefined,
  value: number,
): void {
  if (!cell) return;
  if (firstChild(cell, 'f') === null) return;
  writeNumber(doc, cell, value);
}

export function exportWorkbook(
  model: WorkbookModel,
  changes: Map<string, number | null>,
): Uint8Array {
  if (changes.size === 0) return model.bytes;

  const archive = readZip(model.bytes);
  const sheetText = readText(archive, model.sheetPath);
  if (!sheetText) throw new Error(`無法讀取工作表: ${model.sheetPath}`);

  const doc = parseXml(sheetText);
  const index = cellIndex(doc);
  const adjustables = adjIndex(model);
  const five = fiveShopIds(model, index);

  const hiddenRows = model.items.filter((i) => i.hidden).map((i) => i.row);
  const firstHiddenRow = hiddenRows.length > 0 ? Math.min(...hiddenRows) : Number.MAX_SAFE_INTEGER;
  const firstItemRow = Math.min(...model.items.map((i) => i.row));

  const styleIds: string[] = [];
  const restyle: string[] = [];
  for (const [ref, cellEl] of index) {
    const { row } = parseRef(ref);
    if (row < firstItemRow || row >= firstHiddenRow) continue;
    const col = cellColumn(cellEl);
    if (!model.shops.some((s) => s.adjCol === col)) continue;
    restyle.push(ref);
    const s = cellEl.getAttribute('s');
    if (s) styleIds.push(s);
  }

  const styled = model.stylesPath
    ? applySignedNumberFormat(archive, model.stylesPath, styleIds)
    : { styleMap: new Map<string, string>() };

  const hDelta = new Map<number, number>();
  const gDelta = new Map<number, number>();

  for (const [ref, value] of changes) {
    setCellValue(doc, ref, value);
    const entry = adjustables.get(ref);
    if (!entry) continue;
    const { item, shop } = entry;

    const early = numberAt(item, shop.earlyCol);
    const noon = numberAt(item, shop.noonCol);
    const oldAdj = numberAt(item, shop.adjCol) ?? 0;
    const newAdj = value ?? 0;

    const oldTotal = numberAt(item, shop.totalCol) ?? rawTotal(early, noon, oldAdj, item.multiple);
    const newTotal = estimateTotal(early, noon, newAdj, item.multiple);
    const delta = Number((newTotal - oldTotal).toFixed(10));
    if (delta === 0) continue;

    setCellValue(doc, `${colLetter(shop.totalCol)}${item.row}`, newTotal);

    hDelta.set(item.row, (hDelta.get(item.row) ?? 0) + delta);
    if (five.has(shop.id)) {
      gDelta.set(item.row, (gDelta.get(item.row) ?? 0) + delta);
    }
  }

  for (const ref of restyle) {
    const cellEl = index.get(ref);
    if (!cellEl) continue;
    const oldStyle = cellEl.getAttribute('s');
    const mapped = oldStyle ? styled.styleMap.get(oldStyle) : undefined;
    if (mapped) cellEl.setAttribute('s', mapped);
  }

  const freshIndex = cellIndex(doc);
  for (const [row, delta] of hDelta) {
    const cell = freshIndex.get(`H${row}`);
    const current = readableNumericCell(cell);
    if (current === null || !cell) continue;
    setCachedValue(doc, cell, Number((current + delta).toFixed(10)));
  }
  for (const [row, delta] of gDelta) {
    const cell = freshIndex.get(`G${row}`);
    const current = readableNumericCell(cell);
    if (current === null || !cell) continue;
    setCachedValue(doc, cell, Number((current + delta).toFixed(10)));
  }

  writeText(archive, model.sheetPath, serializeXml(doc));
  touchModified(archive);

  return writeZip(archive);
}
