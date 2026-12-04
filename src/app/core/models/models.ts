import type { Timestamp } from 'firebase/firestore';

/** Language a document is written in. Each client has their own. */
export type Lang = 'sq' | 'mk' | 'en';

export const LANGS: readonly Lang[] = ['sq', 'mk', 'en'] as const;

export const LANG_LABELS: Record<Lang, string> = {
  sq: 'Shqip',
  mk: 'Македонски',
  en: 'English',
};

export interface Client {
  id: string;
  name: string;
  /** Lowercased name, kept for case-insensitive prefix search in Firestore. */
  nameLower: string;
  phone: string;
  /** Drives the language the printed work order is rendered in. */
  language: Lang;
  note: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Vehicle {
  id: string;
  clientId: string;
  /** As entered, e.g. "SK 1234 AB". */
  plate: string;
  /** Upper-cased, whitespace/dash stripped — used for lookup. */
  plateKey: string;
  make: string;
  model: string;
  year: number | null;
  vin: string;
  note: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type JobStatus = 'agreed' | 'done' | 'cancelled';

export const JOB_STATUSES: readonly JobStatus[] = ['agreed', 'done', 'cancelled'] as const;

/** A discount is either a flat currency amount or a percentage of the subtotal. */
export type DiscountType = 'amount' | 'percent';

export const DISCOUNT_TYPES: readonly DiscountType[] = ['amount', 'percent'] as const;

export type JobItemKind = 'part' | 'labor';

export interface JobItem {
  /** Local id, only needs to be unique within the job. */
  id: string;
  kind: JobItemKind;
  name: string;
  qty: number;
  unitPrice: number;
  /** Discount on this line alone — each part/labour line can differ. */
  discountType: DiscountType;
  /** As entered: a percent (0–100) or a currency amount, depending on discountType. */
  discountValue: number;
  /** The currency amount this line's discount actually removes — between 0 and qty*unitPrice. */
  discountAmount: number;
  /** (qty * unitPrice) − discountAmount, stored so the document is self-contained. */
  total: number;
}

/**
 * A work order. Created when the car is received with the AGREED scope, then
 * closed when the work is done — so what was agreed is timestamped before any
 * spanner is touched. Client and vehicle data are denormalized onto the job on
 * purpose: a printed work order must keep showing what was true on that day,
 * even if the client later changes their phone number or sells the car.
 */
export interface Job {
  id: string;
  /** Human-readable, sequential per year: "2026-0042". */
  number: string;

  clientId: string;
  clientName: string;
  clientPhone: string;
  clientLanguage: Lang;

  vehicleId: string;
  plate: string;
  vehicleLabel: string;

  status: JobStatus;

  /** What the client said was wrong — in their words. */
  complaint: string;
  /** What was actually done. */
  workDone: string;
  /** Anything else: advice given, parts refused by the client, etc. */
  note: string;

  odometerKm: number | null;

  items: JobItem[];
  partsTotal: number;
  laborTotal: number;
  /** partsTotal + laborTotal, before any line discounts. */
  subtotal: number;
  /** Sum of every line's own discountAmount. */
  discountAmount: number;
  /** subtotal − discountAmount. What the client actually pays. */
  total: number;
  currency: string;

  guaranteeMonths: number;

  /** When the car was received and the scope agreed. */
  agreedAt: Timestamp;
  /** When the car was handed back. Null while the job is open. */
  doneAt: Timestamp | null;
  /** doneAt + guaranteeMonths. Null while the job is open. */
  guaranteeUntil: Timestamp | null;

  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/**
 * booked → the car is expected; arrived → it came and a work order was opened
 * from it; noShow → it never came. A cancelled booking is simply deleted.
 */
export type AppointmentStatus = 'booked' | 'arrived' | 'noShow';

/**
 * A booked visit. Deliberately loose: bookings arrive by phone, often from
 * someone not in the register yet, so name, phone and car are free text.
 * Picking an existing client or car links it, which lets "start work order"
 * prefill the job. Nothing here is printed — the work order stays the record.
 */
export interface Appointment {
  id: string;
  /**
   * Local calendar day, yyyy-MM-dd. A plain string rather than a Timestamp so
   * a 09:00 booking can never drift to another day across timezones or DST.
   */
  day: string;
  /** HH:mm, 24-hour. */
  time: string;

  clientId: string | null;
  clientName: string;
  clientPhone: string;

  vehicleId: string | null;
  /** As typed ("Golf 7"), or the linked car's label. */
  vehicleText: string;
  /** Only known when a registered car is linked. */
  plate: string;

  /** What the client said it is for — becomes the job's complaint. */
  reason: string;

  status: AppointmentStatus;
  /** The work order opened from this booking. */
  jobId: string | null;

  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

/** Shop identity printed on every work order. */
export interface ShopSettings {
  name: string;
  phone: string;
  address: string;
  currency: string;
  guaranteeMonths: number;
  /** Optional extra line printed under the guarantee clause, per language. */
  footerNote: Record<Lang, string>;
  /** Opening hours shown on the schedule, HH:mm. */
  dayStart: string;
  dayEnd: string;
  /** Length of one row on the schedule. */
  slotMinutes: number;
}

export const SLOT_LENGTHS: readonly number[] = [15, 30, 60] as const;

export const DEFAULT_SETTINGS: ShopSettings = {
  name: '',
  phone: '',
  address: '',
  currency: 'MKD',
  guaranteeMonths: 1,
  footerNote: { sq: '', mk: '', en: '' },
  dayStart: '08:00',
  dayEnd: '18:00',
  slotMinutes: 30,
};

/** Remembered part name + last price, for autocomplete when adding job items. */
export interface PartSuggestion {
  id: string;
  name: string;
  kind: JobItemKind;
  lastPrice: number;
  count: number;
}
