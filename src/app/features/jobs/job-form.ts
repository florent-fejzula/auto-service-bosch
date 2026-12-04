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
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import {
  DISCOUNT_TYPES,
  LANGS,
  LANG_LABELS,
  type Appointment,
  type DiscountType,
  type JobItem,
  type JobItemKind,
  type Lang,
} from '../../core/models/models';
import { Appointments } from '../../core/services/appointments';
import { Clients } from '../../core/services/clients';
import { Jobs, computeTotals, lineSubtotal, lineTotal } from '../../core/services/jobs';
import { Parts } from '../../core/services/parts';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';
import { Vehicles, vehicleLabel } from '../../core/services/vehicles';
import { formatMoney, fromDateInput, parseDecimal, toDateInput } from '../../core/utils/format';

let fallbackId = 0;
const newItemId = () => globalThis.crypto?.randomUUID?.() ?? `i${Date.now()}-${fallbackId++}`;

@Component({
  selector: 'app-job-form',
  imports: [FormsModule, RouterLink],
  templateUrl: './job-form.html',
  styleUrl: './job-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobForm {
  readonly id = input<string>();
  /** ?client=… preselects the client when coming from a client page. */
  readonly client = input<string>();
  /** ?appointment=… — the car arrived for a booking; start from what was booked. */
  readonly appointment = input<string>();

  private readonly jobs = inject(Jobs);
  private readonly appointments = inject(Appointments);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  private readonly settings = inject(Settings);
  protected readonly clients = inject(Clients);
  protected readonly vehicles = inject(Vehicles);
  protected readonly parts = inject(Parts);
  protected readonly t = inject(I18n).t;

  protected readonly vehicleLabel = vehicleLabel;

  protected readonly clientId = signal<string | null>(null);
  protected readonly vehicleId = signal<string | null>(null);
  protected readonly agreedText = signal(toDateInput(new Date()));
  protected readonly odometer = signal<number | null>(null);
  protected readonly complaint = signal('');
  protected readonly workDone = signal('');
  protected readonly note = signal('');
  protected readonly items = signal<JobItem[]>([]);
  protected readonly discountTypes = DISCOUNT_TYPES;
  /** Item ids whose discount editor is pinned open even at 0, via the toggle. */
  private readonly openDiscounts = signal<ReadonlySet<string>>(new Set());

  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly editing = computed(() => !!this.id());

  private readonly existing = this.jobs.watchOne(() => this.id() ?? null);
  private loadedId: string | null = null;

  private readonly bookingLive = this.appointments.watchOne(() =>
    this.id() ? null : (this.appointment() ?? null),
  );
  protected readonly booking = this.bookingLive.data;
  private loadedBookingId: string | null = null;

  // --- inline client creation ----------------------------------------------
  protected readonly langs = LANGS;
  protected readonly langLabels = LANG_LABELS;
  protected readonly addingClient = signal(false);
  protected readonly newClientName = signal('');
  protected readonly newClientPhone = signal('');
  /** Decides the language the work order prints in, so it is asked, not assumed. */
  protected readonly newClientLang = signal<Lang>('sq');

  // --- inline vehicle creation ---------------------------------------------
  protected readonly addingVehicle = signal(false);
  protected readonly newPlate = signal('');
  protected readonly newMake = signal('');
  protected readonly newModel = signal('');
  protected readonly newYear = signal<number | null>(null);

  constructor() {
    effect(() => {
      const preselect = this.client();
      if (preselect && !this.clientId()) this.clientId.set(preselect);
    });

    // Fill the form once, when the job arrives — later snapshots must not
    // overwrite what is being typed.
    effect(() => {
      const job = this.existing.data();
      if (!job || this.loadedId === job.id) return;
      this.loadedId = job.id;
      this.clientId.set(job.clientId);
      this.vehicleId.set(job.vehicleId);
      this.agreedText.set(toDateInput(job.agreedAt));
      this.odometer.set(job.odometerKm);
      this.complaint.set(job.complaint);
      this.workDone.set(job.workDone);
      this.note.set(job.note);
      this.items.set(job.items.map((item) => ({ ...item })));
    });

    // Switching client invalidates a car that belongs to someone else.
    effect(() => {
      const car = this.vehicleId();
      if (car && this.vehicles.get(car)?.clientId !== this.clientId()) this.vehicleId.set(null);
    });

    // Started from a booking: carry over who, which car and what for — once,
    // and only after the client and car lists are in, or a linked car would
    // look like a stranger's and be dropped by the effect above.
    effect(() => {
      const booking = this.booking();
      if (!booking || this.loadedBookingId === booking.id) return;
      if (this.clients.loading() || this.vehicles.loading()) return;
      this.loadedBookingId = booking.id;
      untracked(() => this.prefillFrom(booking));
    });
  }

  private prefillFrom(booking: Appointment): void {
    const client = this.clients.get(booking.clientId);
    if (client) {
      this.clientId.set(client.id);
    } else {
      // Booked by phone, not in the register yet: offer to add them as typed.
      this.addingClient.set(true);
      this.newClientName.set(booking.clientName);
      this.newClientPhone.set(booking.clientPhone);
    }

    const car = this.vehicles.get(booking.vehicleId);
    if (client && car?.clientId === client.id) {
      this.vehicleId.set(car.id);
    } else if (booking.vehicleText) {
      // "Golf 7" as typed. Make and model print joined, so it reads the same
      // on the sheet; the plate still has to be filled in.
      this.newMake.set(booking.vehicleText);
      this.addingVehicle.set(true);
    }

    if (!this.complaint().trim()) this.complaint.set(booking.reason);
  }

  /** One line of what was booked, shown above the form while filling it in. */
  protected bookingSummary(booking: Appointment): string {
    return [
      booking.time,
      booking.clientName,
      booking.clientPhone,
      booking.vehicleText,
      booking.reason,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected readonly clientVehicles = computed(() => this.vehicles.forClient(this.clientId()));
  protected readonly totals = computed(() => computeTotals(this.items()));

  protected readonly partSuggestions = computed(() =>
    this.parts.all().filter((p) => p.kind === 'part'),
  );
  protected readonly laborSuggestions = computed(() =>
    this.parts.all().filter((p) => p.kind === 'labor'),
  );

  protected readonly clientMissing = computed(() => this.submitted() && !this.clientId());
  protected readonly vehicleMissing = computed(() => this.submitted() && !this.vehicleId());

  protected money(amount: number): string {
    return formatMoney(amount, this.settings.currency());
  }

  protected currencyCode(): string {
    return this.settings.currency();
  }

  /** This row's net amount, after its own discount. */
  protected rowTotal(item: JobItem): string {
    return this.money(lineTotal(item));
  }

  /** This row's amount before its discount — shown struck through next to rowTotal. */
  protected rowGross(item: JobItem): string {
    return this.money(lineSubtotal(item));
  }

  protected discountTypeLabel(type: DiscountType): string {
    return this.t(type === 'percent' ? 'job.discountType.percent' : 'job.discountType.amount');
  }

  /** "Rabat (10%)" when a line was discounted by a percentage, otherwise just "Rabat". */
  protected itemDiscountLabel(item: JobItem): string {
    const base = this.t('job.discount');
    return item.discountType === 'percent' ? `${base} (${item.discountValue}%)` : base;
  }

  // --- items ----------------------------------------------------------------

  protected addItem(kind: JobItemKind): void {
    this.items.update((list) => [
      ...list,
      {
        id: newItemId(),
        kind,
        name: '',
        qty: 1,
        unitPrice: 0,
        discountType: 'amount',
        discountValue: 0,
        discountAmount: 0,
        total: 0,
      },
    ]);
  }

  protected removeItem(id: string): void {
    this.items.update((list) => list.filter((item) => item.id !== id));
  }

  private patchItem(id: string, patch: Partial<JobItem>): void {
    this.items.update((list) =>
      list.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  /** Typing a remembered part name brings its last price with it. */
  protected setName(item: JobItem, value: string): void {
    const known = this.parts
      .all()
      .find((p) => p.kind === item.kind && p.name.toLowerCase() === value.trim().toLowerCase());
    this.patchItem(item.id, {
      name: value,
      unitPrice: !item.unitPrice && known ? known.lastPrice : item.unitPrice,
    });
  }

  /**
   * Live-typing handlers for qty/price/discount all share this shape: parse
   * on every keystroke so totals update live, but skip the patch entirely
   * (rather than falling back to 0) while the string is empty or incomplete
   * ("4,", a lone "-") — otherwise re-rendering the input's [value] from a
   * premature "0" would snap the field shut on itself mid-type. commit*
   * below cleans up to a real 0 once the field is left in that state.
   */
  private setDecimalField(
    item: JobItem,
    field: 'qty' | 'unitPrice' | 'discountValue',
    value: string,
  ): void {
    const n = parseDecimal(value);
    if (n !== null) this.patchItem(item.id, { [field]: Math.max(0, n) });
  }

  private commitDecimalField(
    item: JobItem,
    field: 'qty' | 'unitPrice' | 'discountValue',
    value: string,
  ): void {
    if (parseDecimal(value) === null) this.patchItem(item.id, { [field]: 0 });
  }

  protected setQty(item: JobItem, value: string): void {
    this.setDecimalField(item, 'qty', value);
  }

  protected commitQty(item: JobItem, value: string): void {
    this.commitDecimalField(item, 'qty', value);
  }

  protected setPrice(item: JobItem, value: string): void {
    this.setDecimalField(item, 'unitPrice', value);
  }

  protected commitPrice(item: JobItem, value: string): void {
    this.commitDecimalField(item, 'unitPrice', value);
  }

  // --- per-item discount ------------------------------------------------------

  protected discountOpen(item: JobItem): boolean {
    return item.discountValue > 0 || this.openDiscounts().has(item.id);
  }

  protected openDiscount(id: string): void {
    this.openDiscounts.update((set) => new Set(set).add(id));
  }

  /** Switching type resets the value — "500" as a % would be meaningless. */
  protected setItemDiscountType(item: JobItem, type: DiscountType): void {
    this.patchItem(item.id, { discountType: type, discountValue: 0 });
  }

  protected setItemDiscountValue(item: JobItem, value: string): void {
    this.setDecimalField(item, 'discountValue', value);
  }

  protected commitItemDiscountValue(item: JobItem, value: string): void {
    this.commitDecimalField(item, 'discountValue', value);
  }

  protected clearItemDiscount(item: JobItem): void {
    this.patchItem(item.id, { discountType: 'amount', discountValue: 0 });
    this.openDiscounts.update((set) => {
      if (!set.has(item.id)) return set;
      const next = new Set(set);
      next.delete(item.id);
      return next;
    });
  }

  // --- inline client --------------------------------------------------------

  protected async saveNewClient(): Promise<void> {
    if (!this.newClientName().trim()) return;
    try {
      const id = await this.clients.create({
        name: this.newClientName(),
        phone: this.newClientPhone(),
        language: this.newClientLang(),
        note: '',
      });
      this.clientId.set(id);
      this.addingClient.set(false);
      this.newClientName.set('');
      this.newClientPhone.set('');
      this.newClientLang.set('sq');
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    }
  }

  // --- inline vehicle -------------------------------------------------------

  protected async saveNewVehicle(): Promise<void> {
    const clientId = this.clientId();
    if (!clientId || !this.newPlate().trim()) return;
    try {
      const id = await this.vehicles.create({
        clientId,
        plate: this.newPlate(),
        make: this.newMake(),
        model: this.newModel(),
        year: this.newYear(),
        vin: '',
        note: '',
      });
      this.vehicleId.set(id);
      this.addingVehicle.set(false);
      this.newPlate.set('');
      this.newMake.set('');
      this.newModel.set('');
      this.newYear.set(null);
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    }
  }

  // --- save -----------------------------------------------------------------

  protected async save(): Promise<void> {
    this.submitted.set(true);
    const clientId = this.clientId();
    const vehicleId = this.vehicleId();
    if (!clientId || !vehicleId || this.busy()) return;

    this.busy.set(true);
    const payload = {
      clientId,
      vehicleId,
      complaint: this.complaint(),
      workDone: this.workDone(),
      note: this.note(),
      odometerKm: this.odometer(),
      items: this.items().filter((item) => item.name.trim()),
      agreedAt: fromDateInput(this.agreedText()) ?? new Date(),
    };

    try {
      const id = this.id();
      if (id) {
        await this.jobs.update(id, payload);
        await this.router.navigate(['/jobs', id]);
      } else {
        const newId = await this.jobs.create(payload);
        const bookingId = this.booking()?.id;
        if (bookingId) {
          this.appointments
            .markArrived(bookingId, newId, clientId, vehicleId)
            .catch((error: unknown) =>
              this.toasts.error(String((error as Error)?.message ?? error)),
            );
        }
        await this.router.navigate(['/jobs', newId]);
      }
      this.toasts.show(this.t('settings.saved'));
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    } finally {
      this.busy.set(false);
    }
  }
}
