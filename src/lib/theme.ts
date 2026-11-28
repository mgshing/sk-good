export type Rgb = { r: number; g: number; b: number };

const DEFAULT_SCHEME: Record<number, string> = {
  0: 'FFFFFF',
  1: '000000',
  2: 'E7E6E6',
  3: '44546A',
  4: '4472C4',
  5: 'ED7D31',
  6: 'A5A5A5',
  7: 'FFC000',
  8: '5B9BD5',
  9: '70AD47',
  10: '0563C1',
  11: '954F72',
};

const SLOT_ORDER = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
] as const;

export type ThemeScheme = Record<number, string>;

function pickColor(body: string): string | null {
  const srgb = /<a:srgbClr\s+val="([0-9A-Fa-f]{6})"/.exec(body);
  if (srgb) return srgb[1].toUpperCase();
  const sys = /<a:sysClr\b[^>]*lastClr="([0-9A-Fa-f]{6})"/.exec(body);
  if (sys) return sys[1].toUpperCase();
  return null;
}

export function parseThemeScheme(themeXml: string | null): ThemeScheme {
  const scheme: ThemeScheme = { ...DEFAULT_SCHEME };
  if (!themeXml) return scheme;

  const block = /<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/.exec(themeXml);
  if (!block) return scheme;

  for (let i = 0; i < SLOT_ORDER.length; i++) {
    const slot = SLOT_ORDER[i];
    const re = new RegExp(`<a:${slot}>([\\s\\S]*?)</a:${slot}>`);
    const m = re.exec(block[0]);
    if (!m) continue;
    const color = pickColor(m[1]);
    if (color) scheme[i] = color;
  }
  return scheme;
}

export function hexToRgb(hex: string): Rgb {
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

export function applyTint(hex: string, tint: number | null): Rgb {
  const { r, g, b } = hexToRgb(hex);
  if (tint === null || !Number.isFinite(tint) || tint === 0) return { r, g, b };
  const channel = (value: number): number => {
    const c = value / 255;
    const next = tint < 0 ? c * (1 + tint) : c * (1 - tint) + tint;
    return Math.round(Math.max(0, Math.min(1, next)) * 255);
  };
  return { r: channel(r), g: channel(g), b: channel(b) };
}

const DARK_THRESHOLD = 80;

export function isDarkRgb(rgb: Rgb): boolean {
  return Math.max(rgb.r, rgb.g, rgb.b) < DARK_THRESHOLD;
}
