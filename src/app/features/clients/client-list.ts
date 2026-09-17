import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { LANG_LABELS } from '../../core/models/models';
import { Clients } from '../../core/services/clients';
import { Vehicles } from '../../core/services/vehicles';

@Component({
  selector: 'app-client-list',
  imports: [RouterLink, FormsModule],
  templateUrl: './client-list.html',
  styleUrl: './client-list.scss',
})
export class ClientList {
  protected readonly clients = inject(Clients);
  private readonly vehicles = inject(Vehicles);
  protected readonly t = inject(I18n).t;
  protected readonly langLabels = LANG_LABELS;

  protected readonly term = signal('');
  protected readonly results = computed(() => this.clients.search(this.term()));

  protected plates(clientId: string): string[] {
    return this.vehicles.forClient(clientId).map((v) => v.plate);
  }
}
