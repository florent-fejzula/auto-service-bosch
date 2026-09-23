import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { Job, JobItem } from '../../core/models/models';
import { Jobs, isUnderGuarantee } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';
import { formatDate, formatKm, formatMoney } from '../../core/utils/format';

@Component({
  selector: 'app-job-detail',
  imports: [RouterLink],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobDetail {
  readonly id = input.required<string>();

  private readonly jobs = inject(Jobs);
  private readonly settings = inject(Settings);
  private readonly toasts = inject(Toasts);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);
  protected readonly t = inject(I18n).t;
  protected readonly statusLabel = inject(I18n).status;

  protected readonly formatDate = formatDate;
  protected readonly formatKm = formatKm;
  protected readonly isUnderGuarantee = isUnderGuarantee;

  private readonly live = this.jobs.watchOne(() => this.id());
  protected readonly job = this.live.data;
  protected readonly loading = this.live.loading;

  protected money(amount: number, currency?: string): string {
    return formatMoney(amount, currency || this.settings.currency());
  }

  protected guaranteeText(job: Job): string {
    return this.t('print.guaranteeClause', { period: this.i18n.months(job.guaranteeMonths) });
  }

  /** "Rabat (10%)" when a line was discounted by a percentage, otherwise just "Rabat". */
  protected itemDiscountLabel(item: JobItem): string {
    const base = this.t('job.discount');
    return item.discountType === 'percent' ? `${base} (${item.discountValue}%)` : base;
  }

  protected async markDone(job: Job): Promise<void> {
    if (!confirm(this.t('job.markDoneConfirm'))) return;
    try {
      await this.jobs.markDone(job);
      this.toasts.show(this.t('settings.saved'));
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    }
  }

  protected async reopen(job: Job): Promise<void> {
    await this.jobs.reopen(job.id);
  }

  protected async cancel(job: Job): Promise<void> {
    if (!confirm(this.t('job.cancelConfirm'))) return;
    await this.jobs.cancel(job.id);
  }

  protected async remove(job: Job): Promise<void> {
    if (!confirm(this.t('job.deleteConfirm'))) return;
    await this.jobs.remove(job.id);
    await this.router.navigate(['/jobs']);
  }
}
