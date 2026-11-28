import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { estimateTotal, parseQuantity, rawTotal } from '../src/lib/calc';
import { isEditable, numberAt } from '../src/lib/model';
import { parseWorkbook } from '../src/lib/parse';
import { rowsForShop } from '../src/lib/select';

const fixturePath = fileURLToPath(new URL('./fixtures/sample.xlsx', import.meta.url));
const bytes = new Uint8Array(readFileSync(fixturePath));
const model = parseWorkbook(bytes, 'sample.xlsx');

describe('parseWorkbook', () => {
  it('找到正確的工作表與欄名列', () => {
    expect(model.sheetName).toBe('食材一覧');
    expect(model.sheetPath).toBe('xl/worksheets/sheet1.xml');
    expect(model.headerRow).toBe(3);
  });

  it('偵測 29 間店鋪，第一間為 1001 MK', () => {
    expect(model.shops).toHaveLength(29);
    expect(model.shops[0].id).toBe('1001');
    expect(model.shops[0].code).toBe('MK');
    expect(model.shops[28].id).toBe('1029');
    expect(model.shops[28].code).toBe('SW');
  });

  it('店鋪欄位偏移正確（早貨/午貨/加減/Total）', () => {
    const mk = model.shops[0];
    expect(mk.earlyCol).toBe(9);
    expect(mk.noonCol).toBe(10);
    expect(mk.adjCol).toBe(11);
    expect(mk.totalCol).toBe(12);
    expect(model.shops[1].earlyCol).toBe(13);
  });

  it('可見貨品有 62 個不同貨號', () => {
    const codes = new Set(
      model.items.filter((item) => !item.hidden && item.code !== '').map((item) => item.code),
    );
    expect(codes.size).toBe(62);
  });

  it('隱藏列被標記為 hidden', () => {
    const row75 = model.items.find((item) => item.row === 75);
    expect(row75?.hidden).toBe(true);
    const row5 = model.items.find((item) => item.row === 5);
    expect(row5?.hidden).toBe(false);
  });

  it('隱藏區段標題列沒有貨號且不可編輯', () => {
    const mk = model.shops[0];
    const row75 = model.items.find((item) => item.row === 75);
    expect(row75).toBeDefined();
    expect(row75?.code).toBe('');
    expect(isEditable(row75!, mk)).toBe(false);
  });

  it('MK 顯示 6 項、TKO 顯示 62 項（重複列已去重）', () => {
    const mk = model.shops[0];
    const tko = model.shops.find((s) => s.code === 'TKO')!;
    const mkRows = rowsForShop(model.items, mk, { showHidden: false, showBlank: false });
    const tkoRows = rowsForShop(model.items, tko, { showHidden: false, showBlank: false });
    const mkItems = mkRows.filter((r) => !r.section);
    const tkoItems = tkoRows.filter((r) => !r.section);
    expect(mkItems).toHaveLength(6);
    expect(tkoItems).toHaveLength(62);
    expect(mkItems.map((r) => r.item.row)).toEqual([5, 6, 7, 8, 9, 10]);
    expect(tkoItems[0].item.row).toBe(11);
  });

  it('去重後同一貨號只出現一次', () => {
    const mk = model.shops[0];
    const rows = rowsForShop(model.items, mk, { showHidden: false, showBlank: true });
    const codes = rows.filter((r) => !r.section).map((r) => r.item.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('早貨值與檔案一致', () => {
    const mk = model.shops[0];
    const row5 = model.items.find((item) => item.row === 5)!;
    expect(numberAt(row5, mk.earlyCol)).toBe(28);
    expect(numberAt(row5, mk.noonCol)).toBe(0);
  });

  it('隱藏貨品即使有貨號也不可編輯', () => {
    const mk = model.shops[0];
    const row76 = model.items.find((item) => item.row === 76);
    expect(row76?.hidden).toBe(true);
    expect(isEditable(row76!, mk)).toBe(false);
  });
});

describe('calc', () => {
  it('CEILING 到倍數', () => {
    expect(estimateTotal(28, 0, 0, 4)).toBe(28);
    expect(estimateTotal(28, 0, 1, 4)).toBe(32);
    expect(estimateTotal(0, 0, 0, 6)).toBe(0);
    expect(estimateTotal(5, 0, 0, 10)).toBe(10);
  });

  it('負數加減不會低於 0', () => {
    expect(estimateTotal(10, 0, -3, 5)).toBe(10);
    expect(estimateTotal(10, 0, -6, 5)).toBe(5);
    expect(estimateTotal(2, 0, -5, 1)).toBe(0);
    expect(rawTotal(2, 0, -5, 1)).toBe(-3);
  });

  it('倍數為 0 或空白時直接加總', () => {
    expect(estimateTotal(7, 2, 1, 0)).toBe(10);
    expect(estimateTotal(7, 2, 1, null)).toBe(10);
  });

  it('parseQuantity 驗證輸入', () => {
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('12')).toBe(12);
    expect(parseQuantity('-3')).toBe(-3);
    expect(parseQuantity('1.5')).toBe(1.5);
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('1-2')).toBeNull();
  });
});
