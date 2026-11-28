export function estimateTotal(
  early: number | null,
  noon: number | null,
  adj: number | null,
  multiple: number | null,
): number {
  return Math.max(0, rawTotal(early, noon, adj, multiple));
}

export function rawTotal(
  early: number | null,
  noon: number | null,
  adj: number | null,
  multiple: number | null,
): number {
  const base = (early ?? 0) + (noon ?? 0) + (adj ?? 0);
  if (multiple !== null && Number.isFinite(multiple) && multiple > 0) {
    const steps = Math.ceil(base / multiple);
    return Number((steps * multiple).toFixed(10));
  }
  return Number(base.toFixed(10));
}

export function adjFloor(early: number | null, noon: number | null): number {
  return -((early ?? 0) + (noon ?? 0));
}

export function stepSize(multiple: number | null): number {
  return multiple !== null && Number.isFinite(multiple) && multiple > 0 ? multiple : 1;
}

export function parseQuantity(text: string): number | null {
  const trimmed = text.trim().replace(/^\+/, '');
  if (trimmed === '') return null;
  const normalized = /^-?\d+\.$/.test(trimmed) ? trimmed.slice(0, -1) : trimmed;
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

export function formatQuantity(value: number | null): string {
  if (value === null) return '';
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toPrecision(12)));
}

export function formatSigned(value: number | null): string {
  if (value === null) return '';
  const base = formatQuantity(value);
  return value > 0 ? `+${base}` : base;
}

export function stepQuantity(text: string, delta: number): string {
  return stepByMultiple(text, delta, null);
}

export function stepByMultiple(
  text: string,
  direction: number,
  multiple: number | null,
): string {
  const step = stepSize(multiple);
  const current = parseQuantity(text);
  return formatQuantity((current ?? 0) + direction * step);
}

export function stepAdj(
  text: string,
  direction: number,
  multiple: number | null,
  floor: number,
): string {
  const step = stepSize(multiple);
  const current = parseQuantity(text) ?? 0;
  let next = current + direction * step;
  if (direction < 0 && next < floor) next = floor;
  if (direction > 0 && current < floor && next < floor) next = floor;
  return formatQuantity(next);
}
