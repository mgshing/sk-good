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

export function ItemCards({
  rows,
  shop,
  edits,
  detailed,
  refMap,
  peerLabel,
  onEdit,
}: Props) {
  if (rows.length === 0) {
    return <div className="empty">此店鋪沒有符合條件的貨品</div>;
  }

  const hasRef = refMap !== null;

  return (
    <div className="card-list">
      {rows.map((row) => {
        const { item, editable, section } = row;

        if (section) {
          const primary = item.nameJp || item.nameZh || item.category;
          const secondary = item.nameJp && item.nameZh ? item.nameZh : '';
          return (
            <div className="card-section" key={`section-${item.row}`}>
              {primary}
              {secondary ? <span className="section-note">　{secondary}</span> : null}
            </div>
          );
        }

        const state = adjState(item, shop, edits, editable);
        const isText = state.textValue !== null;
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
        const adoptText = reference ? adoptedAdjText(reference) : null;

        return (
          <div
            className={`card${state.changed ? ' is-changed' : ''}${
              state.belowFloor ? ' is-below' : ''
            }${diff?.any ? ' has-diff' : ''}`}
            key={`${item.row}-${item.code}`}
          >
            {detailed ? (
              <div className="card-head">
                <span className="card-code">{item.code}</span>
                {item.unit ? <span className="card-unit">{item.unit}</span> : null}
                {item.multiple !== null ? (
                  <span className="card-mult">×{formatQuantity(item.multiple)}</span>
                ) : null}
                {item.category ? <span className="card-cat">{item.category}</span> : null}
                <span className="card-row">列 {item.row}</span>
              </div>
            ) : null}

            <div className="card-names">
              <div className="card-name">{displayName(item)}</div>
              {detailed && item.nameJp && item.nameZh ? (
                <div className="card-name zh">{item.nameJp}</div>
              ) : null}
            </div>

            <div className="card-nums">
              <span className="card-num">
                早<b>{formatQuantity(state.early)}</b>
              </span>
              <span className="card-num">
                午<b>{formatQuantity(state.noon)}</b>
              </span>
              <span className={`card-num total${isText ? ' is-warn' : ''}`}>
                Total
                <b>{isText ? '#VALUE!' : formatQuantity(state.total)}</b>
              </span>
              {!detailed && item.unit ? <span className="card-unit-inline">{item.unit}</span> : null}
            </div>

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
              <div className={`card-readonly${isText ? ' text-badge' : ''}`}>
                加/減 <b>{isText ? state.textValue : formatQuantity(state.originalAdj)}</b>
                {isText ? <span className="badge">文字</span> : null}
              </div>
            )}

            {hasRef ? (
              <div className="card-ref">
                <div className="card-ref-values">
                  {reference ? (
                    <>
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
                      <span
                        className={`card-diff${diff && diff.total !== null && diff.total !== 0 ? ' is-diff' : ''}`}
                      >
                        差異 {signed(diff?.total ?? null)}
                      </span>
                    </>
                  ) : (
                    <span className="muted">檔案 {peerLabel} 沒有此貨品</span>
                  )}
                </div>
                {reference && editable && adoptText !== null ? (
                  <button
                    type="button"
                    className="ghost small adopt-btn"
                    title={`套用檔案 ${peerLabel} 的加/減`}
                    onClick={() => onEdit(state.ref, adoptText)}
                  >
                    套用
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
