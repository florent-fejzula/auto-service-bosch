import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { JOB_STATUSES, type JobStatus } from '../../core/models/models';
import { Clients } from '../../core/services/clients';
import { Jobs, isUnderGuarantee, type JobFilters } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { Vehicles, vehicleLabel } from '../../core/services/vehicles';
import { foldText, formatDate, formatMoney, fromDateInput } from '../../core/utils/format';

@Component({
  selector: 'app-job-list',
  imports: [RouterLink, FormsModule],
  templateUrl: './job-list.html',
  styleUrl: './job-list.scss',
})
export class JobList {
  /** Query params, so links like /jobs?client=x&status=agreed work. */
  readonly client = input<string>();
  readonly status = input<string>();

  private readonly jobs = inject(Jobs);
  private readonly settings = inject(Settings);
  protected readonly clients = inject(Clients);
  protected readonly vehicles = inject(Vehicles);
  protected readonly t = inject(I18n).t;
  protected readonly statusLabel = inject(I18n).status;

  protected readonly formatDate = formatDate;
  protected readonly vehicleLabel = vehicleLabel;
  protected readonly isUnderGuarantee = isUnderGuarantee;
  protected readonly statuses = JOB_STATUSES;

  protected readonly clientId = signal<string | null>(null);
  protected readonly vehicleId = signal<string | null>(null);
  protected readonly statusFilter = signal<JobStatus | null>(null);
  protected readonly fromText = signal('');
  protected readonly toText = signal('');
  protected readonly term = signal('');
  protected readonly filtersOpen = signal(false);

  constructor() {
    effect(() => this.clientId.set(this.client() || null));
    effect(() => {
      const value = this.status();
      this.statusFilter.set(
        JOB_STATUSES.includes(value as JobStatus) ? (value as JobStatus) : null,
      );
    });
    // A vehicle filter from another client would return nothing.
    effect(() => {
      const chosen = this.vehicleId();
      if (chosen && this.vehicles.get(chosen)?.clientId !== this.clientId()) {
        this.vehicleId.set(null);
      }
    });
  }

  protected readonly filters = computed<JobFilters>(() => ({
    clientId: this.clientId(),
    vehicleId: this.vehicleId(),
    status: this.statusFilter(),
    from: fromDateInput(this.fromText()),
    to: fromDateInput(this.toText()),
  }));

  private readonly live = this.jobs.watch(() => this.filters());
  protected readonly loading = this.live.loading;
  protected readonly error = this.live.error;

  /**
   * Firestore narrows by client, car, status and date; the free-text box then
   * refines that set in memory, which also lets it search inside part names.
   */
  protected readonly results = computed(() => {
    const needle = foldText(this.term().trim());
    const rows = this.live.data();
    if (!needle) return rows;
    return rows.filter((job) =>
      foldText(
        [
          job.number,
          job.clientName,
          job.plate,
          job.vehicleLabel,
          job.complaint,
          job.workDone,
          job.items.map((i) => i.name).join(' '),
        ].join(' '),
      ).includes(needle),
    );
  });

  protected readonly resultTotal = computed(() =>
    this.results()
      .filter((job) => job.status !== 'cancelled')
      .reduce((sum, job) => sum + job.total, 0),
  );

  protected readonly clientVehicles = computed(() => this.vehicles.forClient(this.clientId()));

  protected readonly hasFilters = computed(
    () =>
      !!this.clientId() ||
      !!this.vehicleId() ||
      !!this.statusFilter() ||
      !!this.fromText() ||
      !!this.toText() ||
      !!this.term(),
  );

  protected money(amount: number): string {
    return formatMoney(amount, this.settings.currency());
  }

  protected clearFilters(): void {
    this.clientId.set(null);
    this.vehicleId.set(null);
    this.statusFilter.set(null);
    this.fromText.set('');
    this.toText.set('');
    this.term.set('');
  }

  protected summary(job: {
    items: { name: string }[];
    workDone: string;
    complaint: string;
  }): string {
    const names = job.items.map((i) => i.name).filter(Boolean);
    if (names.length) return names.join(', ');
    return job.workDone || job.complaint;
  }
}
