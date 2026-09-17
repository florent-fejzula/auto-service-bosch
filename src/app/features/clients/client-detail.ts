import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { LANG_LABELS, type Vehicle } from '../../core/models/models';
import { Clients } from '../../core/services/clients';
import { Jobs, isUnderGuarantee } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';
import { Vehicles, vehicleLabel } from '../../core/services/vehicles';
import { formatDate, formatMoney } from '../../core/utils/format';

@Component({
  selector: 'app-client-detail',
  imports: [RouterLink, FormsModule],
  templateUrl: './client-detail.html',
  styleUrl: './client-detail.scss',
})
export class ClientDetail {
  readonly id = input.required<string>();

  protected readonly clients = inject(Clients);
  private readonly vehicles = inject(Vehicles);
  private readonly jobs = inject(Jobs);
  private readonly settings = inject(Settings);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  protected readonly t = inject(I18n).t;
  protected readonly statusLabel = inject(I18n).status;

  protected readonly formatDate = formatDate;
  protected readonly vehicleLabel = vehicleLabel;
  protected readonly langLabels = LANG_LABELS;
  protected readonly isUnderGuarantee = isUnderGuarantee;

  protected readonly client = computed(() => this.clients.get(this.id()));
  protected readonly cars = computed(() => this.vehicles.forClient(this.id()));

  private readonly history = this.jobs.watchByClient(() => this.id());
  protected readonly jobList = this.history.data;

  protected readonly totalValue = computed(() =>
    this.jobList()
      .filter((job) => job.status !== 'cancelled')
      .reduce((sum, job) => sum + job.total, 0),
  );

  // --- inline vehicle editor ------------------------------------------------
  protected readonly editorOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly plate = signal('');
  protected readonly make = signal('');
  protected readonly model = signal('');
  protected readonly year = signal<number | null>(null);
  protected readonly vin = signal('');
  protected readonly vehicleNote = signal('');
  protected readonly savingVehicle = signal(false);

  protected money(amount: number): string {
    return formatMoney(amount, this.settings.currency());
  }

  protected openNewVehicle(): void {
    this.editingId.set(null);
    this.plate.set('');
    this.make.set('');
    this.model.set('');
    this.year.set(null);
    this.vin.set('');
    this.vehicleNote.set('');
    this.editorOpen.set(true);
  }

  protected openEditVehicle(vehicle: Vehicle): void {
    this.editingId.set(vehicle.id);
    this.plate.set(vehicle.plate);
    this.make.set(vehicle.make);
    this.model.set(vehicle.model);
    this.year.set(vehicle.year);
    this.vin.set(vehicle.vin);
    this.vehicleNote.set(vehicle.note);
    this.editorOpen.set(true);
  }

  protected closeEditor(): void {
    this.editorOpen.set(false);
  }

  protected async saveVehicle(): Promise<void> {
    if (!this.plate().trim() || this.savingVehicle()) return;
    this.savingVehicle.set(true);
    const input = {
      clientId: this.id(),
      plate: this.plate(),
      make: this.make(),
      model: this.model(),
      year: this.year(),
      vin: this.vin(),
      note: this.vehicleNote(),
    };
    try {
      const editing = this.editingId();
      if (editing) await this.vehicles.update(editing, input);
      else await this.vehicles.create(input);
      this.editorOpen.set(false);
      this.toasts.show(this.t('settings.saved'));
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    } finally {
      this.savingVehicle.set(false);
    }
  }

  protected async deleteVehicle(vehicle: Vehicle): Promise<void> {
    if (!confirm(this.t('vehicle.deleteConfirm'))) return;
    await this.vehicles.remove(vehicle.id);
  }

  protected async deleteClient(): Promise<void> {
    if (!confirm(this.t('client.deleteConfirm'))) return;
    await this.clients.remove(this.id());
    await this.router.navigate(['/clients']);
  }
}
