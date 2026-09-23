import { Injectable, inject } from '@angular/core';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type Query,
  type QueryConstraint,
} from 'firebase/firestore';
import { injectFirestore } from '../firebase';
import type { DiscountType, Job, JobItem, JobItemKind, JobStatus, Lang } from '../models/models';
import { addMonths } from '../utils/format';
import { Clients } from './clients';
import { liveDoc, liveQuery, type Live } from './live-query';
import { Parts } from './parts';
import { Settings } from './settings';
import { Vehicles, vehicleLabel } from './vehicles';

export interface JobInput {
  clientId: string;
  vehicleId: string;
  complaint: string;
  workDone: string;
  note: string;
  odometerKm: number | null;
  items: JobItem[];
  /** Date the car was received; defaults to today for a new job. */
  agreedAt: Date;
}

export interface JobFilters {
  clientId: string | null;
  vehicleId: string | null;
  status: JobStatus | null;
  from: Date | null;
  to: Date | null;
}

export const EMPTY_FILTERS: JobFilters = {
  clientId: null,
  vehicleId: null,
  status: null,
  from: null,
  to: null,
};

export interface Totals {
  partsTotal: number;
  laborTotal: number;
  /** partsTotal + laborTotal, before any discount. */
  subtotal: number;
  discountAmount: number;
  total: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** qty * unitPrice, before this line's own discount. */
export function lineSubtotal(item: Pick<JobItem, 'qty' | 'unitPrice'>): number {
  return round2((item.qty || 0) * (item.unitPrice || 0));
}

/**
 * The currency amount a discount actually removes. Clamped to [0, subtotal] so
 * a mistyped value (110%, or a flat amount bigger than the bill) can never
 * push the total negative — worst case the job becomes free, never a refund.
 */
export function computeDiscount(subtotal: number, type: DiscountType, value: number): number {
  if (!value || value <= 0 || subtotal <= 0) return 0;
  const raw = type === 'percent' ? (subtotal * value) / 100 : value;
  return round2(Math.min(Math.max(raw, 0), subtotal));
}

export function lineDiscount(
  item: Pick<JobItem, 'qty' | 'unitPrice' | 'discountType' | 'discountValue'>,
): number {
  return computeDiscount(lineSubtotal(item), item.discountType, item.discountValue);
}

/** This line's net contribution: lineSubtotal minus its own discount. */
export function lineTotal(
  item: Pick<JobItem, 'qty' | 'unitPrice' | 'discountType' | 'discountValue'>,
): number {
  return round2(lineSubtotal(item) - lineDiscount(item));
}

export function computeTotals(items: readonly JobItem[]): Totals {
  let partsTotal = 0;
  let laborTotal = 0;
  let discountAmount = 0;
  for (const item of items) {
    const gross = lineSubtotal(item);
    if (item.kind === 'part') partsTotal += gross;
    else laborTotal += gross;
    discountAmount += lineDiscount(item);
  }
  partsTotal = round2(partsTotal);
  laborTotal = round2(laborTotal);
  discountAmount = round2(discountAmount);
  const subtotal = round2(partsTotal + laborTotal);
  return {
    partsTotal,
    laborTotal,
    subtotal,
    discountAmount,
    total: round2(subtotal - discountAmount),
  };
}

export function toJob(id: string, data: DocumentData): Job {
  const rawItems = (data['items'] as DocumentData[]) ?? [];
  return {
    id,
    number: (data['number'] as string) ?? '',
    clientId: (data['clientId'] as string) ?? '',
    clientName: (data['clientName'] as string) ?? '',
    clientPhone: (data['clientPhone'] as string) ?? '',
    clientLanguage: (data['clientLanguage'] as Lang) ?? 'sq',
    vehicleId: (data['vehicleId'] as string) ?? '',
    plate: (data['plate'] as string) ?? '',
    vehicleLabel: (data['vehicleLabel'] as string) ?? '',
    status: (data['status'] as JobStatus) ?? 'agreed',
    complaint: (data['complaint'] as string) ?? '',
    workDone: (data['workDone'] as string) ?? '',
    note: (data['note'] as string) ?? '',
    odometerKm: (data['odometerKm'] as number) ?? null,
    items: rawItems.map((item, index) => ({
      id: (item['id'] as string) ?? `i${index}`,
      kind: (item['kind'] as JobItemKind) ?? 'part',
      name: (item['name'] as string) ?? '',
      qty: (item['qty'] as number) ?? 1,
      unitPrice: (item['unitPrice'] as number) ?? 0,
      // Jobs written before per-line discounts existed simply had none.
      discountType: (item['discountType'] as DiscountType) ?? 'amount',
      discountValue: (item['discountValue'] as number) ?? 0,
      discountAmount: (item['discountAmount'] as number) ?? 0,
      total: (item['total'] as number) ?? 0,
    })),
    partsTotal: (data['partsTotal'] as number) ?? 0,
    laborTotal: (data['laborTotal'] as number) ?? 0,
    // Fall back to parts+labour for jobs written before discounts existed.
    subtotal:
      (data['subtotal'] as number) ??
      round2(((data['partsTotal'] as number) ?? 0) + ((data['laborTotal'] as number) ?? 0)),
    discountAmount: (data['discountAmount'] as number) ?? 0,
    total: (data['total'] as number) ?? 0,
    currency: (data['currency'] as string) ?? '',
    guaranteeMonths: (data['guaranteeMonths'] as number) ?? 1,
    agreedAt: (data['agreedAt'] as Timestamp) ?? Timestamp.now(),
    doneAt: (data['doneAt'] as Timestamp) ?? null,
    guaranteeUntil: (data['guaranteeUntil'] as Timestamp) ?? null,
    createdAt: data['createdAt'] ?? null,
    updatedAt: data['updatedAt'] ?? null,
  };
}

export function isUnderGuarantee(job: Job, now = new Date()): boolean {
  if (job.status !== 'done' || !job.guaranteeUntil) return false;
  return job.guaranteeUntil.toDate().getTime() >= now.getTime();
}

@Injectable({ providedIn: 'root' })
export class Jobs {
  private readonly db = injectFirestore();
  private readonly ref = collection(this.db, 'jobs');
  private readonly clients = inject(Clients);
  private readonly vehicles = inject(Vehicles);
  private readonly settings = inject(Settings);
  private readonly parts = inject(Parts);

  /** Everything still in the shop. Small by definition, so always live. */
  private readonly openLive = liveQuery(
    () => query(this.ref, where('status', '==', 'agreed'), orderBy('agreedAt', 'desc')),
    toJob,
  );
  readonly open = this.openLive.data;

  queryFor(filters: JobFilters, max = 400): Query<DocumentData> {
    const constraints: QueryConstraint[] = [];
    if (filters.clientId) constraints.push(where('clientId', '==', filters.clientId));
    if (filters.vehicleId) constraints.push(where('vehicleId', '==', filters.vehicleId));
    if (filters.status) constraints.push(where('status', '==', filters.status));
    if (filters.from) constraints.push(where('agreedAt', '>=', Timestamp.fromDate(filters.from)));
    if (filters.to) {
      const end = new Date(filters.to);
      end.setHours(23, 59, 59, 999);
      constraints.push(where('agreedAt', '<=', Timestamp.fromDate(end)));
    }
    constraints.push(orderBy('agreedAt', 'desc'), limit(max));
    return query(this.ref, ...constraints);
  }

  /** Call from a component field initializer; re-runs when the filters change. */
  watch(filtersFn: () => JobFilters): Live<Job[]> {
    return liveQuery(() => this.queryFor(filtersFn()), toJob);
  }

  /** A single client's whole history. Null id means nothing is queried. */
  watchByClient(idFn: () => string | null | undefined): Live<Job[]> {
    return liveQuery(() => {
      const id = idFn();
      return id
        ? query(this.ref, where('clientId', '==', id), orderBy('agreedAt', 'desc'), limit(300))
        : null;
    }, toJob);
  }

  watchRecent(max = 20): Live<Job[]> {
    return liveQuery(() => query(this.ref, orderBy('agreedAt', 'desc'), limit(max)), toJob);
  }

  /** Finished work since a date — the dashboard's "this month" figure. */
  watchDoneSince(fromFn: () => Date): Live<Job[]> {
    return liveQuery(
      () =>
        query(
          this.ref,
          where('status', '==', 'done'),
          where('doneAt', '>=', Timestamp.fromDate(fromFn())),
          orderBy('doneAt', 'desc'),
        ),
      toJob,
    );
  }

  watchOne(idFn: () => string | null): Live<Job | null> {
    return liveDoc(() => {
      const id = idFn();
      return id ? doc(this.ref, id) : null;
    }, toJob);
  }

  async create(input: JobInput): Promise<string> {
    const snapshot = this.snapshotOf(input);
    const items = input.items.map(normalizeItem);
    const totals = computeTotals(items);
    const agreedAt = Timestamp.fromDate(input.agreedAt);
    const number = await this.nextNumber(input.agreedAt.getFullYear());

    const ref = await addDoc(this.ref, {
      number,
      ...snapshot,
      status: 'agreed' satisfies JobStatus,
      complaint: input.complaint.trim(),
      workDone: input.workDone.trim(),
      note: input.note.trim(),
      odometerKm: input.odometerKm,
      items,
      ...totals,
      currency: this.settings.currency(),
      guaranteeMonths: this.settings.guaranteeMonths(),
      agreedAt,
      doneAt: null,
      guaranteeUntil: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void this.parts.remember(input.items).catch(() => undefined);
    return ref.id;
  }

  async update(id: string, input: JobInput): Promise<void> {
    const items = input.items.map(normalizeItem);
    const totals = computeTotals(items);
    await updateDoc(doc(this.ref, id), {
      ...this.snapshotOf(input),
      complaint: input.complaint.trim(),
      workDone: input.workDone.trim(),
      note: input.note.trim(),
      odometerKm: input.odometerKm,
      items,
      ...totals,
      agreedAt: Timestamp.fromDate(input.agreedAt),
      updatedAt: serverTimestamp(),
    });
    void this.parts.remember(input.items).catch(() => undefined);
  }

  /** Closing the job is what starts the guarantee clock. */
  async markDone(job: Job, doneAt = new Date()): Promise<void> {
    const months = job.guaranteeMonths || this.settings.guaranteeMonths();
    await updateDoc(doc(this.ref, job.id), {
      status: 'done' satisfies JobStatus,
      doneAt: Timestamp.fromDate(doneAt),
      guaranteeMonths: months,
      guaranteeUntil: Timestamp.fromDate(addMonths(doneAt, months)),
      updatedAt: serverTimestamp(),
    });
  }

  async reopen(id: string): Promise<void> {
    await updateDoc(doc(this.ref, id), {
      status: 'agreed' satisfies JobStatus,
      doneAt: null,
      guaranteeUntil: null,
      updatedAt: serverTimestamp(),
    });
  }

  async cancel(id: string): Promise<void> {
    await updateDoc(doc(this.ref, id), {
      status: 'cancelled' satisfies JobStatus,
      updatedAt: serverTimestamp(),
    });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.ref, id));
  }

  /**
   * Client and vehicle details are copied onto the job. A printed work order is
   * evidence of a particular day: it must not change because the client later
   * renumbered their phone or the car changed hands.
   */
  private snapshotOf(input: JobInput) {
    const client = this.clients.get(input.clientId);
    const vehicle = this.vehicles.get(input.vehicleId);
    return {
      clientId: input.clientId,
      clientName: client?.name ?? '',
      clientPhone: client?.phone ?? '',
      clientLanguage: client?.language ?? ('sq' as Lang),
      vehicleId: input.vehicleId,
      plate: vehicle?.plate ?? '',
      vehicleLabel: vehicle ? vehicleLabel(vehicle) : '',
    };
  }

  /**
   * Sequential per year: 2026-0001, 2026-0002. A transaction keeps it correct
   * when the shop is online; offline it falls back to "highest known + 1",
   * which is safe here because one person writes these.
   */
  private async nextNumber(year: number): Promise<string> {
    const format = (seq: number) => `${year}-${String(seq).padStart(4, '0')}`;
    const counter = doc(this.db, 'counters', `jobs-${year}`);
    try {
      const seq = await runTransaction(this.db, async (tx) => {
        const snap = await tx.get(counter);
        const next = ((snap.exists() ? (snap.data()['seq'] as number) : 0) || 0) + 1;
        tx.set(counter, { seq: next, year }, { merge: true });
        return next;
      });
      return format(seq);
    } catch {
      return format((await this.highestSeq(year)) + 1);
    }
  }

  private async highestSeq(year: number): Promise<number> {
    const snap = await getDocs(
      query(
        this.ref,
        where('number', '>=', `${year}-`),
        where('number', '<', `${year}-:`),
        orderBy('number', 'desc'),
        limit(1),
      ),
    );
    const latest = snap.docs[0]?.data()['number'] as string | undefined;
    const seq = latest ? Number(latest.split('-')[1]) : 0;
    return Number.isFinite(seq) ? seq : 0;
  }
}

function normalizeItem(item: JobItem): JobItem {
  const qty = item.qty || 0;
  const unitPrice = item.unitPrice || 0;
  const discountType = item.discountType ?? 'amount';
  const discountValue = Math.max(0, item.discountValue || 0);
  const discountAmount = computeDiscount(lineSubtotal({ qty, unitPrice }), discountType, discountValue);
  return {
    id: item.id,
    kind: item.kind,
    name: item.name.trim(),
    qty,
    unitPrice,
    discountType,
    discountValue,
    discountAmount,
    total: round2(lineSubtotal({ qty, unitPrice }) - discountAmount),
  };
}
