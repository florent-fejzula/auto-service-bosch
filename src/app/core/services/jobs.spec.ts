import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import type { Job, JobItem } from '../models/models';
import { computeTotals, isUnderGuarantee, lineTotal } from './jobs';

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
    expect(totals).toEqual({ partsTotal: 2500, laborTotal: 800, total: 3300 });
  });

  it('does not accumulate floating point noise', () => {
    const totals = computeTotals([
      item({ qty: 3, unitPrice: 0.1 }),
      item({ qty: 1, unitPrice: 0.2 }),
    ]);
    expect(totals.total).toBe(0.5);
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
