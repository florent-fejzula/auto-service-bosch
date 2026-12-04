import { DEFAULT_SETTINGS } from '../models/models';
import { formatTime, parseTime } from './format';

export interface SlotRow<T> {
  /** HH:mm the row starts at. */
  time: string;
  items: T[];
}

/**
 * Start times of the rows on the schedule, from opening up to (not including)
 * closing. Settings that make no sense — closing before opening, a zero step —
 * fall back to the defaults rather than showing an empty day.
 */
export function timeSlots(dayStart: string, dayEnd: string, slotMinutes: number): string[] {
  let from = parseTime(dayStart);
  let to = parseTime(dayEnd);
  if (from === null || to === null || to <= from) {
    from = parseTime(DEFAULT_SETTINGS.dayStart)!;
    to = parseTime(DEFAULT_SETTINGS.dayEnd)!;
  }
  const step = Math.max(5, Math.round(slotMinutes) || DEFAULT_SETTINGS.slotMinutes);
  const slots: string[] = [];
  for (let minute = from; minute < to; minute += step) slots.push(formatTime(minute));
  return slots;
}

/**
 * Puts each appointment into the row it falls in: 09:15 sits in the 09:00 row
 * when rows are 30 minutes. Bookings outside opening hours (an early 07:00, a
 * late 18:30) get a row of their own rather than disappearing.
 */
export function buildSlotRows<T extends { time: string }>(
  items: readonly T[],
  slots: readonly string[],
  dayEnd: string,
): SlotRow<T>[] {
  const rows = new Map<string, T[]>(slots.map((slot) => [slot, []]));
  const starts = slots.map((slot) => parseTime(slot) ?? -1);
  const end = parseTime(dayEnd);

  for (const item of items) {
    const minute = parseTime(item.time);
    let index = -1;
    if (minute !== null && (end === null || minute < end)) {
      for (let i = 0; i < starts.length && starts[i] <= minute; i++) index = i;
    }
    const key = index >= 0 ? slots[index] : item.time;
    const row = rows.get(key);
    if (row) row.push(item);
    else rows.set(key, [item]);
  }

  return [...rows.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([time, rowItems]) => ({ time, items: rowItems }));
}

/**
 * Where a new booking should start: the next row that has not begun yet when
 * booking for today, the first row of the day otherwise.
 */
export function suggestedSlot(
  slots: readonly string[],
  isToday: boolean,
  nowMinutes: number,
): string {
  const first = slots[0] ?? DEFAULT_SETTINGS.dayStart;
  if (!isToday) return first;
  return slots.find((slot) => (parseTime(slot) ?? 0) >= nowMinutes) ?? first;
}
