const A = 65;

export function colToIndex(col: string): number {
  let n = 0;
  for (let i = 0; i < col.length; i++) {
    const code = col.charCodeAt(i);
    if (code < A || code > A + 25) {
      throw new Error(`無效欄名: ${col}`);
    }
    n = n * 26 + (code - A + 1);
  }
  return n;
}

export function indexToCol(index: number): string {
  if (index < 1) throw new Error(`無效欄索引: ${index}`);
  let n = index;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(A + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export interface CellRef {
  row: number;
  col: number;
}

export function parseRef(ref: string): CellRef {
  const m = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!m) throw new Error(`無效儲存格位址: ${ref}`);
  return { col: colToIndex(m[1]), row: Number(m[2]) };
}

export function makeRef(col: number, row: number): string {
  return `${indexToCol(col)}${row}`;
}
