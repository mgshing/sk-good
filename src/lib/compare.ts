import { estimateTotal, parseQuantity } from './calc';
import { numberAt, textValueAt, type Item, type Shop, type WorkbookModel } from './model';
import { selectShop } from './select';

export interface RefValues {
  row: number;
  early: number | null;
  noon: number | null;
  adj: number | null;
  total: number | null;
  adjText: string | null;
}

export type RefMap = Map<string, RefValues>;

export interface CurrentValues {
  early: number | null;
  noon: number | null;
  adj: number | null;
  total: number | null;
}

function refValuesOf(item: Item, shop: Shop, edits?: Map<string, string>): RefValues {
  const adjCell = item.cells[shop.adjCol];
  const adjRef = adjCell?.ref ?? null;
  const adjText = textValueAt(item, shop.adjCol);
  const early = numberAt(item, shop.earlyCol);
  const noon = numberAt(item, shop.noonCol);

  let adj: number | null = numberAt(item, shop.adjCol);
  let total: number | null = numberAt(item, shop.totalCol);

  if (edits && adjRef && edits.has(adjRef)) {
    const edited = edits.get(adjRef) ?? '';
    const parsed = parseQuantity(edited);
    const nextAdj = parsed ?? 0;
    if (!adjCell || !adjCell.formula) {
      adj = parsed;
      total = estimateTotal(early, noon, nextAdj, item.multiple);
    }
  }

  return {
    row: item.row,
    early,
    noon,
    adj,
    total,
    adjText,
  };
}

export function buildRefMap(
  model: WorkbookModel,
  shopId: string,
  edits?: Map<string, string>,
): RefMap {
  const map: RefMap = new Map();
  const shop = model.shops.find((s) => s.id === shopId);
  if (!shop) return map;
  const { best } = selectShop(model.items, shop);
  for (const [code, item] of best) {
    map.set(code, refValuesOf(item, shop, edits));
  }
  return map;
}

export function hasShop(model: WorkbookModel | null, shopId: string): boolean {
  if (!model) return false;
  return model.shops.some((s) => s.id === shopId);
}

export function diffOf(current: number | null, reference: number | null): number | null {
  if (current === null || reference === null) return null;
  return Number((reference - current).toFixed(10));
}

export interface RowDiff {
  early: number | null;
  noon: number | null;
  adj: number | null;
  total: number | null;
  any: boolean;
}

export function rowDiff(current: CurrentValues, reference: RefValues): RowDiff {
  const early = diffOf(current.early, reference.early);
  const noon = diffOf(current.noon, reference.noon);
  const adj = diffOf(current.adj, reference.adj);
  const total = diffOf(current.total, reference.total);
  const any = [early, noon, adj, total].some((d) => d !== null && d !== 0);
  return { early, noon, adj, total, any };
}

export function adoptedAdjText(reference: RefValues): string | null {
  if (reference.adjText !== null) {
    const parsed = parseQuantity(reference.adjText);
    return parsed === null ? null : String(parsed);
  }
  if (reference.adj === null) return '';
  return String(reference.adj);
}
