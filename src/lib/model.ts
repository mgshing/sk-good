export type CellValue = number | string | boolean | null;

export interface CellData {
  ref: string;
  value: CellValue;
  raw: string | null;
  formula: string | null;
  styleId: string | null;
  dark: boolean;
  fillId: number;
  numFmtId: number;
  textFormat: boolean;
}

export interface Shop {
  id: string;
  code: string;
  earlyCol: number;
  noonCol: number;
  adjCol: number;
  totalCol: number;
}

export interface Item {
  row: number;
  category: string;
  code: string;
  nameJp: string;
  nameZh: string;
  unit: string;
  multiple: number | null;
  hidden: boolean;
  cells: Record<number, CellData>;
}

export interface WorkbookModel {
  fileName: string;
  bytes: Uint8Array;
  sheetPath: string;
  sheetName: string;
  headerRow: number;
  shops: Shop[];
  items: Item[];
  codeColumn: number;
  stylesPath: string | null;
}

export function cellAt(item: Item, col: number): CellData | undefined {
  return item.cells[col];
}

export function numberAt(item: Item, col: number): number | null {
  const cell = item.cells[col];
  if (!cell) return null;
  return typeof cell.value === 'number' ? cell.value : null;
}

export function textAt(item: Item, col: number): string {
  const cell = item.cells[col];
  if (!cell) return '';
  if (cell.value === null) return '';
  return String(cell.value);
}

export function isDarkCell(item: Item, col: number): boolean {
  const cell = item.cells[col];
  return cell ? cell.dark : false;
}

export function textValueAt(item: Item, col: number): string | null {
  const cell = item.cells[col];
  if (!cell) return null;
  if (typeof cell.value !== 'string') return null;
  const trimmed = cell.value.trim();
  return trimmed === '' ? null : cell.value;
}

export function isEditable(item: Item, shop: Shop): boolean {
  if (item.hidden) return false;
  if (item.code === '') return false;
  const adj = item.cells[shop.adjCol];
  if (adj) {
    if (adj.formula) return false;
    if (adj.dark) return false;
  }
  if (isDarkCell(item, shop.totalCol)) return false;
  if (textValueAt(item, shop.adjCol) !== null) return false;
  return true;
}

export function adjRef(item: Item, shop: Shop): string {
  return `${colLetter(shop.adjCol)}${item.row}`;
}

export function totalRef(item: Item, shop: Shop): string {
  return `${colLetter(shop.totalCol)}${item.row}`;
}

export function colLetter(index: number): string {
  let n = index;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}
