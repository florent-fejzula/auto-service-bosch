import { describe, expect, it } from 'vitest';
import { DICTIONARIES, en, mk, monthsPeriod, sq } from './translations';

describe('translations', () => {
  it('keeps every language in sync with the Albanian source', () => {
    const keys = Object.keys(sq).sort();
    expect(Object.keys(mk).sort()).toEqual(keys);
    expect(Object.keys(en).sort()).toEqual(keys);
  });

  it('has no empty strings', () => {
    for (const [lang, dict] of Object.entries(DICTIONARIES)) {
      for (const [key, value] of Object.entries(dict)) {
        expect(value.trim(), `${lang}.${key}`).not.toBe('');
      }
    }
  });

  it('keeps the {period} placeholder in the guarantee clause', () => {
    for (const dict of Object.values(DICTIONARIES)) {
      expect(dict['print.guaranteeClause']).toContain('{period}');
      expect(dict['print.guaranteeUntil']).toContain('{date}');
    }
  });

  it('spells the guarantee period per language', () => {
    expect(monthsPeriod(1, 'sq')).toBe('1 (një) muaj');
    expect(monthsPeriod(1, 'mk')).toBe('1 (еден) месец');
    expect(monthsPeriod(1, 'en')).toBe('1 (one) month');
    expect(monthsPeriod(3, 'mk')).toBe('3 месеци');
    expect(monthsPeriod(3, 'en')).toBe('3 months');
  });
});
