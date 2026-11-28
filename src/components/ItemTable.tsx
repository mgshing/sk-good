import { formatQuantity, parseQuantity } from '../lib/calc';
import { adoptedAdjText, rowDiff, type RefValues } from '../lib/compare';
import type { Shop } from '../lib/model';
import { adjState } from '../lib/rowview';
import type { ShopRow } from '../lib/select';
import { AdjStepper } from './AdjStepper';

interface Props {
  rows: ShopRow[];
  shop: Shop;
  edits: Map<string, string>;
  detailed: boolean;
  refMap: Map<string, RefValues> | null;
  peerLabel: string;
  onEdit: (ref: string, text: string) => void;
}

function displayName(item: ShopRow['item']): string {
  return item.nameZh || item.nameJp || item.category;
}

function signed(value: number | null): string {
  if (value === null) return '—';
  if (value === 0) return '0';
  return value > 0 ? `+${formatQuantity(value)}` : formatQuantity(value);
}

function ShopRowView({
  row,
  shop,
  edits,
  detailed,
  refMap,
  peerLabel,
  onEdit,
}: {
  row: ShopRow;
  shop: Shop;
  edits: Map<string, string>;
  detailed: boolean;
  refMap: Map<string, RefValues> | null;
  peerLabel: string;
  onEdit: (ref: string, text: string) => void;
}) {
  const { item, editable, section } = row;
  const hasRef = refMap !== null;

  if (section) {
    const primary = item.nameJp || item.nameZh || item.category;
    const secondary = item.nameJp && item.nameZh ? item.nameZh : '';
    const base = detailed ? 10 : 6;
    return (
      <tr className="section-row">
        {detailed ? <td>{item.row}</td> : null}
        <td colSpan={hasRef ? base + 3 : base}>
          {primary}
          {secondary ? <span className="section-note">　{secondary}</span> : null}
        </td>
      </tr>
    );
  }

  const state = adjState(item, shop, edits, editable);
  const isText = state.textValue !== null;
  const totalLabel = isText ? '#VALUE!' : formatQuantity(state.total);

  const reference = refMap?.get(item.code) ?? null;
  const diff = reference
    ? rowDiff(
        {
          early: state.early,
          noon: state.noon,
          adj: parseQuantity(state.currentText),
          total: state.total,
        },
        reference,
      )
    : null;

  return (
    <tr
      className={
        `${state.changed ? 'is-changed' : ''}${state.belowFloor ? ' is-below' : ''}${
          diff?.any ? ' has-diff' : ''
        }`.trim() || undefined
      }
    >
      {detailed ? <td className="row-num">{item.row}</td> : null}
      {detailed ? <td className="category">{item.category}</td> : null}
      {detailed ? <td className="code">{item.code}</td> : null}
      {detailed ? <td className="name">{item.nameJp}</td> : null}
      <td className={`name zh${detailed ? '' : ' primary-name'}`}>{displayName(item)}</td>
      <td className="unit">{item.unit}</td>
      {detailed ? (
        <td className="num">{item.multiple === null ? '' : formatQuantity(item.multiple)}</td>
      ) : null}
      <td className="num muted">{formatQuantity(state.early)}</td>
      <td className="num muted">{formatQuantity(state.noon)}</td>
      <td className="num edit-cell">
        {editable ? (
          <AdjStepper
            code={item.code}
            value={state.currentText}
            original={state.originalText}
            invalid={state.invalid}
            changed={state.changed}
            belowFloor={state.belowFloor}
            floor={state.floor}
            multiple={item.multiple}
            onChange={(text) => onEdit(state.ref, text)}
            onRevert={() => onEdit(state.ref, state.originalText)}
          />
        ) : (
          <span className={`muted${isText ? ' text-badge' : ''}`}>
            {isText ? state.textValue : formatQuantity(state.originalAdj)}
          </span>
        )}
      </td>
      <td
        className={`num total-cell${state.belowFloor || isText ? ' is-warn' : ''}`}
        title={
          isText
            ? '此格為文字格式，Excel 會顯示 #VALUE!'
            : state.belowFloor
              ? `加/減低於 ${formatQuantity(state.floor)}，Excel 會得出負數`
              : undefined
        }
      >
        {totalLabel}
      </td>
      {hasRef ? (
        <>
          <td className="num ref-cell">
            {reference ? (
              <span className="ref-lines">
                <span className={diff?.early ? 'ref-diff' : undefined}>
                  早 {formatQuantity(reference.early)}
                </span>
                <span className={diff?.noon ? 'ref-diff' : undefined}>
                  午 {formatQuantity(reference.noon)}
                </span>
                <span className={diff?.adj ? 'ref-diff' : undefined}>
                  加 {signed(reference.adj)}
                </span>
                <span className={diff?.total ? 'ref-diff' : undefined}>
                  T {formatQuantity(reference.total)}
                </span>
              </span>
            ) : (
              <span className="muted">—</span>
            )}
          </td>
          <td
            className={`num diff-cell${diff && diff.total !== null && diff.total !== 0 ? ' is-diff' : ''}`}
            title={
              diff?.total === null
                ? `檔案 ${peerLabel} 缺少此貨品`
                : `檔案 ${peerLabel} 的 Total − 現時 Total`
            }
          >
            {diff ? signed(diff.total) : '—'}
          </td>
          <td className="adopt-cell">
            {reference && editable && adoptedAdjText(reference) !== null ? (
              <button
                type="button"
                className="ghost small adopt-btn"
                title={`套用檔案 ${peerLabel} 的加/減：${signed(reference.adj)}`}
                onClick={() => onEdit(state.ref, adoptedAdjText(reference) ?? '')}
              >
                套用
              </button>
            ) : (
              <span className="muted">—</span>
            )}
          </td>
        </>
      ) : null}
    </tr>
  );
}

export function ItemTable({ rows, shop, edits, detailed, refMap, peerLabel, onEdit }: Props) {
  if (rows.length === 0) {
    return <div className="empty">此店鋪沒有符合條件的貨品</div>;
  }

  const hasRef = refMap !== null;

  return (
    <div className="table-scroll">
      <table className="grid">
        <thead>
          <tr>
            {detailed ? <th className="row-num">列</th> : null}
            {detailed ? <th>分類</th> : null}
            {detailed ? <th>貨號</th> : null}
            {detailed ? <th>日文名</th> : null}
            <th>中文名</th>
            <th>單位</th>
            {detailed ? <th className="num">倍數</th> : null}
            <th className="num">早貨</th>
            <th className="num">午貨</th>
            <th className="num">加/減</th>
            <th className="num">Total</th>
            {hasRef ? (
              <th className="num ref-head" title={`檔案 ${peerLabel} 的數值`}>
                {peerLabel}
              </th>
            ) : null}
            {hasRef ? <th className="num">差異</th> : null}
            {hasRef ? <th className="adopt-cell">套用</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <ShopRowView
              key={`${row.item.row}-${row.item.code}`}
              row={row}
              shop={shop}
              edits={edits}
              detailed={detailed}
              refMap={refMap}
              peerLabel={peerLabel}
              onEdit={onEdit}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
