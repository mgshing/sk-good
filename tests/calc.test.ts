import { describe, expect, it } from 'vitest';
import {
  adjFloor,
  estimateTotal,
  formatQuantity,
  formatSigned,
  parseQuantity,
  rawTotal,
  stepAdj,
  stepByMultiple,
  stepQuantity,
} from '../src/lib/calc';

describe('stepQuantity', () => {
  it('空白視為 0', () => {
    expect(stepQuantity('', 1)).toBe('1');
    expect(stepQuantity('', -1)).toBe('-1');
  });

  it('正數加減', () => {
    expect(stepQuantity('3', 1)).toBe('4');
    expect(stepQuantity('3', -1)).toBe('2');
  });

  it('跨過零', () => {
    expect(stepQuantity('0', -1)).toBe('-1');
    expect(stepQuantity('-1', 1)).toBe('0');
  });

  it('負數繼續減', () => {
    expect(stepQuantity('-2', -1)).toBe('-3');
  });

  it('支援小數', () => {
    expect(stepQuantity('1.5', 1)).toBe('2.5');
    expect(stepQuantity('0.5', -1)).toBe('-0.5');
  });

  it('無效輸入視為 0', () => {
    expect(stepQuantity('abc', 1)).toBe('1');
    expect(stepQuantity('-', -1)).toBe('-1');
  });

  it('不設上下限', () => {
    expect(stepQuantity('99', 1)).toBe('100');
    expect(stepQuantity('-99', -1)).toBe('-100');
  });
});

describe('stepByMultiple', () => {
  it('按倍數遞增遞減', () => {
    expect(stepByMultiple('', 1, 4)).toBe('4');
    expect(stepByMultiple('', -1, 4)).toBe('-4');
    expect(stepByMultiple('4', 1, 4)).toBe('8');
    expect(stepByMultiple('8', -1, 4)).toBe('4');
  });

  it('倍數為 1 時等於 ±1', () => {
    expect(stepByMultiple('3', 1, 1)).toBe('4');
    expect(stepByMultiple('3', -1, 1)).toBe('2');
  });

  it('倍數空白或 0 時退回 ±1', () => {
    expect(stepByMultiple('3', 1, null)).toBe('4');
    expect(stepByMultiple('3', 1, 0)).toBe('4');
    expect(stepByMultiple('3', -1, -5)).toBe('2');
  });

  it('支援小數倍數', () => {
    expect(stepByMultiple('1', 1, 0.5)).toBe('1.5');
    expect(stepByMultiple('1.5', -1, 0.5)).toBe('1');
  });

  it('跨越零點', () => {
    expect(stepByMultiple('0', -1, 5)).toBe('-5');
    expect(stepByMultiple('-5', 1, 5)).toBe('0');
  });
});

describe('formatQuantity', () => {
  it('整數不加小數點', () => {
    expect(formatQuantity(4)).toBe('4');
    expect(formatQuantity(0)).toBe('0');
    expect(formatQuantity(-3)).toBe('-3');
  });

  it('空白回傳空字串', () => {
    expect(formatQuantity(null)).toBe('');
  });

  it('去除浮點誤差', () => {
    expect(formatQuantity(0.1 + 0.2)).toBe('0.3');
  });
});

describe('parseQuantity', () => {
  it('接受整數、負數、小數', () => {
    expect(parseQuantity('12')).toBe(12);
    expect(parseQuantity('-3')).toBe(-3);
    expect(parseQuantity('1.5')).toBe(1.5);
    expect(parseQuantity(' 7 ')).toBe(7);
  });

  it('拒絕無效格式', () => {
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
    expect(parseQuantity('1-2')).toBeNull();
    expect(parseQuantity('1.2.3')).toBeNull();
    expect(parseQuantity('.')).toBeNull();
    expect(parseQuantity('-')).toBeNull();
    expect(parseQuantity('-.')).toBeNull();
  });

  it('接受輸入中的結尾小數點', () => {
    expect(parseQuantity('5.')).toBe(5);
    expect(parseQuantity('-2.')).toBe(-2);
  });
});


describe('adjFloor', () => {
  it('floor = -(early + noon)', () => {
    expect(adjFloor(28, 0)).toBe(-28);
    expect(adjFloor(20, 4)).toBe(-24);
    expect(adjFloor(0, 0)).toBe(-0);
  });

  it('空白視為 0', () => {
    expect(adjFloor(null, null)).toBe(-0);
    expect(adjFloor(null, 5)).toBe(-5);
  });
});

describe('stepAdj', () => {
  it('正常加減一個倍數', () => {
    expect(stepAdj('', 1, 4, -28)).toBe('4');
    expect(stepAdj('4', 1, 4, -28)).toBe('8');
    expect(stepAdj('8', -1, 4, -28)).toBe('4');
  });

  it('減到下限時 clamp', () => {
    expect(stepAdj('-28', -1, 4, -28)).toBe('-28');
    expect(stepAdj('-26', -1, 4, -28)).toBe('-28');
  });

  it('已低於下限時往上仍不低於下限', () => {
    expect(stepAdj('-40', 1, 4, -28)).toBe('-28');
  });

  it('下限為 0 時不可減到負數', () => {
    expect(stepAdj('0', -1, 4, 0)).toBe('0');
    expect(stepAdj('', -1, 1, 0)).toBe('0');
  });
});

describe('formatSigned', () => {
  it('正數加 + 號，負數與 0 原樣', () => {
    expect(formatSigned(8)).toBe('+8');
    expect(formatSigned(-2)).toBe('-2');
    expect(formatSigned(0)).toBe('0');
    expect(formatSigned(null)).toBe('');
  });
});

describe('parseQuantity 前導加號', () => {
  it('接受 +8', () => {
    expect(parseQuantity('+8')).toBe(8);
    expect(parseQuantity(' +2.5 ')).toBe(2.5);
  });

  it('單獨 + 仍為無效', () => {
    expect(parseQuantity('+')).toBeNull();
  });
});

describe('estimateTotal 夾住負數', () => {
  it('不會回傳負數', () => {
    expect(estimateTotal(2, 0, -5, 1)).toBe(0);
    expect(estimateTotal(0, 0, -4, 4)).toBe(0);
    expect(rawTotal(2, 0, -5, 1)).toBe(-3);
  });

  it('正常情況不受影響', () => {
    expect(estimateTotal(28, 0, 3, 4)).toBe(32);
    expect(estimateTotal(24, 0, 0, 4)).toBe(24);
  });
});
