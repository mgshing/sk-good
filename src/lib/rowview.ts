import {
  adjFloor,
  estimateTotal,
  formatQuantity,
  formatSigned,
  parseQuantity,
  rawTotal,
} from './calc';
import { adjRef, numberAt, textValueAt, type Item, type Shop } from './model';

export interface AdjState {
  ref: string;
  originalAdj: number | null;
  originalText: string;
  currentText: string;
  changed: boolean;
  invalid: boolean;
  early: number | null;
  noon: number | null;
  total: number | null;
  floor: number;
  belowFloor: boolean;
  rawTotal: number | null;
  textValue: string | null;
}

export function adjState(
  item: Item,
  shop: Shop,
  edits: Map<string, string>,
  editable: boolean,
): AdjState {
  const ref = adjRef(item, shop);
  const textValue = textValueAt(item, shop.adjCol);
  const originalAdj = numberAt(item, shop.adjCol);
  const originalText =
    textValue !== null ? textValue : formatQuantity(originalAdj);
  const currentText = edits.has(ref) ? (edits.get(ref) ?? '') : originalText;
  const changed = currentText !== originalText;
  const invalid = currentText.trim() !== '' && parseQuantity(currentText) === null;

  const early = numberAt(item, shop.earlyCol);
  const noon = numberAt(item, shop.noonCol);
  const floor = adjFloor(early, noon);
  const adjValue = parseQuantity(currentText);
  const belowFloor = adjValue !== null && adjValue < floor;

  const computed = editable
    ? estimateTotal(early, noon, adjValue, item.multiple)
    : numberAt(item, shop.totalCol);

  return {
    ref,
    originalAdj,
    originalText,
    currentText,
    changed,
    invalid,
    early,
    noon,
    total: computed,
    floor,
    belowFloor,
    rawTotal: rawTotal(early, noon, adjValue, item.multiple),
    textValue,
  };
}

export function adjDisplay(state: AdjState, focused: boolean): string {
  if (focused) return state.currentText;
  const parsed = parseQuantity(state.currentText);
  if (parsed === null) return state.currentText;
  return formatSigned(parsed);
}
