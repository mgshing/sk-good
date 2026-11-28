import { describe, expect, it } from 'vitest';
import {
  applyTint,
  hexToRgb,
  isDarkRgb,
  parseThemeScheme,
} from '../src/lib/theme';

const THEME = `<?xml version="1.0" encoding="UTF-8"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
<a:themeElements><a:clrScheme name="Office">
<a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1>
<a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>
<a:dk2><a:srgbClr val="44546A"/></a:dk2>
<a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
<a:accent1><a:srgbClr val="4472C4"/></a:accent1>
<a:accent2><a:srgbClr val="ED7D31"/></a:accent2>
<a:accent3><a:srgbClr val="A5A5A5"/></a:accent3>
<a:accent4><a:srgbClr val="FFC000"/></a:accent4>
<a:accent5><a:srgbClr val="5B9BD5"/></a:accent5>
<a:accent6><a:srgbClr val="70AD47"/></a:accent6>
<a:hlink><a:srgbClr val="0563C1"/></a:hlink>
<a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
</a:clrScheme></a:themeElements></a:theme>`;

describe('parseThemeScheme', () => {
  it('Excel theme 索引 0=lt1、1=dk1（不可對調）', () => {
    const scheme = parseThemeScheme(THEME);
    expect(scheme[0]).toBe('FFFFFF');
    expect(scheme[1]).toBe('000000');
    expect(scheme[2]).toBe('E7E6E6');
    expect(scheme[3]).toBe('44546A');
  });

  it('accent 索引 4..9 對應 accent1..accent6', () => {
    const scheme = parseThemeScheme(THEME);
    expect(scheme[4]).toBe('4472C4');
    expect(scheme[5]).toBe('ED7D31');
    expect(scheme[9]).toBe('70AD47');
  });

  it('沒有 theme 時使用 Office 預設', () => {
    const scheme = parseThemeScheme(null);
    expect(scheme[0]).toBe('FFFFFF');
    expect(scheme[1]).toBe('000000');
  });
});

describe('applyTint', () => {
  it('負 tint 會變暗', () => {
    expect(applyTint('FFFFFF', -0.15)).toEqual({ r: 217, g: 217, b: 217 });
  });

  it('正 tint 會變亮', () => {
    expect(applyTint('ED7D31', 0.6)).toEqual({ r: 248, g: 203, b: 173 });
  });

  it('沒有 tint 時原樣返回', () => {
    expect(applyTint('ED7D31', null)).toEqual(hexToRgb('ED7D31'));
  });
});

describe('isDarkRgb', () => {
  it('純黑、接近黑判定為深色', () => {
    expect(isDarkRgb({ r: 0, g: 0, b: 0 })).toBe(true);
    expect(isDarkRgb({ r: 40, g: 40, b: 40 })).toBe(true);
  });

  it('藍色、深藍灰、灰、白不算深色', () => {
    expect(isDarkRgb(hexToRgb('00B0F0'))).toBe(false);
    expect(isDarkRgb(hexToRgb('44546A'))).toBe(false);
    expect(isDarkRgb(hexToRgb('808080'))).toBe(false);
    expect(isDarkRgb(hexToRgb('FFFFFF'))).toBe(false);
  });
});
