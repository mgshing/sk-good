import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  adoptedAdjText,
  buildRefMap,
  diffOf,
  hasShop,
  rowDiff,
  type RefValues,
} from '../src/lib/compare';
import { parseWorkbook } from '../src/lib/parse';

const fixturePath = fileURLToPath(new URL('./fixtures/sample.xlsx', import.meta.url));
const original = new Uint8Array(readFileSync(fixturePath));
const decoder = new TextDecoder();
const encoder = new TextEncoder();

function withAdjValues(values: Record<string, number>): Uint8Array {
  const entries = unzipSync(original);
  let sheet = decoder.decode(entries['xl/worksheets/sheet1.xml']);
  for (const [ref, value] of Object.entries(values)) {
    const selfClosing = new RegExp(`<c r="${ref}"([^>]*)/>`);
    const withBody = new RegExp(`<c r="${ref}"([^>]*)>([\\s\\S]*?)</c>`);
    if (selfClosing.test(sheet)) {
      sheet = sheet.replace(selfClosing, `<c r="${ref}"$1><v>${value}</v></c>`);
      continue;
    }
    const m = withBody.exec(sheet);
    if (!m) throw new Error(`cell ${ref} not found`);
    const inner = m[2];
    const formula = /<f[\s\S]*?<\/f>/.exec(inner)?.[0] ?? '';
    sheet = sheet.replace(withBody, `<c r="${ref}"${m[1]}>${formula}<v>${value}</v></c>`);
  }
  entries['xl/worksheets/sheet1.xml'] = encoder.encode(sheet);
  return zipSync(entries);
}

const base = parseWorkbook(original, 'sheet1.xlsx');
const changed = parseWorkbook(
  withAdjValues({ K5: 4, K6: -6, W11: 8, L5: 32, X11: 32 }),
  'sheet2.xlsx',
);

const mk = '1001';

describe('hasShop', () => {
  it('有該店號回 true', () => {
    expect(hasShop(changed, mk)).toBe(true);
  });

  it('沒有該店號回 false', () => {
    expect(hasShop(changed, '9999')).toBe(false);
  });

  it('沒有對照檔回 false', () => {
    expect(hasShop(null, mk)).toBe(false);
  });
});

describe('buildRefMap', () => {
  it('以貨號建立對照表', () => {
    const map = buildRefMap(changed, mk);
    expect(map.size).toBeGreaterThan(0);
    expect(map.has('100010')).toBe(true);
    expect(map.get('100010')?.adj).toBe(4);
  });

  it('對照檔的 Total 讀到修改後的值', () => {
    const map = buildRefMap(changed, mk);
    expect(map.get('100010')?.total).toBe(32);
  });

  it('TKO 用第 11 列（黑色填色選列）', () => {
    const map = buildRefMap(changed, '1004');
    expect(map.get('100010')?.row).toBe(11);
    expect(map.get('100010')?.adj).toBe(8);
  });

  it('不存在的店號回空表', () => {
    expect(buildRefMap(changed, '9999').size).toBe(0);
  });
});

describe('buildRefMap 套用另一份的未匯出修改', () => {
  it('沒有 edits 時使用檔案值', () => {
    const map = buildRefMap(base, mk);
    expect(map.get('100010')?.adj).toBeNull();
    expect(map.get('100010')?.total).toBe(28);
  });

  it('有 edits 時 adj 與 total 反映修改值', () => {
    const item = base.items.find((i) => i.row === 5)!;
    const shop = base.shops.find((s) => s.id === mk)!;
    const ref = item.cells[shop.adjCol]!.ref;
    const map = buildRefMap(base, mk, new Map([[ref, '8']]));
    expect(map.get('100010')?.adj).toBe(8);
    expect(map.get('100010')?.total).toBe(36);
  });

  it('edits 為負數時 total 會夾在 0 以上', () => {
    const item = base.items.find((i) => i.row === 5)!;
    const shop = base.shops.find((s) => s.id === mk)!;
    const ref = item.cells[shop.adjCol]!.ref;
    const map = buildRefMap(base, mk, new Map([[ref, '-40']]));
    expect(map.get('100010')?.adj).toBe(-40);
    expect(map.get('100010')?.total).toBe(0);
  });

  it('edits 清空時 adj 為 null', () => {
    const item = base.items.find((i) => i.row === 5)!;
    const shop = base.shops.find((s) => s.id === mk)!;
    const ref = item.cells[shop.adjCol]!.ref;
    const map = buildRefMap(base, mk, new Map([[ref, '']]));
    expect(map.get('100010')?.adj).toBeNull();
    expect(map.get('100010')?.total).toBe(28);
  });
});

describe('diffOf', () => {
  it('相減得出對照 − 現時', () => {
    expect(diffOf(28, 32)).toBe(4);
    expect(diffOf(32, 28)).toBe(-4);
    expect(diffOf(5, 5)).toBe(0);
  });

  it('任一方為 null 時回 null', () => {
    expect(diffOf(null, 5)).toBeNull();
    expect(diffOf(5, null)).toBeNull();
  });
});

describe('rowDiff', () => {
  const reference: RefValues = {
    row: 5,
    early: 28,
    noon: 0,
    adj: 4,
    total: 32,
    adjText: null,
  };

  it('完全相同時 any = false', () => {
    const diff = rowDiff({ early: 28, noon: 0, adj: 4, total: 32 }, reference);
    expect(diff.any).toBe(false);
    expect(diff.total).toBe(0);
  });

  it('只有 Total 不同時 any = true', () => {
    const diff = rowDiff({ early: 28, noon: 0, adj: 4, total: 28 }, reference);
    expect(diff.any).toBe(true);
    expect(diff.total).toBe(4);
    expect(diff.adj).toBe(0);
  });

  it('只有早貨不同時 any = true', () => {
    const diff = rowDiff({ early: 24, noon: 0, adj: 4, total: 32 }, reference);
    expect(diff.any).toBe(true);
    expect(diff.early).toBe(4);
    expect(diff.total).toBe(0);
  });

  it('缺少數值時該欄為 null 但不影響其他欄', () => {
    const diff = rowDiff({ early: 28, noon: null, adj: 4, total: 32 }, reference);
    expect(diff.noon).toBeNull();
    expect(diff.total).toBe(0);
  });
});

describe('adoptedAdjText', () => {
  it('數字直接轉字串', () => {
    expect(
      adoptedAdjText({ row: 5, early: 28, noon: 0, adj: 4, total: 32, adjText: null }),
    ).toBe('4');
  });

  it('空白回空字串（代表清空）', () => {
    expect(
      adoptedAdjText({ row: 5, early: 28, noon: 0, adj: null, total: 28, adjText: null }),
    ).toBe('');
  });

  it('文字型數字會轉為數字字串', () => {
    expect(
      adoptedAdjText({
        row: 5,
        early: 28,
        noon: 0,
        adj: null,
        total: 32,
        adjText: '+4',
      }),
    ).toBe('4');
  });

  it('無法解析的文字回 null（不可採用）', () => {
    expect(
      adoptedAdjText({
        row: 5,
        early: 28,
        noon: 0,
        adj: null,
        total: 28,
        adjText: '待定',
      }),
    ).toBeNull();
  });
});

describe('同一份檔案自我對照', () => {
  it('沒有任何差異', () => {
    const map = buildRefMap(base, mk);
    const ref = map.get('100010')!;
    const diff = rowDiff(
      { early: ref.early, noon: ref.noon, adj: ref.adj, total: ref.total },
      ref,
    );
    expect(diff.any).toBe(false);
  });
});
