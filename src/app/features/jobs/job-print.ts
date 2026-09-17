import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { TranslationKey } from '../../core/i18n/translations';
import { LANGS, LANG_LABELS, type Lang } from '../../core/models/models';
import { Jobs } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { formatDate, formatKm, formatMoney } from '../../core/utils/format';

/**
 * The work order as it goes on paper.
 *
 * It is rendered in the CLIENT's language, not the app's: the person who has to
 * read and sign it is the client. The toolbar can override that for the odd
 * case, and never prints.
 */
@Component({
  selector: 'app-job-print',
  imports: [FormsModule, RouterLink],
  templateUrl: './job-print.html',
  styleUrl: './job-print.scss',
})
export class JobPrint {
  readonly id = input.required<string>();

  private readonly jobs = inject(Jobs);
  private readonly i18n = inject(I18n);
  protected readonly settings = inject(Settings);
  protected readonly t = inject(I18n).t;

  protected readonly langs = LANGS;
  protected readonly langLabels = LANG_LABELS;
  protected readonly formatDate = formatDate;
  protected readonly formatKm = formatKm;
  protected readonly today = new Date();

  private readonly live = this.jobs.watchOne(() => this.id());
  protected readonly job = this.live.data;
  protected readonly loading = this.live.loading;

  private readonly override = signal<Lang | null>(null);

  protected readonly lang = computed<Lang>(
    () => this.override() ?? this.job()?.clientLanguage ?? this.i18n.lang(),
  );

  protected setLang(lang: Lang): void {
    this.override.set(lang);
  }

  protected readonly selectedLang = computed(() => this.lang());

  /** Translate into the document's language. */
  protected d(key: TranslationKey, params?: Record<string, string | number>): string {
    return this.i18n.tIn(this.lang(), key, params);
  }

  protected readonly parts = computed(
    () => this.job()?.items.filter((i) => i.kind === 'part') ?? [],
  );
  protected readonly labor = computed(
    () => this.job()?.items.filter((i) => i.kind === 'labor') ?? [],
  );

  protected readonly guaranteeClause = computed(() => {
    const job = this.job();
    if (!job) return '';
    const months = job.guaranteeMonths || this.settings.guaranteeMonths();
    return this.d('print.guaranteeClause', { period: this.i18n.months(months, this.lang()) });
  });

  protected readonly guaranteeUntil = computed(() => {
    const job = this.job();
    if (!job?.guaranteeUntil) return '';
    return this.d('print.guaranteeUntil', { date: formatDate(job.guaranteeUntil) });
  });

  protected readonly footerNote = computed(() => this.settings.value().footerNote[this.lang()]);

  protected money(amount: number, currency?: string): string {
    return formatMoney(amount, currency || this.settings.currency());
  }

  protected print(): void {
    window.print();
  }
}
