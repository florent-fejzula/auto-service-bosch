import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { Clients } from '../../core/services/clients';
import { Jobs } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { formatDate, formatMoney, startOfMonth } from '../../core/utils/format';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly jobs = inject(Jobs);
  private readonly settings = inject(Settings);
  protected readonly clients = inject(Clients);
  protected readonly t = inject(I18n).t;
  protected readonly statusLabel = inject(I18n).status;

  protected readonly formatDate = formatDate;
  protected readonly today = new Date();

  protected readonly open = this.jobs.open;
  private readonly recentLive = this.jobs.watchRecent(8);
  protected readonly recent = this.recentLive.data;
  private readonly monthLive = this.jobs.watchDoneSince(() => startOfMonth());

  protected readonly doneThisMonth = computed(() => this.monthLive.data().length);
  protected readonly monthValue = computed(() =>
    this.monthLive.data().reduce((sum, job) => sum + job.total, 0),
  );

  protected money(amount: number): string {
    return formatMoney(amount, this.settings.currency());
  }

  /** First line of the agreed work — enough to recognise the car's job. */
  protected summary(items: { name: string }[], complaint: string): string {
    const names = items.map((i) => i.name).filter(Boolean);
    if (names.length) return names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '');
    return complaint.split('\n')[0] ?? '';
  }
}
