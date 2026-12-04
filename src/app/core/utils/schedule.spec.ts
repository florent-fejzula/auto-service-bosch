import { describe, expect, it } from 'vitest';
import { formatDayLong, formatMonthYear, weekdayShort } from '../i18n/calendar';
import type { Appointment } from '../models/models';
import { appointmentDetails, appointmentTitle, toAppointment } from '../services/appointments';
import { addDays, formatTime, isDayKey, parseTime, startOfWeek, toDateInput } from './format';
import { buildSlotRows, suggestedSlot, timeSlots } from './schedule';

describe('time of day', () => {
  it('parses HH:mm into minutes after midnight', () => {
    expect(parseTime('08:30')).toBe(510);
    expect(parseTime('8:05')).toBe(485);
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('23:59')).toBe(1439);
  });

  it('rejects anything that is not a time', () => {
    expect(parseTime('')).toBeNull();
    expect(parseTime(null)).toBeNull();
    expect(parseTime('24:00')).toBeNull();
    expect(parseTime('12:60')).toBeNull();
    expect(parseTime('noon')).toBeNull();
  });

  it('formats minutes back zero-padded, so times sort as text', () => {
    expect(formatTime(510)).toBe('08:30');
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(parseTime('8:05')!)).toBe('08:05');
  });
});

describe('calendar days', () => {
  it('accepts only real yyyy-MM-dd days', () => {
    expect(isDayKey('2026-12-04')).toBe(true);
    expect(isDayKey('2024-02-29')).toBe(true);
    expect(isDayKey('2026-02-29')).toBe(false);
    expect(isDayKey('2026-13-01')).toBe(false);
    expect(isDayKey('04.12.2026')).toBe(false);
    expect(isDayKey(undefined)).toBe(false);
  });

  it('starts the week on Monday', () => {
    // Friday 4 December 2026 → Monday 30 November.
    expect(toDateInput(startOfWeek(new Date(2026, 11, 4)))).toBe('2026-11-30');
    // A Sunday belongs to the week that started six days before it.
    expect(toDateInput(startOfWeek(new Date(2026, 11, 6)))).toBe('2026-11-30');
    // A Monday is its own week start.
    expect(toDateInput(startOfWeek(new Date(2026, 10, 30)))).toBe('2026-11-30');
  });

  it('moves by calendar days across month and year ends', () => {
    expect(toDateInput(addDays(new Date(2026, 11, 28, 12), 7))).toBe('2027-01-04');
    expect(toDateInput(addDays(new Date(2026, 2, 1, 12), -1))).toBe('2026-02-28');
  });
});

describe('timeSlots', () => {
  it('lists every row from opening up to closing', () => {
    expect(timeSlots('08:00', '10:00', 30)).toEqual(['08:00', '08:30', '09:00', '09:30']);
    expect(timeSlots('08:00', '10:00', 60)).toEqual(['08:00', '09:00']);
  });

  it('falls back to the default day when the hours make no sense', () => {
    const defaults = timeSlots('08:00', '18:00', 30);
    expect(timeSlots('18:00', '08:00', 30)).toEqual(defaults);
    expect(timeSlots('', '', 30)).toEqual(defaults);
    expect(defaults.at(0)).toBe('08:00');
    expect(defaults.at(-1)).toBe('17:30');
  });

  it('never loops on a zero step', () => {
    expect(timeSlots('08:00', '09:00', 0)).toEqual(['08:00', '08:30']);
  });
});

describe('buildSlotRows', () => {
  const slots = ['08:00', '08:30', '09:00'];
  const at = (time: string, id = time) => ({ id, time });

  it('keeps empty rows, so every time can be tapped', () => {
    const rows = buildSlotRows([], slots, '09:30');
    expect(rows.map((r) => r.time)).toEqual(slots);
    expect(rows.every((r) => r.items.length === 0)).toBe(true);
  });

  it('puts several cars in the same row', () => {
    const rows = buildSlotRows(
      [at('08:00', 'a'), at('08:00', 'b'), at('08:00', 'c')],
      slots,
      '09:30',
    );
    expect(rows[0].items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });

  it('places an off-grid time in the row it falls inside', () => {
    const rows = buildSlotRows([at('08:45')], slots, '09:30');
    expect(rows.find((r) => r.time === '08:30')?.items).toHaveLength(1);
    expect(rows).toHaveLength(3);
  });

  it('gives bookings outside opening hours a row of their own, in order', () => {
    const rows = buildSlotRows([at('07:00'), at('09:30'), at('18:15')], slots, '09:30');
    expect(rows.map((r) => r.time)).toEqual(['07:00', '08:00', '08:30', '09:00', '09:30', '18:15']);
    expect(rows[0].items).toHaveLength(1);
    expect(rows.at(-1)?.items).toHaveLength(1);
  });
});

describe('suggestedSlot', () => {
  const slots = ['08:00', '08:30', '09:00'];

  it('starts another day at opening time', () => {
    expect(suggestedSlot(slots, false, 600)).toBe('08:00');
  });

  it('picks the next row that has not started yet today', () => {
    expect(suggestedSlot(slots, true, parseTime('08:10')!)).toBe('08:30');
    expect(suggestedSlot(slots, true, parseTime('08:30')!)).toBe('08:30');
  });

  it('falls back to opening time once the day is over', () => {
    expect(suggestedSlot(slots, true, parseTime('17:00')!)).toBe('08:00');
  });
});

describe('day and month names', () => {
  const friday = new Date(2026, 11, 4);

  it('writes the day heading in each language', () => {
    expect(formatDayLong(friday, 'sq')).toBe('E premte, 4 dhjetor 2026');
    expect(formatDayLong(friday, 'mk')).toBe('Петок, 4 декември 2026');
    expect(formatDayLong(friday, 'en')).toBe('Friday, 4 December 2026');
  });

  it('abbreviates weekdays Monday-first', () => {
    expect(weekdayShort(new Date(2026, 10, 30), 'sq')).toBe('Hën');
    expect(weekdayShort(new Date(2026, 11, 6), 'mk')).toBe('Нед');
    expect(weekdayShort(friday, 'en')).toBe('Fri');
  });

  it('capitalises the month heading', () => {
    expect(formatMonthYear(friday, 'sq')).toBe('Dhjetor 2026');
    expect(formatMonthYear(friday, 'mk')).toBe('Декември 2026');
  });
});

describe('appointment display', () => {
  const base = (patch: Partial<Appointment>): Appointment => ({
    ...toAppointment('x', { day: '2026-12-04', time: '09:00' }),
    ...patch,
  });

  it('reads a sparse document as an expected booking with nothing linked', () => {
    const appointment = toAppointment('x', { day: '2026-12-04', time: '09:00' });
    expect(appointment.status).toBe('booked');
    expect(appointment.clientId).toBeNull();
    expect(appointment.vehicleId).toBeNull();
    expect(appointment.jobId).toBeNull();
  });

  it('heads with the car, then who and what for underneath', () => {
    const appointment = base({ vehicleText: 'Golf 7', clientName: 'Arben', reason: 'Frena' });
    expect(appointmentTitle(appointment)).toBe('Golf 7');
    expect(appointmentDetails(appointment)).toBe('Arben · Frena');
  });

  it('heads with the name when no car was given, without repeating it', () => {
    const appointment = base({ clientName: 'Arben', reason: 'Servis' });
    expect(appointmentTitle(appointment)).toBe('Arben');
    expect(appointmentDetails(appointment)).toBe('Servis');
  });

  it('falls back to the phone number when that is all there is', () => {
    expect(appointmentTitle(base({ clientPhone: '070 123 456' }))).toBe('070 123 456');
  });
});
