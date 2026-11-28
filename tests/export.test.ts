import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { colToIndex } from '../src/lib/colref';
import { collectChanges, exportWorkbook } from '../src/lib/export';
import { parseWorkbook } from '../src/lib/parse';

const fixturePath = fileURLToPath(new URL('./fixtures/sample.xlsx', import.meta.url));
const original = new Uint8Array(readFileSync(fixturePath));
const model = parseWorkbook(original, 'sample.xlsx');

const decoder = new TextDecoder('utf-8');

function unzip(bytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(bytes);
}

function text(entries: Record<string, Uint8Array>, name: string): string {
  return decoder.decode(entries[name]);
}

describe('collectChanges', () => {
  it('空白輸入且原值空白時不算改動', () => {
    const result = collectChanges(model, new Map([['K5', '']]));
    expect(result.values.size).toBe(0);
    expect(result.invalid).toHaveLength(0);
  });

  it('相同數值不算改動', () => {
    const result = collectChanges(model, new Map([['I5', '28']]));
    expect(result.values.size).toBe(0);
  });

  it('新數值算改動', () => {
    const result = collectChanges(model, new Map([['K5', '3']]));
    expect(result.values.get('K5')).toBe(3);
  });

  it('清空原本有值的格算改動', () => {
    const result = collectChanges(model, new Map([['I5', '']]));
    expect(result.values.get('I5')).toBeNull();
  });

  it('無效輸入會被列出', () => {
    const result = collectChanges(model, new Map([['K5', 'abc']]));
    expect(result.invalid).toEqual(['K5']);
    expect(result.values.size).toBe(0);
  });
});

describe('exportWorkbook', () => {
  it('沒有改動時輸出位元組完全相同', () => {
    const out = exportWorkbook(model, new Map());
    expect(out.length).toBe(original.length);
    expect(Buffer.from(out).equals(Buffer.from(original))).toBe(true);
  });

  it('寫入加/減值並保留格式與其他檔案', () => {
    const changes = collectChanges(model, new Map([['K5', '3']])).values;
    const out = exportWorkbook(model, changes);
    const before = unzip(original);
    const after = unzip(out);

    expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());

    const preserved = Object.keys(before).filter(
      (name) =>
        name !== 'xl/worksheets/sheet1.xml' &&
        name !== 'xl/styles.xml' &&
        name !== 'docProps/core.xml',
    );
    for (const name of preserved) {
      expect(Buffer.from(after[name]).equals(Buffer.from(before[name])), name).toBe(true);
    }

    const sheet = text(after, 'xl/worksheets/sheet1.xml');
    expect(sheet).toMatch(/<c r="K5"[^>]*><v>3<\/v><\/c>/);
    expect(sheet).not.toMatch(/<c r="K5"[^>]*t="/);
  });

  it('保留原有公式', () => {
    const changes = collectChanges(model, new Map([['K5', '-2']])).values;
    const out = exportWorkbook(model, changes);
    const sheet = text(unzip(out), 'xl/worksheets/sheet1.xml');
    expect(sheet).toContain('CEILING(I5+J5+K5,');
    expect(sheet).toMatch(/<c r="K5"[^>]*><v>-2<\/v><\/c>/);
  });

  it('不再強制 Excel 重算，workbook.xml 保持不變', () => {
    const changes = collectChanges(model, new Map([['K5', '3']])).values;
    const out = exportWorkbook(model, changes);
    const before = text(unzip(original), 'xl/workbook.xml');
    const after = text(unzip(out), 'xl/workbook.xml');
    expect(after).not.toMatch(/fullCalcOnLoad/);
    expect(after).toBe(before);
  });

  it('加入 +0;-0;0 數字格式', () => {
    const changes = collectChanges(model, new Map([['K5', '3']])).values;
    const out = exportWorkbook(model, changes);
    const styles = text(unzip(out), 'xl/styles.xml');
    expect(styles).toContain('+0;-0;0');
  });

  it('Total 與全店Total 快取同步更新', () => {
    const changes = collectChanges(model, new Map([['K5', '3']])).values;
    const out = exportWorkbook(model, changes);
    const sheet = text(unzip(out), 'xl/worksheets/sheet1.xml');
    expect(sheet).toMatch(/<c r="K5"[^>]*><v>3<\/v><\/c>/);
    expect(sheet).toMatch(/<c r="L5"[^>]*><f>CEILING\([^<]*\)<\/f><v>32<\/v><\/c>/);
    expect(sheet).toMatch(/<c r="H5"[^>]*><f>[^<]*<\/f><v>632<\/v><\/c>/);
  });

  it('清空儲存格時移除 v 元素', () => {
    const changes = collectChanges(model, new Map([['I5', '']])).values;
    const out = exportWorkbook(model, changes);
    const sheet = text(unzip(out), 'xl/worksheets/sheet1.xml');
    expect(sheet).toMatch(/<c r="I5"[^>]*\/>/);
    expect(sheet).not.toMatch(/<c r="I5"[^>]*><v>/);
  });

  it('多個店鋪的加/減同時寫入', () => {
    const edits = new Map([
      ['K5', '3'],
      ['O6', '-1'],
      ['W11', '7'],
    ]);
    const changes = collectChanges(model, edits).values;
    const out = exportWorkbook(model, changes);
    const sheet = text(unzip(out), 'xl/worksheets/sheet1.xml');
    expect(sheet).toMatch(/<c r="K5"[^>]*><v>3<\/v><\/c>/);
    expect(sheet).toMatch(/<c r="O6"[^>]*><v>-1<\/v><\/c>/);
    expect(sheet).toMatch(/<c r="W11"[^>]*><v>7<\/v><\/c>/);
  });

  it('輸出仍可被重新解析', () => {
    const changes = collectChanges(model, new Map([['K5', '3']])).values;
    const out = exportWorkbook(model, changes);
    const reparsed = parseWorkbook(out, 'sample.xlsx');
    expect(reparsed.shops).toHaveLength(29);
    expect(reparsed.items.length).toBe(model.items.length);
  });

  it('儲存格不存在時按欄序插入並沿用欄樣式', () => {
    const out = exportWorkbook(model, new Map([['K149', 5]]));
    const sheet = text(unzip(out), 'xl/worksheets/sheet1.xml');
    const match = /<c r="K149"[^>]*><v>5<\/v><\/c>/.exec(sheet);
    expect(match).not.toBeNull();
    expect(match?.[0]).toMatch(/s="\d+"/);

    const row149 = /<row r="149"[^>]*>[\s\S]*?<\/row>/.exec(sheet)?.[0] ?? '';
    const cols = [...row149.matchAll(/<c r="([A-Z]+)149"/g)].map((m) => colToIndex(m[1]));
    expect(cols).toContain(11);
    const sorted = [...cols].sort((a, b) => a - b);
    expect(cols).toEqual(sorted);
  });
});
