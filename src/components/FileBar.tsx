import type { Slot } from '../lib/storage';

export interface FileSlotInfo {
  slot: Slot;
  fileName: string | null;
  changeCount: number;
  invalidCount: number;
  busy: boolean;
}

interface Props {
  slots: FileSlotInfo[];
  activeSlot: Slot;
  onSelect: (slot: Slot) => void;
  onExport: (slot: Slot) => void;
  onRemove: (slot: Slot) => void;
  onAdd: (slot: Slot) => void;
  variant?: 'full' | 'compact';
}

const LABEL: Record<Slot, string> = { '1': '①', '2': '②' };
const SLOT_NAME: Record<Slot, string> = { '1': '檔案 ①', '2': '檔案 ②' };

function ExportButton({
  info,
  onExport,
}: {
  info: FileSlotInfo;
  onExport: () => void;
}) {
  const disabled = info.changeCount === 0 || info.invalidCount > 0;
  return (
    <button
      type="button"
      className="file-card-export"
      disabled={disabled}
      aria-label={`匯出${SLOT_NAME[info.slot]}`}
      title={
        disabled
          ? info.invalidCount > 0
            ? '有無效輸入，請先修正'
            : '沒有改動'
          : `匯出 ${info.fileName ?? ''}`
      }
      onClick={(e) => {
        e.stopPropagation();
        onExport();
      }}
    >
      匯出
    </button>
  );
}

function RemoveButton({
  info,
  onRemove,
}: {
  info: FileSlotInfo;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      className="file-card-remove"
      aria-label={`卸載 ${info.fileName ?? ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onRemove();
      }}
    >
      ✕
    </button>
  );
}

function FileCard({
  info,
  active,
  canRemove,
  minimal,
  onSelect,
  onExport,
  onRemove,
}: {
  info: FileSlotInfo;
  active: boolean;
  canRemove: boolean;
  minimal: boolean;
  onSelect: () => void;
  onExport: () => void;
  onRemove: () => void;
}) {
  const className = `file-card${active ? ' is-active' : ''}${
    info.changeCount > 0 ? ' has-changes' : ''
  }${minimal ? ' is-minimal' : ''}`;

  if (minimal) {
    return (
      <div
        className={className}
        role="button"
        tabIndex={0}
        aria-pressed={active}
        aria-label={`編輯${SLOT_NAME[info.slot]}`}
        title={info.fileName ?? ''}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect();
          }
        }}
      >
        <ExportButton info={info} onExport={onExport} />
        {canRemove ? <RemoveButton info={info} onRemove={onRemove} /> : null}
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        className="file-card-main"
        aria-pressed={active}
        title={info.fileName ?? ''}
        onClick={onSelect}
      >
        <span className="file-card-badge">{LABEL[info.slot]}</span>
        <span className="file-card-name">{info.fileName}</span>
        <span className={`file-card-count${info.changeCount > 0 ? ' is-on' : ''}`}>
          {info.invalidCount > 0
            ? `${info.invalidCount} 項無效`
            : info.changeCount > 0
              ? `${info.changeCount} 項未匯出`
              : '無改動'}
        </span>
      </button>
      <ExportButton info={info} onExport={onExport} />
      {canRemove ? <RemoveButton info={info} onRemove={onRemove} /> : null}
    </div>
  );
}

export function FileBar({
  slots,
  activeSlot,
  onSelect,
  onExport,
  onRemove,
  onAdd,
  variant = 'full',
}: Props) {
  const loadedCount = slots.filter((s) => s.fileName !== null).length;
  const minimal = variant === 'compact';

  return (
    <div className={`file-bar${minimal ? ' is-compact' : ''}`} role="tablist">
      {slots.map((info) =>
        info.fileName === null ? (
          <button
            key={info.slot}
            type="button"
            className={`file-card is-empty${minimal ? ' is-minimal' : ''}`}
            aria-label={`載入${SLOT_NAME[info.slot]}`}
            onClick={() => onAdd(info.slot)}
          >
            <span className="file-card-badge">{LABEL[info.slot]}</span>
            <span className="file-card-name">+ 載入檔案 {LABEL[info.slot]}</span>
          </button>
        ) : (
          <FileCard
            key={info.slot}
            info={info}
            active={activeSlot === info.slot}
            canRemove={loadedCount > 1}
            minimal={minimal}
            onSelect={() => onSelect(info.slot)}
            onExport={() => onExport(info.slot)}
            onRemove={() => onRemove(info.slot)}
          />
        ),
      )}
    </div>
  );
}
