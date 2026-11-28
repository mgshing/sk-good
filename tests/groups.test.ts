import { describe, expect, it } from 'vitest';
import type { Item } from '../src/lib/model';
import type { ItemGroup } from '../src/lib/storage';
import {
  addCode,
  createGroup,
  deleteGroup,
  groupCandidates,
  groupRowsByGroups,
  moveGroup,
  removeCode,
  renameGroup,
} from '../src/lib/groups';
import type { ShopRow } from '../src/lib/select';

let nextRow = 1;

function mkItem(overrides: Partial<Item> = {}): Item {
  const row = overrides.row ?? nextRow++;
  return {
    row,
    category: '',
    code: `C${row}`,
    nameJp: '',
    nameZh: `品${row}`,
    unit: '',
    multiple: null,
    hidden: false,
    cells: {},
    ...overrides,
  };
}

function section(name: string, row?: number): ShopRow {
  return {
    item: mkItem({
      row: row ?? nextRow++,
      code: '',
      category: name,
      nameJp: name,
      nameZh: '',
    }),
    editable: false,
    section: true,
  };
}

function itemRow(code: string, overrides: Partial<Item> = {}): ShopRow {
  return { item: mkItem({ code, ...overrides }), editable: true, section: false };
}

const g = (id: string, name: string, codes: string[]): ItemGroup => ({ id, name, codes });

const codesOf = (rows: ShopRow[]) =>
  rows.filter((r) => !r.section).map((r) => r.item.code);
const sectionsOf = (rows: ShopRow[]) =>
  rows.filter((r) => r.section).map((r) => r.item.nameJp || r.item.nameZh || r.item.category);

describe('group 純函數', () => {
  it('createGroup 忽略空白名稱', () => {
    const out = createGroup([], '  ');
    expect(out).toEqual([]);
    const out2 = createGroup([], '火鍋組');
    expect(out2).toHaveLength(1);
    expect(out2[0].name).toBe('火鍋組');
    expect(out2[0].codes).toEqual([]);
  });

  it('renameGroup 忽略空白、deleteGroup 移除指定群組', () => {
    const groups = [g('1', 'A', []), g('2', 'B', ['C1'])];
    expect(renameGroup(groups, '1', '  ')).toEqual(groups);
    expect(renameGroup(groups, '1', 'A2')[0].name).toBe('A2');
    expect(deleteGroup(groups, '1')).toEqual([g('2', 'B', ['C1'])]);
  });

  it('moveGroup 上下移與邊界', () => {
    const groups = [g('1', 'A', []), g('2', 'B', []), g('3', 'C', [])];
    expect(moveGroup(groups, '1', -1)).toEqual(groups);
    expect(moveGroup(groups, '3', 1)).toEqual(groups);
    expect(moveGroup(groups, '2', -1).map((x) => x.id)).toEqual(['2', '1', '3']);
    expect(moveGroup(groups, '2', 1).map((x) => x.id)).toEqual(['1', '3', '2']);
    expect(moveGroup(groups, '9', -1)).toEqual(groups);
  });

  it('addCode 不重複、removeCode 移除', () => {
    let groups = [g('1', 'A', ['C1'])];
    groups = addCode(groups, '1', 'C2');
    expect(groups[0].codes).toEqual(['C1', 'C2']);
    groups = addCode(groups, '1', 'C2');
    expect(groups[0].codes).toEqual(['C1', 'C2']);
    groups = removeCode(groups, '1', 'C1');
    expect(groups[0].codes).toEqual(['C2']);
  });

  it('groupCandidates 排除已成員、比對貨號與名稱', () => {
    const items = [
      { code: '100010', nameJp: '牛肉', nameZh: '牛肉片' },
      { code: '100020', nameJp: '紅茶', nameZh: '紅茶液' },
      { code: '100030', nameJp: '抹茶', nameZh: '抹茶粉' },
    ];
    const grp = g('1', 'A', ['100010']);
    expect(groupCandidates(items, grp, '').map((i) => i.code)).toEqual(['100020', '100030']);
    expect(groupCandidates(items, grp, '抹茶').map((i) => i.code)).toEqual(['100030']);
    expect(groupCandidates(items, grp, '100020').map((i) => i.code)).toEqual(['100020']);
    expect(groupCandidates(items, undefined, '').length).toBe(3);
  });
});

describe('groupRowsByGroups', () => {
  it('groups 為空時原樣返回', () => {
    const rows = [section('A'), itemRow('C1')];
    expect(groupRowsByGroups(rows, [])).toBe(rows);
  });

  it('群組區塊在前（按群組順序），未歸組照原順序在後', () => {
    const rows = [
      section('大分類A'),
      itemRow('C1'),
      itemRow('C2'),
      section('大分類B'),
      itemRow('C3'),
    ];
    const out = groupRowsByGroups(rows, [g('1', '火鍋組', ['C2']), g('2', '茶飲組', ['C3'])]);
    // 大分類B 底下唯一的 C3 已被歸入茶飲組 → 其標題不顯示
    expect(sectionsOf(out)).toEqual(['火鍋組', '茶飲組', '大分類A']);
    expect(codesOf(out)).toEqual(['C2', 'C3', 'C1']);
  });

  it('同一貨品屬多個群組時每組各出現一次', () => {
    const rows = [itemRow('C1'), itemRow('C2')];
    const out = groupRowsByGroups(rows, [
      g('1', 'A組', ['C1']),
      g('2', 'B組', ['C1', 'C2']),
    ]);
    expect(codesOf(out)).toEqual(['C1', 'C1', 'C2']);
    expect(sectionsOf(out)).toEqual(['A組', 'B組']);
  });

  it('可見成員為 0 的群組不顯示（例如成員被搜尋過濾）', () => {
    const rows = [itemRow('C1'), itemRow('C2')];
    const out = groupRowsByGroups(rows, [g('1', 'A組', ['C9']), g('2', 'B組', ['C1'])]);
    expect(sectionsOf(out)).toEqual(['B組']);
    expect(codesOf(out)).toEqual(['C1', 'C2']);
  });

  it('空群組（無成員）不顯示', () => {
    const rows = [itemRow('C1')];
    const out = groupRowsByGroups(rows, [g('1', '空組', [])]);
    expect(out).toEqual(rows);
  });

  it('原本的大分類標題若底下已無未歸組貨品則不顯示', () => {
    const rows = [
      section('大分類A'),
      itemRow('C1'),
      section('大分類B'),
      itemRow('C2'),
    ];
    const out = groupRowsByGroups(rows, [g('1', '全部', ['C1', 'C2'])]);
    expect(sectionsOf(out)).toEqual(['全部']);
    expect(codesOf(out)).toEqual(['C1', 'C2']);
  });

  it('部分成員留在未歸組時，原標題仍顯示', () => {
    const rows = [
      section('大分類A'),
      itemRow('C1'),
      itemRow('C2'),
    ];
    const out = groupRowsByGroups(rows, [g('1', '精選', ['C1'])]);
    expect(sectionsOf(out)).toEqual(['精選', '大分類A']);
    expect(codesOf(out)).toEqual(['C1', 'C2']);
  });

  it('群組名可與貨品大分類不同（純粹以 codes 決定成員）', () => {
    const rows = [
      section('CK'),
      itemRow('C1', { category: 'CK' }),
      itemRow('C2', { category: 'CK' }),
    ];
    const out = groupRowsByGroups(rows, [g('1', '火鍋組', ['C2'])]);
    expect(sectionsOf(out)).toEqual(['火鍋組', 'CK']);
    expect(codesOf(out)).toEqual(['C2', 'C1']);
  });
});
