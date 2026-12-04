import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { Appointment } from '../../core/models/models';
import {
  Appointments,
  appointmentDetails,
  appointmentTitle,
} from '../../core/services/appointments';
import { Settings } from '../../core/services/settings';
import {
  addDays,
  fromDateInput,
  isDayKey,
  parseTime,
  startOfWeek,
  toDateInput,
} from '../../core/utils/format';
import { buildSlotRows, suggestedSlot, timeSlots } from '../../core/utils/schedule';
import { AppointmentSheet, type SheetRequest } from './appointment-sheet';

interface WeekDay {
  key: string;
  date: Date;
  count: number;
  isToday: boolean;
}

@Component({
  selector: 'app-schedule-page',
  imports: [AppointmentSheet],
  templateUrl: './schedule-page.html',
  styleUrl: './schedule-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SchedulePage {
  /** ?day=yyyy-MM-dd — today when absent, so the URL survives a refresh. */
  readonly day = input<string>();
  /** ?add=1 — the bottom bar's + button asks for a new booking. */
  readonly add = input<string>();
  /** ?open=<id> — the dashboard links straight to one booking. */
  readonly open = input<string>();

  private readonly router = inject(Router);
  private readonly appointments = inject(Appointments);
  private readonly settings = inject(Settings);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly title = appointmentTitle;
  protected readonly details = appointmentDetails;

  private readonly now = new Date();
  protected readonly todayKey = toDateInput(this.now);
  private readonly nowMinutes = this.now.getHours() * 60 + this.now.getMinutes();

  protected readonly selectedDay = computed(() => {
    const day = this.day();
    return isDayKey(day) ? day : this.todayKey;
  });
  protected readonly selectedDate = computed(() => fromDateInput(this.selectedDay())!);
  protected readonly isToday = computed(() => this.selectedDay() === this.todayKey);

  // Strings, not Dates: moving between days of the same week must not
  // re-subscribe the query, and string equality is what makes that true.
  private readonly weekFrom = computed(() => toDateInput(startOfWeek(this.selectedDate())));
  private readonly weekTo = computed(() =>
    toDateInput(addDays(fromDateInput(this.weekFrom())!, 6)),
  );
  private readonly week = this.appointments.watchRange(() => ({
    from: this.weekFrom(),
    to: this.weekTo(),
  }));

  protected readonly weekDays = computed<WeekDay[]>(() => {
    const counts = new Map<string, number>();
    for (const appointment of this.week.data()) {
      if (appointment.status === 'noShow') continue;
      counts.set(appointment.day, (counts.get(appointment.day) ?? 0) + 1);
    }
    const monday = fromDateInput(this.weekFrom())!;
    return Array.from({ length: 7 }, (_, index) => {
      const date = addDays(monday, index);
      const key = toDateInput(date);
      return { key, date, count: counts.get(key) ?? 0, isToday: key === this.todayKey };
    });
  });

  private readonly dayItems = computed(() =>
    this.week.data().filter((appointment) => appointment.day === this.selectedDay()),
  );

  private readonly slots = computed(() => {
    const { dayStart, dayEnd, slotMinutes } = this.settings.value();
    return timeSlots(dayStart, dayEnd, slotMinutes);
  });

  protected readonly rows = computed(() => {
    const { dayEnd, slotMinutes } = this.settings.value();
    const today = this.isToday();
    return buildSlotRows(this.dayItems(), this.slots(), dayEnd).map((row) => ({
      ...row,
      past: today && (parseTime(row.time) ?? 0) + slotMinutes <= this.nowMinutes,
    }));
  });

  protected readonly summary = computed(() => {
    const expected = this.dayItems().filter((a) => a.status !== 'noShow');
    const waiting = expected.filter((a) => a.status === 'booked').length;
    const total = this.countText(expected.length);
    return waiting > 0 && waiting < expected.length
      ? `${total} · ${this.t('schedule.waiting', { count: waiting })}`
      : total;
  });

  protected readonly sheet = signal<SheetRequest | null>(null);

  constructor() {
    effect(() => {
      if (!this.add()) return;
      untracked(() => {
        this.newAt();
        this.clearOneShotParams();
      });
    });

    effect(() => {
      const id = this.open();
      if (!id) return;
      const found = this.week.data().find((appointment) => appointment.id === id);
      if (!found && this.week.loading()) return;
      untracked(() => {
        if (found) this.edit(found);
        this.clearOneShotParams();
      });
    });
  }

  // --- navigation -------------------------------------------------------------

  protected goTo(day: string): void {
    void this.router.navigate(['/schedule'], {
      queryParams: { day: day === this.todayKey ? null : day },
      replaceUrl: true,
    });
  }

  protected shiftWeek(weeks: number): void {
    this.goTo(toDateInput(addDays(this.selectedDate(), weeks * 7)));
  }

  protected jump(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (isDayKey(value)) this.goTo(value);
  }

  // --- the sheet --------------------------------------------------------------

  protected newAt(time?: string): void {
    this.sheet.set({
      appointment: null,
      day: this.selectedDay(),
      time: time ?? suggestedSlot(this.slots(), this.isToday(), this.nowMinutes),
    });
  }

  protected edit(appointment: Appointment): void {
    this.sheet.set({ appointment, day: appointment.day, time: appointment.time });
  }

  // --- display ----------------------------------------------------------------

  /** "Asnjë termin" / "1 termin" / "3 termine". */
  protected countText(count: number): string {
    if (count === 0) return this.t('schedule.countNone');
    return count === 1 ? this.t('schedule.countOne') : this.t('schedule.countMany', { count });
  }

  /** ?add and ?open are requests, not state: drop them so Back and refresh do not repeat them. */
  private clearOneShotParams(): void {
    void this.router.navigate(['/schedule'], {
      queryParams: { add: null, open: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
