import { isDarkCell, isEditable, numberAt, type Item, type Shop } from './model';

export interface ShopRow {
  item: Item;
  editable: boolean;
  section: boolean;
}

export interface ShopSelection {
  best: Map<string, Item>;
  shortage: Set<string>;
}

function hasOwnValue(item: Item, shop: Shop): boolean {
  if (isDarkCell(item, shop.adjCol)) return false;
  if (numberAt(item, shop.earlyCol) !== null) return true;
  if (numberAt(item, shop.adjCol) !== null) return true;
  const noon = item.cells[shop.noonCol];
  if (noon && !noon.dark && !noon.formula && typeof noon.value === 'number') return true;
  return false;
}

function pickScore(item: Item, shop: Shop): number {
  let s = 0;
  if (numberAt(item, shop.earlyCol) !== null) s += 2;
  if (numberAt(item, shop.adjCol) !== null) s += 2;
  const noon = item.cells[shop.noonCol];
  if (noon && !noon.formula && typeof noon.value === 'number') s += 1;
  if (numberAt(item, shop.totalCol) !== null) s += 1;
  return s;
}

export function selectShop(items: Item[], shop: Shop): ShopSelection {
  const best = new Map<string, Item>();
  const scores = new Map<string, number>();
  const visibleCodes = new Set<string>();

  for (const item of items) {
    if (item.code === '') continue;
    if (!item.hidden) visibleCodes.add(item.code);
    if (isDarkCell(item, shop.adjCol)) continue;

    const score = pickScore(item, shop);
    const prev = scores.get(item.code);
    if (prev === undefined || score > prev) {
      best.set(item.code, item);
      scores.set(item.code, score);
    }
  }

  const shortage = new Set<string>();
  for (const code of visibleCodes) {
    if (!best.has(code)) shortage.add(code);
  }

  return { best, shortage };
}

export function rowsForShop(
  items: Item[],
  shop: Shop,
  options: { showHidden: boolean; showBlank: boolean },
): ShopRow[] {
  const { best, shortage } = selectShop(items, shop);
  const out: ShopRow[] = [];

  for (const item of items) {
    if (item.hidden && !options.showHidden) continue;

    if (item.code === '') {
      out.push({ item, editable: false, section: true });
      continue;
    }

    if (shortage.has(item.code)) continue;
    if (best.get(item.code) !== item) continue;
    if (!options.showBlank && !hasOwnValue(item, shop)) continue;

    out.push({ item, editable: isEditable(item, shop), section: false });
  }

  return out;
}

export function shortageCount(items: Item[], shop: Shop): number {
  return selectShop(items, shop).shortage.size;
}
