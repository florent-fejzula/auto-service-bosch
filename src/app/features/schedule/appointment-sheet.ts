import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { Appointment, Client, Vehicle } from '../../core/models/models';
import { Appointments, type AppointmentInput } from '../../core/services/appointments';
import { Clients } from '../../core/services/clients';
import { Toasts } from '../../core/services/toasts';
import { Vehicles, vehicleLabel } from '../../core/services/vehicles';
import { formatTime, isDayKey, parseTime } from '../../core/utils/format';

/** What the sheet opens on: an existing booking, or an empty one at a day and time. */
export interface SheetRequest {
  appointment: Appointment | null;
  day: string;
  time: string;
}

/**
 * Create or edit one booking. Built for a phone call in progress: the time is
 * already filled from the row that was tapped, and only one of name, phone or
 * car is needed. Picking a known client links them and offers their cars.
 *
 * The request is a snapshot taken when the sheet opened, so live updates to
 * the schedule underneath never overwrite what is being typed.
 */
@Component({
  selector: 'app-appointment-sheet',
  imports: [FormsModule, RouterLink],
  templateUrl: './appointment-sheet.html',
  styleUrl: './appointment-sheet.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppointmentSheet {
  readonly request = input.required<SheetRequest>();
  readonly closed = output<void>();

  private readonly appointments = inject(Appointments);
  private readonly clients = inject(Clients);
  private readonly vehicles = inject(Vehicles);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly injector = inject(Injector);
  protected readonly i18n = inject(I18n);
  protected readonly t = this.i18n.t;
  protected readonly vehicleLabel = vehicleLabel;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly reasonInput = viewChild.required<ElementRef<HTMLInputElement>>('reasonInput');
  private readonly carGroup = viewChild.required<ElementRef<HTMLElement>>('carGroup');

  protected readonly existing = computed(() => this.request().appointment);

  protected readonly day = linkedSignal(
    () => this.request().appointment?.day ?? this.request().day,
  );
  protected readonly time = linkedSignal(
    () => this.request().appointment?.time ?? this.request().time,
  );
  private readonly clientId = linkedSignal(() => this.request().appointment?.clientId ?? null);
  protected readonly name = linkedSignal(() => this.request().appointment?.clientName ?? '');
  protected readonly phone = linkedSignal(() => this.request().appointment?.clientPhone ?? '');
  protected readonly vehicleId = linkedSignal(() => this.request().appointment?.vehicleId ?? null);
  /** Free-text car. Empty while a registered car is picked, so the two never disagree. */
  protected readonly vehicleText = linkedSignal(() => {
    const appointment = this.request().appointment;
    return appointment && !appointment.vehicleId ? appointment.vehicleText : '';
  });
  protected readonly reason = linkedSignal(() => this.request().appointment?.reason ?? '');

  protected readonly submitted = signal(false);

  /** Null when nobody is linked — or the linked client has since been deleted. */
  protected readonly linkedClient = computed(() => this.clients.get(this.clientId()));
  protected readonly clientCars = computed(() => this.vehicles.forClient(this.linkedClient()?.id));

  protected readonly suggestions = computed<Client[]>(() => {
    if (this.linkedClient()) return [];
    const term = this.name().trim();
    return term.length < 2 ? [] : this.clients.search(term).slice(0, 5);
  });

  protected readonly phoneHref = computed(() => {
    const digits = this.phone().replace(/[^\d+]/g, '');
    return digits ? `tel:${digits}` : null;
  });

  protected readonly dayInvalid = computed(() => this.submitted() && !isDayKey(this.day()));
  protected readonly timeInvalid = computed(
    () => this.submitted() && parseTime(this.time()) === null,
  );
  protected readonly whoMissing = computed(() => this.submitted() && !this.hasWho());

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }

  // --- client and car -------------------------------------------------------

  protected pickClient(client: Client): void {
    this.clientId.set(client.id);
    this.name.set(client.name);
    if (client.phone) this.phone.set(client.phone);

    // One car is the common case: take it, and move straight on to "what for".
    const cars = this.vehicles.forClient(client.id);
    const autoPicked = cars.length === 1 && !this.vehicleText().trim();
    if (autoPicked) this.vehicleId.set(cars[0].id);

    // The input that had focus is gone now; hand focus to the next thing to fill.
    this.focusAfterRender(() =>
      autoPicked
        ? this.reasonInput().nativeElement
        : this.carGroup().nativeElement.querySelector<HTMLElement>('button, input'),
    );
  }

  protected unlinkClient(): void {
    this.clientId.set(null);
    this.vehicleId.set(null);
    this.name.set('');
    this.phone.set('');
    this.focusAfterRender(() => this.nameInput()?.nativeElement ?? null);
  }

  protected pickCar(car: Vehicle): void {
    const picking = this.vehicleId() !== car.id;
    this.vehicleId.set(picking ? car.id : null);
    if (picking) this.vehicleText.set('');
  }

  /** Typing a different car un-picks the registered one. */
  protected setVehicleText(value: string): void {
    this.vehicleText.set(value);
    if (value.trim()) this.vehicleId.set(null);
  }

  // --- actions --------------------------------------------------------------

  protected save(): void {
    const input = this.buildInput();
    if (!input) return;
    const existing = this.existing();
    this.persist(
      existing ? this.appointments.update(existing.id, input) : this.appointments.create(input),
    );
    this.toasts.show(this.t('settings.saved'));
    this.close();
  }

  /** Keeps any edits made in the sheet, then opens a prefilled work order. */
  protected startJob(appointment: Appointment): void {
    const input = this.buildInput();
    if (!input) return;
    this.persist(this.appointments.update(appointment.id, input));
    this.close();
    void this.router.navigate(['/jobs/new'], { queryParams: { appointment: appointment.id } });
  }

  protected toggleNoShow(appointment: Appointment): void {
    const next = appointment.status === 'noShow' ? 'booked' : 'noShow';
    this.persist(this.appointments.setStatus(appointment.id, next));
    this.close();
  }

  protected remove(appointment: Appointment): void {
    if (!confirm(this.t('appt.deleteConfirm'))) return;
    this.persist(this.appointments.remove(appointment.id));
    this.close();
  }

  protected close(): void {
    // The dialog's own close event emits `closed`, so Escape and this button behave alike.
    this.dialog().nativeElement.close();
  }

  // --- helpers --------------------------------------------------------------

  private hasWho(): boolean {
    return !!(
      this.name().trim() ||
      this.phone().trim() ||
      this.vehicleText().trim() ||
      this.vehicleId()
    );
  }

  private buildInput(): AppointmentInput | null {
    this.submitted.set(true);
    const minutes = parseTime(this.time());
    if (!isDayKey(this.day()) || minutes === null || !this.hasWho()) return null;

    const client = this.linkedClient();
    const car = client ? this.vehicles.get(this.vehicleId()) : null;
    // A linked car that has since been deleted keeps the text it was booked under.
    const orphanText = !car && this.vehicleId() ? (this.existing()?.vehicleText ?? '') : '';

    return {
      day: this.day(),
      time: formatTime(minutes),
      clientId: client?.id ?? null,
      clientName: this.name(),
      clientPhone: this.phone(),
      vehicleId: car?.id ?? null,
      vehicleText: car ? vehicleLabel(car) : this.vehicleText() || orphanText,
      plate: car?.plate ?? '',
      reason: this.reason(),
    };
  }

  /** Not awaited: offline, a write only settles once the connection is back. */
  private persist(write: Promise<void>): void {
    write.catch((error: unknown) => this.toasts.error(String((error as Error)?.message ?? error)));
  }

  private focusAfterRender(target: () => HTMLElement | null): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }
}
