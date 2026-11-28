import { parseRef } from './colref';
import type { CellData, CellValue, Item, Shop, WorkbookModel } from './model';
import { applyTint, isDarkRgb, parseThemeScheme, type ThemeScheme } from './theme';
import { findEntry, readText, readZip } from './zip';
import { childElements, firstChild, parseXml } from './xml';

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CODE_COLUMN = 2;
const CATEGORY_COLUMN = 1;
const NAME_JP_COLUMN = 3;
const NAME_ZH_COLUMN = 4;
const UNIT_COLUMN = 5;
const MULTIPLE_COLUMN = 6;

interface RowData {
  row: number;
  hidden: boolean;
  cells: Map<number, CellData>;
}

export interface StyleInfo {
  darkFill: Set<number>;
  textFormat: Set<number>;
  styleFill: number[];
  styleNumFmt: number[];
}

function parseStyles(archive: ReturnType<typeof readZip>, theme: ThemeScheme): StyleInfo {
  const empty: StyleInfo = {
    darkFill: new Set(),
    textFormat: new Set(),
    styleFill: [],
    styleNumFmt: [],
  };
  const path = findEntry(archive, 'styles.xml');
  if (!path) return empty;
  const text = readText(archive, path);
  if (!text) return empty;

  const doc = parseXml(text);
  const root = doc.documentElement;

  const textFormat = new Set<number>();
  const numFmts = childElements(root, 'numFmts')[0];
  if (numFmts) {
    for (const fmt of childElements(numFmts, 'numFmt')) {
      const id = Number(fmt.getAttribute('numFmtId'));
      const code = fmt.getAttribute('formatCode') ?? '';
      if (Number.isFinite(id) && code.trim() === '@') textFormat.add(id);
    }
  }
  textFormat.add(49);

  const darkFill = new Set<number>();
  const fills = childElements(root, 'fills')[0];
  if (fills) {
    let index = 0;
    for (const fill of childElements(fills, 'fill')) {
      const pattern = firstChild(fill, 'patternFill');
      const patternType = pattern?.getAttribute('patternType') ?? 'none';
      if (pattern && patternType !== 'none') {
        const fg = firstChild(pattern, 'fgColor');
        if (fg) {
          const rgb = fg.getAttribute('rgb');
          const themeIndex = fg.getAttribute('theme');
          const tintAttr = fg.getAttribute('tint');
          const tint = tintAttr === null ? null : Number(tintAttr);
          let hex: string | null = null;
          if (rgb) {
            const clean = rgb.replace(/^#/, '').toUpperCase();
            hex = clean.length === 8 ? clean.slice(2) : clean;
          } else if (themeIndex !== null) {
            hex = theme[Number(themeIndex)] ?? null;
          }
          if (hex) {
            const resolved = applyTint(hex, tint !== null && Number.isFinite(tint) ? tint : null);
            if (isDarkRgb(resolved)) darkFill.add(index);
          }
        }
      }
      index += 1;
    }
  }

  const styleFill: number[] = [];
  const styleNumFmt: number[] = [];
  const cellXfs = childElements(root, 'cellXfs')[0];
  if (cellXfs) {
    for (const xf of childElements(cellXfs, 'xf')) {
      styleFill.push(Number(xf.getAttribute('fillId') ?? 0));
      styleNumFmt.push(Number(xf.getAttribute('numFmtId') ?? 0));
    }
  }

  return { darkFill, textFormat, styleFill, styleNumFmt };
}

function readTheme(archive: ReturnType<typeof readZip>): ThemeScheme {
  const path = findEntry(archive, 'theme1.xml');
  if (!path) return parseThemeScheme(null);
  return parseThemeScheme(readText(archive, path));
}

function collectText(node: Element, out: string[]): void {
  const children = node.childNodes;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (child.nodeType !== 1) continue;
    const el = child as Element;
    const name = el.localName ?? el.nodeName;
    if (name === 'rPh') continue;
    if (name === 't') {
      out.push(el.textContent ?? '');
      continue;
    }
    collectText(el, out);
  }
}

function inlineText(node: Element | null): string {
  if (!node) return '';
  const out: string[] = [];
  collectText(node, out);
  return out.join('');
}

function readSharedStrings(archive: ReturnType<typeof readZip>): string[] {
  const path = findEntry(archive, 'sharedStrings.xml');
  if (!path) return [];
  const text = readText(archive, path);
  if (!text) return [];
  const doc = parseXml(text);
  const out: string[] = [];
  for (const si of childElements(doc.documentElement, 'si')) {
    out.push(inlineText(si));
  }
  return out;
}

function resolvePath(base: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = `${base}/${target}`.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function relationshipId(el: Element): string | null {
  const viaNs = el.getAttributeNS?.(REL_NS, 'id');
  if (viaNs) return viaNs;
  return el.getAttribute('r:id') ?? el.getAttribute('id');
}

export function resolveSheetPath(archive: ReturnType<typeof readZip>): { path: string; name: string } {
  const wbPath = findEntry(archive, 'workbook.xml');
  if (!wbPath) throw new Error('找不到 workbook.xml，這可能不是有效的 xlsx 檔案');
  const wbText = readText(archive, wbPath);
  if (!wbText) throw new Error('無法讀取 workbook.xml');
  const wbDoc = parseXml(wbText);
  const sheetsHolder = childElements(wbDoc.documentElement, 'sheets')[0];
  if (!sheetsHolder) throw new Error('workbook.xml 沒有工作表');
  const sheetEl = childElements(sheetsHolder, 'sheet')[0];
  if (!sheetEl) throw new Error('workbook.xml 沒有工作表');
  const name = sheetEl.getAttribute('name') ?? 'Sheet1';
  const rid = relationshipId(sheetEl);

  const base = wbPath.includes('/') ? wbPath.slice(0, wbPath.lastIndexOf('/')) : '';
  const relsPath = `${base}/_rels/${wbPath.slice(base.length + 1)}.rels`;
  const relsText = readText(archive, relsPath);

  if (relsText && rid) {
    const relsDoc = parseXml(relsText);
    for (const rel of childElements(relsDoc.documentElement, 'Relationship')) {
      if (rel.getAttribute('Id') !== rid) continue;
      const target = rel.getAttribute('Target');
      if (!target) continue;
      return { path: resolvePath(base, target), name };
    }
  }

  const fallback = findEntry(archive, 'worksheets/sheet1.xml');
  if (!fallback) throw new Error('找不到工作表 XML');
  return { path: fallback, name };
}

function parseCell(
  el: Element,
  shared: string[],
  styles: StyleInfo,
): { ref: string; data: CellData } | null {
  const ref = el.getAttribute('r');
  if (!ref) return null;
  const type = el.getAttribute('t');
  const styleId = el.getAttribute('s');
  const formulaEl = firstChild(el, 'f');
  const valueEl = firstChild(el, 'v');
  const formula = formulaEl ? formulaEl.textContent : null;
  const raw = valueEl ? (valueEl.textContent ?? null) : null;

  let value: CellValue = null;
  if (type === 's') {
    if (raw !== null) {
      const index = Number(raw);
      value = Number.isFinite(index) ? (shared[index] ?? null) : null;
    }
  } else if (type === 'inlineStr') {
    value = inlineText(firstChild(el, 'is'));
  } else if (type === 'str') {
    value = raw;
  } else if (type === 'b') {
    value = raw === '1';
  } else if (type === 'e') {
    value = raw;
  } else if (raw !== null && raw !== '') {
    const num = Number(raw);
    value = Number.isFinite(num) ? num : raw;
  }

  const styleIndex = styleId === null ? 0 : Number(styleId);
  const fillId = styles.styleFill[styleIndex] ?? 0;
  const numFmtId = styles.styleNumFmt[styleIndex] ?? 0;
  const dark = styles.darkFill.has(fillId);
  const textFormat = styles.textFormat.has(numFmtId);

  return {
    ref,
    data: { ref, value, raw, formula, styleId, dark, fillId, numFmtId, textFormat },
  };
}

function parseRows(
  sheetDoc: Document,
  shared: string[],
  styles: StyleInfo,
): Map<number, RowData> {
  const rows = new Map<number, RowData>();
  const sheetData = childElements(sheetDoc.documentElement, 'sheetData')[0];
  if (!sheetData) return rows;

  for (const rowEl of childElements(sheetData, 'row')) {
    const rowAttr = rowEl.getAttribute('r');
    const rowNum = rowAttr ? Number(rowAttr) : rows.size + 1;
    const hidden = rowEl.getAttribute('hidden') === '1';
    const cells = new Map<number, CellData>();
    let cursor = 0;
    for (const cellEl of childElements(rowEl, 'c')) {
      const ref = cellEl.getAttribute('r');
      let col: number;
      if (ref) {
        col = parseRef(ref).col;
      } else {
        col = cursor + 1;
      }
      cursor = col;
      const parsed = parseCell(cellEl, shared, styles);
      if (!parsed) continue;
      cells.set(col, parsed.data);
    }
    rows.set(rowNum, { row: rowNum, hidden, cells });
  }
  return rows;
}

function textOf(row: RowData | undefined, col: number): string {
  if (!row) return '';
  const cell = row.cells.get(col);
  if (!cell) return '';
  if (cell.value === null) return '';
  if (typeof cell.value === 'string') return cell.value;
  if (typeof cell.value === 'number') return cell.raw ?? String(cell.value);
  return String(cell.value);
}

function trimmed(row: RowData | undefined, col: number): string {
  return textOf(row, col).trim();
}

function findHeaderRow(rows: Map<number, RowData>): number {
  const sorted = [...rows.keys()].sort((a, b) => a - b);
  for (const rowNum of sorted) {
    const row = rows.get(rowNum);
    if (!row) continue;
    const values = [...row.cells.keys()].map((col) => trimmed(row, col));
    if (values.includes('早貨') && values.includes('Total')) return rowNum;
  }
  throw new Error('找不到欄名列（需要包含「早貨」及「Total」）');
}

function detectShops(rows: Map<number, RowData>, headerRow: number): Shop[] {
  const header = rows.get(headerRow);
  if (!header) throw new Error('欄名列不存在');
  const cols = [...header.cells.keys()].sort((a, b) => a - b);
  const shops: Shop[] = [];
  for (const col of cols) {
    if (trimmed(header, col) !== '早貨') continue;
    if (trimmed(header, col + 1) !== '午貨') continue;
    if (trimmed(header, col + 2) !== '加/減') continue;
    if (trimmed(header, col + 3) !== 'Total') continue;
    const code = trimmed(rows.get(headerRow - 2), col) || trimmed(rows.get(headerRow - 1), col);
    const id = trimmed(rows.get(headerRow - 1), col + 3) || code;
    shops.push({
      id,
      code,
      earlyCol: col,
      noonCol: col + 1,
      adjCol: col + 2,
      totalCol: col + 3,
    });
  }
  if (shops.length === 0) throw new Error('找不到任何店鋪欄位（早貨/午貨/加/減/Total）');
  return shops;
}

function detectItems(rows: Map<number, RowData>, headerRow: number): Item[] {
  const items: Item[] = [];
  const sorted = [...rows.keys()].filter((r) => r > headerRow).sort((a, b) => a - b);
  for (const rowNum of sorted) {
    const row = rows.get(rowNum);
    if (!row) continue;
    const code = textOf(row, CODE_COLUMN).trim();
    const nameJp = textOf(row, NAME_JP_COLUMN).trim();
    const nameZh = textOf(row, NAME_ZH_COLUMN).trim();
    const category = textOf(row, CATEGORY_COLUMN).trim();
    if (code === '' && nameJp === '' && nameZh === '') continue;
    const cells: Record<number, CellData> = {};
    for (const [col, cell] of row.cells) cells[col] = cell;
    const multipleCell = row.cells.get(MULTIPLE_COLUMN);
    const multiple =
      multipleCell && typeof multipleCell.value === 'number' ? multipleCell.value : null;
    items.push({
      row: rowNum,
      category,
      code,
      nameJp,
      nameZh,
      unit: textOf(row, UNIT_COLUMN).trim(),
      multiple,
      hidden: row.hidden,
      cells,
    });
  }
  return items;
}

export function parseWorkbook(bytes: Uint8Array, fileName: string): WorkbookModel {
  const archive = readZip(bytes);
  const { path: sheetPath, name: sheetName } = resolveSheetPath(archive);
  const sheetText = readText(archive, sheetPath);
  if (!sheetText) throw new Error(`無法讀取工作表: ${sheetPath}`);
  const shared = readSharedStrings(archive);
  const theme = readTheme(archive);
  const styles = parseStyles(archive, theme);
  const sheetDoc = parseXml(sheetText);
  const rows = parseRows(sheetDoc, shared, styles);
  const headerRow = findHeaderRow(rows);
  const shops = detectShops(rows, headerRow);
  const items = detectItems(rows, headerRow);

  return {
    fileName,
    bytes,
    sheetPath,
    sheetName,
    headerRow,
    shops,
    items,
    codeColumn: CODE_COLUMN,
    stylesPath: findEntry(archive, 'styles.xml'),
  };
}
