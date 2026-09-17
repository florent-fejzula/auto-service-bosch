import { describe, expect, it } from 'vitest';
import {
  addMonths,
  foldText,
  formatDate,
  formatKm,
  formatMoney,
  plateKey,
  slugify,
} from './format';

describe('addMonths', () => {
  it('keeps the same day of month', () => {
    expect(addMonths(new Date(2026, 0, 15), 1)).toEqual(new Date(2026, 1, 15));
  });

  it('clamps to the end of a shorter month', () => {
    expect(addMonths(new Date(2026, 0, 31), 1)).toEqual(new Date(2026, 1, 28));
    expect(addMonths(new Date(2024, 0, 31), 1)).toEqual(new Date(2024, 1, 29));
  });

  it('rolls over the year', () => {
    expect(addMonths(new Date(2026, 11, 20), 1)).toEqual(new Date(2027, 0, 20));
  });
});

describe('plateKey', () => {
  it('treats spacing and dashes as noise', () => {
    expect(plateKey('sk 1234 ab')).toBe('SK1234AB');
    expect(plateKey('SK-1234-AB')).toBe('SK1234AB');
  });
});

describe('formatting', () => {
  it('prints dates as dd.MM.yyyy', () => {
    expect(formatDate(new Date(2026, 8, 5))).toBe('05.09.2026');
    expect(formatDate(null)).toBe('—');
  });

  it('groups money and appends the currency', () => {
    // Whole amounts stay clean; anything with a fraction gets both decimals.
    expect(formatMoney(1234, 'MKD')).toBe('1.234 MKD');
    expect(formatMoney(1234.5, 'MKD')).toBe('1.234,50 MKD');
    expect(formatMoney(0, 'MKD')).toBe('0 MKD');
  });

  it('formats odometer readings', () => {
    expect(formatKm(210000)).toBe('210.000 km');
    expect(formatKm(null)).toBe('—');
  });

  it('folds accents for search', () => {
    expect(foldText('Këmbë')).toBe('kembe');
  });

  it('slugifies part names, Cyrillic included', () => {
    expect(slugify('Brake pads front')).toBe('brake-pads-front');
    expect(slugify('Плочки предни')).toBe('плочки-предни');
  });
});
