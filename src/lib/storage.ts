const PREFIX = 'sk-good:draft:';
const GROUPS_KEY = 'sk-good:groups';
const GROUP_MODE_KEY = 'sk-good:group-mode';

export type Slot = '1' | '2';

export interface ItemGroup {
  id: string;
  name: string;
  codes: string[];
}

export interface Draft {
  shopId: string;
  edits: Array<[string, string]>;
  savedAt: number;
}

export function draftKey(slot: Slot, fileName: string, size: number): string {
  return `${PREFIX}${slot}:${fileName}:${size}`;
}

function legacyDraftKey(fileName: string, size: number): string {
  return `${PREFIX}${fileName}:${size}`;
}

function store(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const probe = `${PREFIX}__probe__`;
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return null;
  }
}

function readRaw(key: string): string | null {
  const s = store();
  if (!s) return null;
  try {
    return s.getItem(key);
  } catch {
    return null;
  }
}

function parseDraft(raw: string): Draft | null {
  try {
    const parsed = JSON.parse(raw) as Partial<Draft>;
    if (!parsed || !Array.isArray(parsed.edits)) return null;
    const edits: Array<[string, string]> = [];
    for (const pair of parsed.edits) {
      if (Array.isArray(pair) && typeof pair[0] === 'string' && typeof pair[1] === 'string') {
        edits.push([pair[0], pair[1]]);
      }
    }
    return {
      shopId: typeof parsed.shopId === 'string' ? parsed.shopId : '',
      edits,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function loadDraft(
  slot: Slot,
  fileName: string,
  size: number,
): Draft | null {
  const raw = readRaw(draftKey(slot, fileName, size));
  if (raw) return parseDraft(raw);
  if (slot !== '1') return null;
  const legacy = readRaw(legacyDraftKey(fileName, size));
  return legacy ? parseDraft(legacy) : null;
}

export function saveDraft(
  slot: Slot,
  fileName: string,
  size: number,
  draft: Draft,
): boolean {
  const s = store();
  if (!s) return false;
  try {
    s.setItem(draftKey(slot, fileName, size), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(slot: Slot, fileName: string, size: number): void {
  const s = store();
  if (!s) return;
  try {
    s.removeItem(draftKey(slot, fileName, size));
    if (slot === '1') s.removeItem(legacyDraftKey(fileName, size));
  } catch {
    /* ignore */
  }
}

export function loadGroups(): ItemGroup[] {
  const raw = readRaw(GROUPS_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: ItemGroup[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const g = entry as Partial<ItemGroup>;
      if (typeof g.id !== 'string' || g.id === '') continue;
      if (typeof g.name !== 'string') continue;
      if (!Array.isArray(g.codes)) continue;
      out.push({
        id: g.id,
        name: g.name,
        codes: g.codes.filter((code): code is string => typeof code === 'string'),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function saveGroups(groups: ItemGroup[]): void {
  const s = store();
  if (!s) return;
  try {
    s.setItem(GROUPS_KEY, JSON.stringify(groups));
  } catch {
    /* ignore */
  }
}

export function loadGroupMode(): boolean {
  return readRaw(GROUP_MODE_KEY) === '1';
}

export function saveGroupMode(on: boolean): void {
  const s = store();
  if (!s) return;
  try {
    s.setItem(GROUP_MODE_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}
