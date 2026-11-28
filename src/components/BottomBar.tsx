import type { Slot } from '../lib/storage';
import { FileBar, type FileSlotInfo } from './FileBar';

interface Props {
  slots: FileSlotInfo[];
  activeSlot: Slot;
  onSelect: (slot: Slot) => void;
  onExport: (slot: Slot) => void;
  onRemove: (slot: Slot) => void;
  onAdd: (slot: Slot) => void;
}

export function BottomBar({ slots, activeSlot, onSelect, onExport, onRemove, onAdd }: Props) {
  return (
    <div className="bottom-bar">
      <FileBar
        slots={slots}
        activeSlot={activeSlot}
        onSelect={onSelect}
        onExport={onExport}
        onRemove={onRemove}
        onAdd={onAdd}
        variant="compact"
      />
    </div>
  );
}