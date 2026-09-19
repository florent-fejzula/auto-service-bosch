import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { DISCOUNT_TYPES, type DiscountType, type JobItem, type JobItemKind } from '../../core/models/models';
import { Clients } from '../../core/services/clients';
import { Jobs, computeTotals, lineTotal } from '../../core/services/jobs';
import { Parts } from '../../core/services/parts';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';
import { Vehicles, vehicleLabel } from '../../core/services/vehicles';
import { formatMoney, fromDateInput, toDateInput } from '../../core/utils/format';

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

  private readonly jobs = inject(Jobs);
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
  protected readonly discountType = signal<DiscountType>('amount');
  protected readonly discountValue = signal(0);
  protected readonly discountTypes = DISCOUNT_TYPES;

  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly editing = computed(() => !!this.id());

  private readonly existing = this.jobs.watchOne(() => this.id() ?? null);
  private loadedId: string | null = null;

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
      this.discountType.set(job.discountType);
      this.discountValue.set(job.discountValue);
    });

    // Switching client invalidates a car that belongs to someone else.
    effect(() => {
      const car = this.vehicleId();
      if (car && this.vehicles.get(car)?.clientId !== this.clientId()) this.vehicleId.set(null);
    });
  }

  protected readonly clientVehicles = computed(() => this.vehicles.forClient(this.clientId()));
  protected readonly totals = computed(() =>
    computeTotals(this.items(), this.discountType(), this.discountValue()),
  );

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

  protected rowTotal(item: JobItem): string {
    return this.money(lineTotal(item));
  }

  // --- discount ---------------------------------------------------------------

  /** Switching type resets the value — "500" as a % would be meaningless. */
  protected setDiscountType(type: DiscountType): void {
    this.discountType.set(type);
    this.discountValue.set(0);
  }

  protected setDiscountValue(value: string): void {
    this.discountValue.set(Math.max(0, Number(value) || 0));
  }

  protected discountTypeLabel(type: DiscountType): string {
    return this.t(type === 'percent' ? 'job.discountType.percent' : 'job.discountType.amount');
  }

  /** "Rabat (10%)" when entered as a percentage, otherwise just "Rabat". */
  protected readonly discountLineLabel = computed(() => {
    const base = this.t('job.discount');
    return this.discountType() === 'percent' ? `${base} (${this.discountValue()}%)` : base;
  });

  // --- items ----------------------------------------------------------------

  protected addItem(kind: JobItemKind): void {
    this.items.update((list) => [
      ...list,
      { id: newItemId(), kind, name: '', qty: 1, unitPrice: 0, total: 0 },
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

  protected setQty(item: JobItem, value: string): void {
    this.patchItem(item.id, { qty: Number(value) || 0 });
  }

  protected setPrice(item: JobItem, value: string): void {
    this.patchItem(item.id, { unitPrice: Number(value) || 0 });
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
      discountType: this.discountType(),
      discountValue: this.discountValue(),
      agreedAt: fromDateInput(this.agreedText()) ?? new Date(),
    };

    try {
      const id = this.id();
      if (id) {
        await this.jobs.update(id, payload);
        await this.router.navigate(['/jobs', id]);
      } else {
        const newId = await this.jobs.create(payload);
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
