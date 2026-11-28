import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(root, 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...walk(full));
      continue;
    }
    if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

interface Finding {
  file: string;
  line: number;
  text: string;
}

function scan(patterns: RegExp[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of walk(SRC)) {
    const content = readFileSync(file, 'utf8');
    content.split(/\r?\n/).forEach((line, index) => {
      if (patterns.some((re) => re.test(line))) {
        findings.push({ file: relative(root, file), line: index + 1, text: line.trim() });
      }
    });
  }
  return findings;
}

const LITERAL_QMARK = /(['"`])\?\?/;
const JSX_TEXT_QMARK = />[^<>{}]*\?\?[^<>{}]*</;

describe('源碼編碼完整性（防止中文被寫成問號）', () => {
  it('沒有以問號開頭的字串字面值', () => {
    const findings = scan([LITERAL_QMARK]);
    expect(
      findings,
      findings.map((f) => `${f.file}:${f.line} ${f.text}`).join('\n'),
    ).toEqual([]);
  });

  it('JSX 文字節點沒有問號', () => {
    const findings = scan([JSX_TEXT_QMARK]);
    expect(
      findings,
      findings.map((f) => `${f.file}:${f.line} ${f.text}`).join('\n'),
    ).toEqual([]);
  });

  it('關鍵介面文字存在且為真正的中文', () => {
    const fileBar = readFileSync(join(SRC, 'components', 'FileBar.tsx'), 'utf8');
    expect(fileBar).toContain('匯出');
    expect(fileBar).toContain('無效');
    expect(fileBar).toContain('無改動');
    expect(fileBar).toContain('項未匯出');
    expect(fileBar).toContain('載入檔案');

    const table = readFileSync(join(SRC, 'components', 'ItemTable.tsx'), 'utf8');
    expect(table).toContain('套用');
    expect(table).toContain('差異');

    const toolbar = readFileSync(join(SRC, 'components', 'Toolbar.tsx'), 'utf8');
    expect(toolbar).toContain('清除當前');
    expect(toolbar).toContain('編輯中');
    expect(toolbar).toContain('項文字格式');
  });

  it('測試標題沒有被寫成問號', () => {
    const files = walk(join(root, 'tests'));
    const findings: Finding[] = [];
    for (const file of files) {
      if (!/\.(test\.)?(ts|tsx)$/.test(file)) continue;
      const content = readFileSync(file, 'utf8');
      content.split(/\r?\n/).forEach((line, index) => {
        const m = /^\s*(?:it|describe)\(\s*'([^']*)'/.exec(line);
        if (m && m[1].includes('??')) {
          findings.push({ file: relative(root, file), line: index + 1, text: line.trim() });
        }
      });
    }
    expect(
      findings,
      findings.map((f) => `${f.file}:${f.line} ${f.text}`).join('\n'),
    ).toEqual([]);
  });
});
