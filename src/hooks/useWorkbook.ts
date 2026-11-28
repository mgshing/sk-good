import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseQuantity } from '../lib/calc';
import { collectChanges, exportWorkbook } from '../lib/export';
import { textValueAt, type WorkbookModel } from '../lib/model';
import { parseWorkbook } from '../lib/parse';
import { saveWorkbook, type SaveResult } from '../lib/save';
import { clearDraft, loadDraft, saveDraft, type Slot } from '../lib/storage';

export interface UseWorkbook {
  slot: Slot;
  model: WorkbookModel | null;
  edits: Map<string, string>;
  error: string | null;
  restoredAt: number | null;
  savedAt: number | null;
  exportedAt: number | null;
  changeCount: number;
  invalidRefs: string[];
  loadFile: (file: File) => Promise<string | null>;
  reload: () => void;
  setAdj: (ref: string, text: string) => void;
  resetAll: () => void;
  discardDraft: () => void;
  textAdjRefs: string[];
  convertNumericText: () => number;
  exportFile: () => Promise<void>;
}

export interface UseWorkbookOptions {
  slot: Slot;
  shopId: string;
}

export function useWorkbook({ slot, shopId }: UseWorkbookOptions): UseWorkbook {
  const [model, setModel] = useState<WorkbookModel | null>(null);
  const [edits, setEdits] = useState<Map<string, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [exportedAt, setExportedAt] = useState<number | null>(null);
  const keyRef = useRef<{ fileName: string; size: number } | null>(null);

  const loadFile = useCallback(
    async (file: File): Promise<string | null> => {
      setError(null);
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const parsed = parseWorkbook(bytes, file.name);
        setModel(parsed);
        keyRef.current = { fileName: file.name, size: bytes.length };

        const draft = loadDraft(slot, file.name, bytes.length);
        if (draft && draft.edits.length > 0) {
          setEdits(new Map(draft.edits));
          setRestoredAt(draft.savedAt);
          setSavedAt(null);
          setExportedAt(null);
          const exists = parsed.shops.some((s) => s.id === draft.shopId);
          return exists ? draft.shopId : null;
        }
        setEdits(new Map());
        setRestoredAt(null);
        setSavedAt(null);
        setExportedAt(null);
        return null;
      } catch (e) {
        setModel(null);
        setEdits(new Map());
        setError(e instanceof Error ? e.message : String(e));
        return null;
      }
    },
    [slot],
  );

  const reload = useCallback(() => {
    setModel(null);
    setEdits(new Map());
    setError(null);
    setRestoredAt(null);
    setSavedAt(null);
    setExportedAt(null);
    keyRef.current = null;
  }, []);

  const setAdj = useCallback((ref: string, text: string) => {
    setExportedAt(null);
    setEdits((prev) => {
      const next = new Map(prev);
      next.set(ref, text);
      return next;
    });
  }, []);

  const resetAll = useCallback(() => {
    setEdits(new Map());
    setRestoredAt(null);
    const key = keyRef.current;
    if (key) clearDraft(slot, key.fileName, key.size);
  }, [slot]);

  const discardDraft = useCallback(() => {
    setEdits(new Map());
    setRestoredAt(null);
    const key = keyRef.current;
    if (key) clearDraft(slot, key.fileName, key.size);
  }, [slot]);

  const { values: changes, invalid } = useMemo(
    () => (model ? collectChanges(model, edits) : { values: new Map(), invalid: [] }),
    [model, edits],
  );

  const textAdjRefs = useMemo(() => {
    if (!model) return [];
    const refs: string[] = [];
    for (const item of model.items) {
      if (item.hidden) continue;
      for (const shop of model.shops) {
        const raw = textValueAt(item, shop.adjCol);
        if (raw === null) continue;
        if (parseQuantity(raw) === null) continue;
        const cell = item.cells[shop.adjCol];
        if (cell && !edits.has(cell.ref)) refs.push(cell.ref);
      }
    }
    return refs;
  }, [model, edits]);

  const convertNumericText = useCallback(() => {
    if (!model) return 0;
    let count = 0;
    setEdits((prev) => {
      const next = new Map(prev);
      for (const item of model.items) {
        if (item.hidden) continue;
        for (const shop of model.shops) {
          const raw = textValueAt(item, shop.adjCol);
          if (raw === null) continue;
          const parsed = parseQuantity(raw);
          if (parsed === null) continue;
          const cell = item.cells[shop.adjCol];
          if (!cell || next.has(cell.ref)) continue;
          next.set(cell.ref, String(parsed));
          count += 1;
        }
      }
      return next;
    });
    return count;
  }, [model]);

  useEffect(() => {
    const key = keyRef.current;
    if (!model || !key) return;
    if (edits.size === 0) {
      clearDraft(slot, key.fileName, key.size);
      setSavedAt(null);
      return;
    }
    const handle = window.setTimeout(() => {
      const ok = saveDraft(slot, key.fileName, key.size, {
        shopId,
        edits: [...edits.entries()],
        savedAt: Date.now(),
      });
      if (ok) setSavedAt(Date.now());
    }, 300);
    return () => window.clearTimeout(handle);
  }, [model, edits, shopId, slot]);

  const exportFile = useCallback(async () => {
    if (!model) return;
    if (invalid.length > 0) {
      setError(`有 ${invalid.length} 個儲存格輸入無效（${invalid.join('、')}），請先修正。`);
      return;
    }

    let bytes: Uint8Array;
    try {
      bytes = exportWorkbook(model, changes);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }

    let result: SaveResult;
    try {
      result = await saveWorkbook(bytes, model.fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }

    if (result === 'cancelled') return;
    if (result === 'failed') {
      setError('儲存失敗，請改用電腦開啟並匯出。');
      return;
    }

    try {
      const previous = keyRef.current;
      const reparsed = parseWorkbook(bytes, model.fileName);
      setModel(reparsed);
      setEdits(new Map());
      if (previous) clearDraft(slot, previous.fileName, previous.size);
      keyRef.current = { fileName: reparsed.fileName, size: bytes.length };
      clearDraft(slot, reparsed.fileName, bytes.length);
      setSavedAt(null);
      setRestoredAt(null);
      setExportedAt(Date.now());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [model, changes, invalid, slot]);

  return {
    slot,
    model,
    edits,
    error,
    restoredAt,
    savedAt,
    exportedAt,
    changeCount: changes.size,
    invalidRefs: invalid,
    loadFile,
    reload,
    setAdj,
    resetAll,
    discardDraft,
    textAdjRefs,
    convertNumericText,
    exportFile,
  };
}