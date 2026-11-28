import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isDarkCell } from '../src/lib/model';
import { parseWorkbook } from '../src/lib/parse';
import { rowsForShop, selectShop, shortageCount } from '../src/lib/select';

const fixturePath = fileURLToPath(new URL('./fixtures/sample.xlsx', import.meta.url));
const bytes = new Uint8Array(readFileSync(fixturePath));
const model = parseWorkbook(bytes, 'sample.xlsx');

const mk = model.shops.find((s) => s.code === 'MK')!;
const tko = model.shops.find((s) => s.code === 'TKO')!;
const ty = model.shops.find((s) => s.code === 'TY')!;

const row = (n: number) => model.items.find((i) => i.row === n)!;

describe('黑色填色偵測', () => {
  it('theme 索引正確：白色不會被誤判為深色', () => {
    expect(mk.earlyCol).toBe(9);
    const r5 = row(5);
    expect(isDarkCell(r5, mk.adjCol)).toBe(false);
    expect(isDarkCell(r5, mk.earlyCol)).toBe(false);
  });

  it('MK 第 5 列非黑、第 11 列黑', () => {
    expect(isDarkCell(row(5), mk.adjCol)).toBe(false);
    expect(isDarkCell(row(11), mk.adjCol)).toBe(true);
  });

  it('TKO 相反：第 5 列黑、第 11 列非黑', () => {
    expect(isDarkCell(row(5), tko.adjCol)).toBe(true);
    expect(isDarkCell(row(11), tko.adjCol)).toBe(false);
  });

  it('第 65 列 TY 為黑（真正缺貨）', () => {
    expect(isDarkCell(row(65), ty.adjCol)).toBe(true);
    expect(isDarkCell(row(65), ty.totalCol)).toBe(true);
  });

  it('第 65 列 MK 不是黑', () => {
    expect(isDarkCell(row(65), mk.adjCol)).toBe(false);
  });
});

describe('選列規則（以黑色填色為準）', () => {
  it('MK 的 100010 選第 5 列', () => {
    const { best } = selectShop(model.items, mk);
    expect(best.get('100010')?.row).toBe(5);
  });

  it('TKO 的 100010 選第 11 列', () => {
    const { best } = selectShop(model.items, tko);
    expect(best.get('100010')?.row).toBe(11);
  });

  it('MK 不會選到黑色的第 11–16 列', () => {
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: true });
    const itemRows = rows.filter((r) => !r.section).map((r) => r.item.row);
    expect(itemRows).not.toContain(11);
    expect(itemRows).not.toContain(16);
  });

  it('TKO 不會選到黑色的第 5–10 列', () => {
    const rows = rowsForShop(model.items, tko, { showHidden: false, showBlank: true });
    const itemRows = rows.filter((r) => !r.section).map((r) => r.item.row);
    expect(itemRows).not.toContain(5);
    expect(itemRows).not.toContain(10);
    expect(itemRows).toContain(11);
  });

  it('TY 的 801811（第 65 列）全部為黑 → 缺貨，不會顯示', () => {
    expect(shortageCount(model.items, ty)).toBe(1);
    const rows = rowsForShop(model.items, ty, { showHidden: false, showBlank: true });
    expect(rows.some((r) => r.item.row === 65)).toBe(false);
  });

  it('MK 沒有缺貨項', () => {
    expect(shortageCount(model.items, mk)).toBe(0);
  });

  it('showBlank 開啟時 MK 顯示 62 項（含空白貨品）', () => {
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: true });
    expect(rows.filter((r) => !r.section)).toHaveLength(62);
  });

  it('showBlank 關閉時只顯示有數量的貨品', () => {
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });
    expect(rows.filter((r) => !r.section)).toHaveLength(6);
  });
});