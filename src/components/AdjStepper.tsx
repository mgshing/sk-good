import { useRef, useState } from 'react';
import { formatQuantity, formatSigned, parseQuantity, stepAdj } from '../lib/calc';

const NUMERIC_INPUT = /^[+-]?\d*\.?\d*$/;

interface Props {
  code: string;
  value: string;
  original: string;
  invalid: boolean;
  changed: boolean;
  belowFloor: boolean;
  floor: number;
  multiple: number | null;
  onChange: (text: string) => void;
  onRevert: () => void;
}

export function AdjStepper({
  code,
  value,
  original,
  invalid,
  changed,
  belowFloor,
  floor,
  multiple,
  onChange,
  onRevert,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const step = multiple !== null && Number.isFinite(multiple) && multiple > 0 ? multiple : 1;
  const parsed = parseQuantity(value);
  const atFloor = parsed !== null && parsed <= floor;

  const stepValue = (direction: number) => {
    onChange(stepAdj(value, direction, multiple, floor));
    inputRef.current?.blur();
  };

  const display = focused ? value : (() => {
    const p = parseQuantity(value);
    return p === null ? value : formatSigned(p);
  })();

  return (
    <div className={`stepper${changed ? ' is-changed' : ''}`}>
      <button
        type="button"
        className="step-btn minus"
        aria-label={`減少 ${code} 的加減 ${formatQuantity(step)}`}
        title={atFloor ? `已達下限（Total = 0）` : `−${formatQuantity(step)}`}
        disabled={atFloor}
        onClick={() => stepValue(-1)}
      >
        −
      </button>
      <input
        ref={inputRef}
        className={`adj-input${invalid ? ' is-invalid' : ''}${changed ? ' is-changed' : ''}${
          belowFloor ? ' is-below' : ''
        }`}
        value={display}
        type="text"
        inputMode="decimal"
        pattern="[0-9]*"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        placeholder="0"
        title={
          belowFloor
            ? `不可低於 ${formatQuantity(floor)}，否則 Total 會變負數`
            : original === ''
              ? '原值：空白'
              : `原值：${original}`
        }
        onFocus={(e) => {
          setFocused(true);
          e.currentTarget.select();
        }}
        onBlur={() => {
          setFocused(false);
          const p = parseQuantity(value);
          if (p !== null) {
            const normalized = formatQuantity(p);
            if (normalized !== value) onChange(normalized);
          }
        }}
        onChange={(e) => {
          const next = e.target.value;
          if (next === '' || NUMERIC_INPUT.test(next)) onChange(next);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            onRevert();
            e.currentTarget.blur();
          }
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <button
        type="button"
        className="step-btn plus"
        aria-label={`增加 ${code} 的加減 ${formatQuantity(step)}`}
        title={`+${formatQuantity(step)}`}
        onClick={() => stepValue(1)}
      >
        +
      </button>
    </div>
  );
}
