import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearDraft,
  draftKey,
  loadGroupMode,
  loadGroups,
  loadDraft,
  saveDraft,
  saveGroupMode,
  saveGroups,
} from '../src/lib/storage';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
    key: (i: number) => [...map.keys()][i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  } as Storage;
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage(),
    configurable: true,
    writable: true,
  });
});

describe('draftKey', () => {
  it('包含槽位', () => {
    expect(draftKey('1', 'a.xlsx', 100)).toContain('1:a.xlsx:100');
    expect(draftKey('2', 'a.xlsx', 100)).toContain('2:a.xlsx:100');
    expect(draftKey('1', 'a.xlsx', 100)).not.toBe(draftKey('2', 'a.xlsx', 100));
  });
});

describe('saveDraft / loadDraft', () => {
  it('兩個槽位互不影響', () => {
    saveDraft('1', 'a.xlsx', 10, { shopId: '1001', edits: [['K5', '1']], savedAt: 1 });
    saveDraft('2', 'a.xlsx', 10, { shopId: '1002', edits: [['K6', '2']], savedAt: 2 });

    expect(loadDraft('1', 'a.xlsx', 10)?.edits).toEqual([['K5', '1']]);
    expect(loadDraft('2', 'a.xlsx', 10)?.edits).toEqual([['K6', '2']]);
  });

  it('槽位 1 可讀取舊格式 key', () => {
    localStorage.setItem(
      'sk-good:draft:a.xlsx:10',
      JSON.stringify({ shopId: '1001', edits: [['K5', '9']], savedAt: 5 }),
    );
    expect(loadDraft('1', 'a.xlsx', 10)?.edits).toEqual([['K5', '9']]);
  });

  it('槽位 2 不會讀取舊格式 key', () => {
    localStorage.setItem(
      'sk-good:draft:a.xlsx:10',
      JSON.stringify({ shopId: '1001', edits: [['K5', '9']], savedAt: 5 }),
    );
    expect(loadDraft('2', 'a.xlsx', 10)).toBeNull();
  });

  it('沒有草稿時回 null', () => {
    expect(loadDraft('1', 'missing.xlsx', 1)).toBeNull();
  });

  it('clearDraft 會同時清除舊格式', () => {
    saveDraft('1', 'a.xlsx', 10, { shopId: '', edits: [['K5', '1']], savedAt: 1 });
    localStorage.setItem(
      'sk-good:draft:a.xlsx:10',
      JSON.stringify({ shopId: '', edits: [['K5', '1']], savedAt: 1 }),
    );
    clearDraft('1', 'a.xlsx', 10);
    expect(loadDraft('1', 'a.xlsx', 10)).toBeNull();
  });
});

describe('loadGroups / saveGroups', () => {
  it('round-trip 保存與讀取', () => {
    expect(loadGroups()).toEqual([]);
    saveGroups([{ id: 'g1', name: '火鍋組', codes: ['100010', '100020'] }]);
    expect(loadGroups()).toEqual([{ id: 'g1', name: '火鍋組', codes: ['100010', '100020'] }]);
  });

  it('沒有資料或損壞 JSON 時回空陣列', () => {
    localStorage.setItem('sk-good:groups', '{not json');
    expect(loadGroups()).toEqual([]);
    localStorage.setItem('sk-good:groups', JSON.stringify({ bad: true }));
    expect(loadGroups()).toEqual([]);
  });

  it('略過格式不正確的群組項目', () => {
    localStorage.setItem(
      'sk-good:groups',
      JSON.stringify([
        { id: 'g1', name: 'A', codes: ['100010'] },
        { id: '', name: 'B', codes: [] },
        { id: 'g3', name: 5, codes: [] },
        { id: 'g4', name: 'C' },
        null,
      ]),
    );
    expect(loadGroups()).toEqual([{ id: 'g1', name: 'A', codes: ['100010'] }]);
  });
});

describe('loadGroupMode / saveGroupMode', () => {
  it('預設關閉，保存後讀取', () => {
    expect(loadGroupMode()).toBe(false);
    saveGroupMode(true);
    expect(loadGroupMode()).toBe(true);
    saveGroupMode(false);
    expect(loadGroupMode()).toBe(false);
  });
});