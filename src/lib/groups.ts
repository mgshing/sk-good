import type { ItemGroup } from './storage';
import type { ShopRow } from './select';

let uid = 0;

export function newGroupId(): string {
  uid += 1;
  return `g${Date.now().toString(36)}-${uid}`;
}

export function createGroup(groups: ItemGroup[], name: string): ItemGroup[] {
  const trimmed = name.trim();
  if (trimmed === '') return groups;
  return [...groups, { id: newGroupId(), name: trimmed, codes: [] }];
}

export function renameGroup(groups: ItemGroup[], id: string, name: string): ItemGroup[] {
  const trimmed = name.trim();
  if (trimmed === '') return groups;
  return groups.map((g) => (g.id === id ? { ...g, name: trimmed } : g));
}

export function deleteGroup(groups: ItemGroup[], id: string): ItemGroup[] {
  return groups.filter((g) => g.id !== id);
}

export function moveGroup(groups: ItemGroup[], id: string, delta: -1 | 1): ItemGroup[] {
  const index = groups.findIndex((g) => g.id === id);
  const target = index + delta;
  if (index === -1 || target < 0 || target >= groups.length) return groups;
  const out = [...groups];
  const [entry] = out.splice(index, 1);
  out.splice(target, 0, entry);
  return out;
}

/** 加入群組；不會重複加入同一群組（同一貨品仍可屬於其他群組）。 */
export function addCode(groups: ItemGroup[], id: string, code: string): ItemGroup[] {
  return groups.map((g) =>
    g.id === id && !g.codes.includes(code) ? { ...g, codes: [...g.codes, code] } : g,
  );
}

export function removeCode(groups: ItemGroup[], id: string, code: string): ItemGroup[] {
  return groups.map((g) => (g.id === id ? { ...g, codes: g.codes.filter((c) => c !== code) } : g));
}

function syntheticSection(name: string, row: number): ShopRow {
  return {
    item: {
      row,
      category: '',
      code: '',
      nameJp: '',
      nameZh: name,
      unit: '',
      multiple: null,
      hidden: false,
      cells: {},
    },
    editable: false,
    section: true,
  };
}

/**
 * 依自訂群組重新分區：
 * - 有群組的貨品歸入其群組區塊（群組按使用者順序，群組區塊在前）
 * - 同一貨品屬多個群組時，在每個所屬群組各出現一次
 * - 可見成員為 0 的群組不顯示
 * - 未歸組貨品照原本順序（含原本的大分類標題）接在後面
 */
export function groupRowsByGroups(rows: ShopRow[], groups: ItemGroup[]): ShopRow[] {
  if (groups.length === 0) return rows;

  const codesOf = (g: ItemGroup) => new Set(g.codes);
  const out: ShopRow[] = [];
  const grouped = new Set<string>();

  let syntheticRow = 0;
  for (const g of groups) {
    if (g.codes.length === 0) continue;
    const members = rows.filter((row) => {
      if (row.section) return false;
      const has = codesOf(g).has(row.item.code);
      if (has) grouped.add(row.item.code);
      return has;
    });
    if (members.length === 0) continue;
    syntheticRow -= 1;
    out.push(syntheticSection(g.name, syntheticRow));
    out.push(...members);
  }

  // 未歸組貨品照原本順序接在後面；原本的大分類標題若底下已無未歸組貨品則不顯示
  let pendingSection: ShopRow | null = null;
  for (const row of rows) {
    if (row.section) {
      pendingSection = row;
      continue;
    }
    if (!grouped.has(row.item.code)) {
      if (pendingSection !== null) {
        out.push(pendingSection);
        pendingSection = null;
      }
      out.push(row);
    }
  }

  return out;
}

/** 群組模式搜尋候選：比對貨號/日文名/中文名，排除已成員。 */
export function groupCandidates(
  items: Array<{ code: string; nameJp: string; nameZh: string }>,
  group: ItemGroup | undefined,
  query: string,
): Array<{ code: string; nameJp: string; nameZh: string }> {
  const memberSet = group ? new Set(group.codes) : new Set<string>();
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (memberSet.has(item.code)) return false;
    if (q === '') return true;
    return (
      item.code.toLowerCase().includes(q) ||
      item.nameJp.toLowerCase().includes(q) ||
      item.nameZh.toLowerCase().includes(q)
    );
  });
}
