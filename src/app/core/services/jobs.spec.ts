import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import type { Job, JobItem } from '../models/models';
import { computeDiscount, computeTotals, isUnderGuarantee, lineTotal } from './jobs';

const item = (over: Partial<JobItem>): JobItem => ({
  id: 'x',
  kind: 'part',
  name: 'part',
  qty: 1,
  unitPrice: 0,
  total: 0,
  ...over,
});

describe('totals', () => {
  it('multiplies quantity by unit price', () => {
    expect(lineTotal({ qty: 2, unitPrice: 1250 })).toBe(2500);
    expect(lineTotal({ qty: 0.5, unitPrice: 999 })).toBe(499.5);
  });

  it('splits parts from labour', () => {
    const totals = computeTotals([
      item({ kind: 'part', qty: 2, unitPrice: 1000 }),
      item({ kind: 'part', qty: 1, unitPrice: 500 }),
      item({ kind: 'labor', qty: 1, unitPrice: 800 }),
    ]);
    expect(totals).toEqual({
      partsTotal: 2500,
      laborTotal: 800,
      subtotal: 3300,
      discountAmount: 0,
      total: 3300,
    });
  });

  it('does not accumulate floating point noise', () => {
    const totals = computeTotals([
      item({ qty: 3, unitPrice: 0.1 }),
      item({ qty: 1, unitPrice: 0.2 }),
    ]);
    expect(totals.total).toBe(0.5);
  });
});

describe('computeDiscount', () => {
  it('subtracts a flat amount', () => {
    expect(computeDiscount(3300, 'amount', 300)).toBe(300);
  });

  it('computes a percentage of the subtotal', () => {
    expect(computeDiscount(2000, 'percent', 10)).toBe(200);
  });

  it('never exceeds the subtotal, however large the input', () => {
    expect(computeDiscount(1000, 'amount', 5000)).toBe(1000);
    expect(computeDiscount(1000, 'percent', 150)).toBe(1000);
  });

  it('ignores zero, missing, or negative values', () => {
    expect(computeDiscount(1000, 'amount', 0)).toBe(0);
    expect(computeDiscount(1000, 'amount', -50)).toBe(0);
  });
});

describe('computeTotals with a discount', () => {
  const items = [item({ kind: 'part', qty: 1, unitPrice: 2000 })];

  it('applies a flat discount to the grand total, not the subtotal', () => {
    const totals = computeTotals(items, 'amount', 500);
    expect(totals).toEqual({
      partsTotal: 2000,
      laborTotal: 0,
      subtotal: 2000,
      discountAmount: 500,
      total: 1500,
    });
  });

  it('applies a percentage discount', () => {
    const totals = computeTotals(items, 'percent', 10);
    expect(totals.discountAmount).toBe(200);
    expect(totals.total).toBe(1800);
  });
});

describe('isUnderGuarantee', () => {
  const base = (over: Partial<Job>): Job =>
    ({ status: 'done', guaranteeUntil: null, ...over }) as Job;

  it('is false while the job is still open', () => {
    expect(isUnderGuarantee(base({ status: 'agreed' }))).toBe(false);
  });

  it('is true up to and including the last day', () => {
    const until = new Date(2026, 5, 10);
    const job = base({ guaranteeUntil: Timestamp.fromDate(until) });
    expect(isUnderGuarantee(job, new Date(2026, 5, 9))).toBe(true);
    expect(isUnderGuarantee(job, until)).toBe(true);
    expect(isUnderGuarantee(job, new Date(2026, 5, 11))).toBe(false);
  });
});
