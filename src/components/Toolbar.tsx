import type { Shop } from '../lib/model';
import type { Slot } from '../lib/storage';
import { FileBar, type FileSlotInfo } from './FileBar';
import { ShopSelect } from './ShopSelect';

interface Props {
  slots: FileSlotInfo[];
  activeSlot: Slot;
  activeFileName: string;
  onSelectSlot: (slot: Slot) => void;
  onExportSlot: (slot: Slot) => void;
  onRemoveSlot: (slot: Slot) => void;
  onAddSlot: (slot: Slot) => void;
  isMobile: boolean;
  shops: Shop[];
  shopId: string;
  onShopChange: (id: string) => void;
  query: string;
  onQueryChange: (value: string) => void;
  showBlank: boolean;
  onShowBlankChange: (value: boolean) => void;
  showHidden: boolean;
  onShowHiddenChange: (value: boolean) => void;
  detailed: boolean;
  onDetailedChange: (value: boolean) => void;
  hasPeer: boolean;
  onlyDiff: boolean;
  onOnlyDiffChange: (value: boolean) => void;
  changeCount: number;
  invalidCount: number;
  textCount: number;
  onConvertText: () => void;
  onOpenGroups: () => void;
  groupMode: boolean;
  onGroupModeChange: (value: boolean) => void;
  savedAt: number | null;
  restoredAt: number | null;
  exportedAt: number | null;
  onReset: () => void;
  onClearCurrent: () => void;
  onDiscardDraft: () => void;
}

function clock(value: number): string {
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function Toolbar(props: Props) {
  const {
    slots,
    activeSlot,
    activeFileName,
    onSelectSlot,
    onExportSlot,
    onRemoveSlot,
    onAddSlot,
    isMobile,
    shops,
    shopId,
    onShopChange,
    query,
    onQueryChange,
    showBlank,
    onShowBlankChange,
    showHidden,
    onShowHiddenChange,
    detailed,
    onDetailedChange,
    hasPeer,
    onlyDiff,
    onOnlyDiffChange,
    changeCount,
    invalidCount,
    textCount,
    onConvertText,
    onOpenGroups,
    groupMode,
    onGroupModeChange,
    savedAt,
    restoredAt,
    exportedAt,
    onReset,
    onClearCurrent,
    onDiscardDraft,
  } = props;

  const fileBar = (
    <FileBar
      slots={slots}
      activeSlot={activeSlot}
      onSelect={onSelectSlot}
      onExport={onExportSlot}
      onRemove={onRemoveSlot}
      onAdd={onAddSlot}
      variant={isMobile ? 'compact' : 'full'}
    />
  );

  return (
    <div className="toolbar">
      {!isMobile ? fileBar : null}

      <div className="toolbar-top">
        <div className="file-info">
          <span className="file-label">編輯中</span>
          <span className="file-name" title={activeFileName}>
            {activeFileName}
          </span>
        </div>
        <div className="status">
          {exportedAt !== null ? (
            <span className="chip saved">已匯出 {clock(exportedAt)}</span>
          ) : null}
          {savedAt !== null ? <span className="chip saved">已自動暫存 {clock(savedAt)}</span> : null}
          {!isMobile && changeCount > 0 ? (
            <span className="chip changed">{changeCount} 項未匯出</span>
          ) : null}
          {invalidCount > 0 ? <span className="chip invalid">{invalidCount} 項輸入無效</span> : null}
          {textCount > 0 ? (
            <button type="button" className="chip warn-btn" onClick={onConvertText}>
              {textCount} 項文字格式 → 轉為數字
            </button>
          ) : null}
        </div>
      </div>

      {restoredAt !== null ? (
        <div className="restore-banner">
          <span>已恢復 {clock(restoredAt)} 的自動暫存修改</span>
          <button type="button" className="ghost small" onClick={onDiscardDraft}>
            放棄暫存
          </button>
        </div>
      ) : null}

      <div className="toolbar-main">
        <ShopSelect shops={shops} value={shopId} onChange={onShopChange} />

        <label className="search">
          <span>搜尋</span>
          <input
            type="search"
            value={query}
            placeholder="貨號 / 日文名 / 中文名"
            onChange={(e) => onQueryChange(e.target.value)}
          />
        </label>

        <div className="toggles">
          <label className="toggle">
            <input
              type="checkbox"
              checked={showBlank}
              onChange={(e) => onShowBlankChange(e.target.checked)}
            />
            <span>空白貨品</span>
          </label>

          <label className="toggle">
            <input
              type="checkbox"
              checked={detailed}
              onChange={(e) => onDetailedChange(e.target.checked)}
            />
            <span>詳細模式</span>
          </label>

          <label className="toggle">
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => onShowHiddenChange(e.target.checked)}
            />
            <span>隱藏列（唯讀）</span>
          </label>

          <label className={`toggle${hasPeer ? '' : ' is-disabled'}`}>
            <input
              type="checkbox"
              checked={onlyDiff}
              disabled={!hasPeer}
              onChange={(e) => onOnlyDiffChange(e.target.checked)}
            />
            <span>只看有差異</span>
          </label>

          <button type="button" className="toggle toggle-btn" onClick={onOpenGroups}>
            <span>{isMobile ? '群組' : '貨品群組'}</span>
          </button>

          <label className="toggle">
            <input
              type="checkbox"
              checked={groupMode}
              onChange={(e) => onGroupModeChange(e.target.checked)}
            />
            <span>依群組顯示</span>
          </label>
        </div>

        <div className="spacer" />

        <div className="toolbar-actions">
          <button type="button" className="ghost" onClick={onClearCurrent}>
            清除當前
          </button>
          <button type="button" className="ghost" onClick={onReset} disabled={changeCount === 0}>
            還原全部
          </button>
        </div>
      </div>
    </div>
  );
}