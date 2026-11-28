import { useEffect, useMemo, useState } from 'react';
import { BottomBar } from './components/BottomBar';
import { DropZone } from './components/DropZone';
import { GroupModal } from './components/GroupModal';
import type { FileSlotInfo } from './components/FileBar';
import { ItemCards } from './components/ItemCards';
import { ItemTable } from './components/ItemTable';
import { Toolbar } from './components/Toolbar';
import { useMediaQuery, MOBILE_QUERY } from './hooks/useMediaQuery';
import { useWorkbook, type UseWorkbook } from './hooks/useWorkbook';
import { parseQuantity } from './lib/calc';
import { groupRowsByGroups } from './lib/groups';
import { buildRefMap, hasShop, rowDiff } from './lib/compare';
import { adjState } from './lib/rowview';
import { rowsForShop } from './lib/select';
import {
  loadGroupMode,
  loadGroups,
  saveGroupMode,
  saveGroups,
  type ItemGroup,
  type Slot,
} from './lib/storage';

const SLOTS: Slot[] = ['1', '2'];
const OTHER: Record<Slot, Slot> = { '1': '2', '2': '1' };
const LABEL: Record<Slot, string> = { '1': '①', '2': '②' };

function pickFile(onFile: (file: File) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  input.onchange = () => {
    const file = input.files?.[0];
    if (file) onFile(file);
  };
  input.click();
}

export default function App() {
  const [activeSlot, setActiveSlot] = useState<Slot>('1');
  const [shopId, setShopId] = useState('');
  const [query, setQuery] = useState('');
  const [showBlank, setShowBlank] = useState(true);
  const [showHidden, setShowHidden] = useState(false);
  const [detailed, setDetailed] = useState(false);
  const [onlyDiff, setOnlyDiff] = useState(false);
  const [busy, setBusy] = useState(false);
  const [groups, setGroupsState] = useState<ItemGroup[]>(() => loadGroups());
  const [groupMode, setGroupModeState] = useState<boolean>(() => loadGroupMode());
  const [groupsOpen, setGroupsOpen] = useState(false);

  const updateGroups = (next: ItemGroup[]) => {
    setGroupsState(next);
    saveGroups(next);
  };
  const updateGroupMode = (on: boolean) => {
    setGroupModeState(on);
    saveGroupMode(on);
  };

  const isMobile = useMediaQuery(MOBILE_QUERY);

  const slot1 = useWorkbook({ slot: '1', shopId });
  const slot2 = useWorkbook({ slot: '2', shopId });
  const bookOf = (slot: Slot): UseWorkbook => (slot === '1' ? slot1 : slot2);

  const active = bookOf(activeSlot);
  const peerSlot = OTHER[activeSlot];
  const peer = bookOf(peerSlot);

  const loadedSlots = SLOTS.filter((s) => bookOf(s).model !== null);
  const hasPeer = loadedSlots.length > 1;

  const shop = useMemo(
    () => active.model?.shops.find((s) => s.id === shopId) ?? active.model?.shops[0] ?? null,
    [active.model, shopId],
  );

  useEffect(() => {
    if (active.model !== null) return;
    const fallback = SLOTS.find((s) => (s === '1' ? slot1 : slot2).model !== null);
    if (fallback) setActiveSlot(fallback);
  }, [active.model, slot1.model, slot2.model]);

  useEffect(() => {
    const model = active.model;
    if (!model) return;
    if (model.shops.some((s) => s.id === shopId)) return;
    const fallback = model.shops.find((s) => s.id === '1001')?.id ?? model.shops[0]?.id ?? '';
    if (fallback) setShopId(fallback);
  }, [active.model, shopId]);

  const refMap = useMemo(() => {
    if (!active.model || !shop || !hasPeer || !peer.model) return null;
    if (!hasShop(peer.model, shop.id)) return new Map();
    return buildRefMap(peer.model, shop.id, peer.edits);
  }, [active.model, shop, hasPeer, peer.model, peer.edits]);

  const rows = useMemo(() => {
    if (!active.model || !shop) return [];
    let all = rowsForShop(active.model.items, shop, { showHidden, showBlank });

    if (onlyDiff && refMap) {
      all = all.filter((row) => {
        if (row.section) return false;
        const reference = refMap.get(row.item.code);
        if (!reference) return true;
        const state = adjState(row.item, shop, active.edits, row.editable);
        const diff = rowDiff(
          {
            early: state.early,
            noon: state.noon,
            adj: parseQuantity(state.currentText),
            total: state.total,
          },
          reference,
        );
        return diff.any;
      });
    }

    const q = query.trim().toLowerCase();
    let result = all;
    if (q !== '') {
      result = result.filter((row) => {
        if (row.section) return false;
        const item = row.item;
        return [item.code, item.nameJp, item.nameZh, item.category].some((value) =>
          value.toLowerCase().includes(q),
        );
      });
    }

    return groupMode ? groupRowsByGroups(result, groups) : result;
  }, [
    active.model,
    active.edits,
    shop,
    showHidden,
    showBlank,
    query,
    onlyDiff,
    refMap,
    groupMode,
    groups,
  ]);

  const modalItems = useMemo(
    () =>
      active.model
        ? active.model.items
            .filter((item) => item.code !== '')
            .map((item) => ({ code: item.code, nameJp: item.nameJp, nameZh: item.nameZh }))
        : [],
    [active.model],
  );

  const loadInto = async (slot: Slot, file: File) => {
    const restoredShopId = await bookOf(slot).loadFile(file);
    setActiveSlot(slot);
    if (restoredShopId) setShopId(restoredShopId);
  };

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setBusy(true);
    setQuery('');
    setOnlyDiff(false);
    try {
      if (files.length >= 2) {
        await loadInto('1', files[0]);
        await loadInto('2', files[1]);
        setActiveSlot('1');
      } else {
        const target: Slot =
          slot1.model === null ? '1' : slot2.model === null ? '2' : activeSlot;
        await loadInto(target, files[0]);
      }
    } finally {
      setBusy(false);
    }
  };

  const slotInfo = (slot: Slot): FileSlotInfo => {
    const book = bookOf(slot);
    return {
      slot,
      fileName: book.model?.fileName ?? null,
      changeCount: book.changeCount,
      invalidCount: book.invalidRefs.length,
      busy: false,
    };
  };

  const handleSelectSlot = (slot: Slot) => {
    if (bookOf(slot).model === null) {
      pickFile((file) => {
        void loadInto(slot, file);
      });
      return;
    }
    setActiveSlot(slot);
  };

  const handleRemoveSlot = (slot: Slot) => {
    const book = bookOf(slot);
    if (book.model === null) return;
    if (book.changeCount > 0 && !window.confirm(`檔案 ${LABEL[slot]} 有未匯出的修改，確定要卸載？`)) {
      return;
    }
    book.reload();
    const other = OTHER[slot];
    const otherLoaded = (other === '1' ? slot1 : slot2).model !== null;
    if (slot === activeSlot && otherLoaded) setActiveSlot(other);
    if (!otherLoaded) setOnlyDiff(false);
  };

  const handleClearCurrent = () => {
    if (active.model === null) return;
    if (active.changeCount > 0 && !window.confirm('當前檔案有未匯出的修改，確定要清除？')) return;
    const other = OTHER[activeSlot];
    const otherLoaded = (other === '1' ? slot1 : slot2).model !== null;
    active.reload();
    if (otherLoaded) setActiveSlot(other);
    else setOnlyDiff(false);
  };

  const handleReset = () => {
    if (active.changeCount > 0 && !window.confirm('確定要還原當前檔案的全部修改？')) return;
    active.resetAll();
  };

  const exportSlot = (slot: Slot) => {
    void bookOf(slot).exportFile();
  };

  if (loadedSlots.length === 0 || !active.model || !shop) {
    return <DropZone onFiles={handleFiles} error={active.error} busy={busy} />;
  }

  const peerShopMissing = hasPeer && peer.model !== null && !hasShop(peer.model, shop.id);
  const peerLabel = LABEL[peerSlot];
  const slots: FileSlotInfo[] = [slotInfo('1'), slotInfo('2')];

  return (
    <div className={`app${isMobile ? ' is-mobile' : ''}`}>
      <Toolbar
        slots={slots}
        activeSlot={activeSlot}
        activeFileName={active.model.fileName}
        onSelectSlot={handleSelectSlot}
        onExportSlot={exportSlot}
        onRemoveSlot={handleRemoveSlot}
        onAddSlot={handleSelectSlot}
        isMobile={isMobile}
        shops={active.model.shops}
        shopId={shop.id}
        onShopChange={setShopId}
        query={query}
        onQueryChange={setQuery}
        showBlank={showBlank}
        onShowBlankChange={setShowBlank}
        showHidden={showHidden}
        onShowHiddenChange={setShowHidden}
        detailed={detailed}
        onDetailedChange={setDetailed}
        hasPeer={hasPeer}
        onlyDiff={onlyDiff}
        onOnlyDiffChange={setOnlyDiff}
        changeCount={active.changeCount}
        invalidCount={active.invalidRefs.length}
        textCount={active.textAdjRefs.length}
        onConvertText={() => {
          const n = active.convertNumericText();
          if (n > 0) {
            window.alert(`已把 ${n} 項文字轉為數字，匯出後 Excel 不會再顯示 #VALUE!。`);
          }
        }}
        onOpenGroups={() => setGroupsOpen(true)}
        groupMode={groupMode}
        onGroupModeChange={updateGroupMode}
        savedAt={active.savedAt}
        restoredAt={active.restoredAt}
        exportedAt={active.exportedAt}
        onReset={handleReset}
        onClearCurrent={handleClearCurrent}
        onDiscardDraft={active.discardDraft}
      />

      {active.error ? <div className="alert error">{active.error}</div> : null}
      {peer.model && peer.error ? <div className="alert error">{peer.error}</div> : null}

      {peerShopMissing ? (
        <div className="alert warn">
          檔案 {peerLabel} 沒有店號 {shop.id}（{shop.code}），本店鋪無法對照。
        </div>
      ) : null}

      <div className="sheet-meta">
        <span className="shop-badge">{shop.code}</span>
        <span className="muted">店號 {shop.id}</span>
        <span className="muted">顯示 {rows.filter((r) => !r.section).length} 項</span>
        {hasPeer && peer.model ? (
          <span className="muted ref-meta">
            另一份：檔案 {peerLabel} ｜ {peer.model.fileName}
          </span>
        ) : null}
        <span className="hint">
          早貨、午貨唯讀；「加/減」按一次 = 一個倍數，Total 為即時預估。
        </span>
      </div>

      {isMobile ? (
        <ItemCards
          rows={rows}
          shop={shop}
          edits={active.edits}
          detailed={detailed}
          refMap={refMap}
          peerLabel={peerLabel}
          onEdit={active.setAdj}
        />
      ) : (
        <ItemTable
          rows={rows}
          shop={shop}
          edits={active.edits}
          detailed={detailed}
          refMap={refMap}
          peerLabel={peerLabel}
          onEdit={active.setAdj}
        />
      )}

      {isMobile ? (
        <BottomBar
          slots={slots}
          activeSlot={activeSlot}
          onSelect={handleSelectSlot}
          onExport={exportSlot}
          onRemove={handleRemoveSlot}
          onAdd={handleSelectSlot}
        />
      ) : null}

      {groupsOpen ? (
        <GroupModal
          items={modalItems}
          groups={groups}
          onChange={updateGroups}
          onClose={() => setGroupsOpen(false)}
        />
      ) : null}
    </div>
  );
}