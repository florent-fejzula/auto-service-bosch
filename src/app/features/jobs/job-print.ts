import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import type { TranslationKey } from '../../core/i18n/translations';
import { LANGS, LANG_LABELS, type Job, type JobItem, type Lang } from '../../core/models/models';
import { Jobs } from '../../core/services/jobs';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';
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
  imports: [FormsModule, RouterLink, NgOptimizedImage],
  templateUrl: './job-print.html',
  styleUrl: './job-print.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobPrint {
  readonly id = input.required<string>();
  /** Set on the URL by print()'s iOS escape hatch; see there for why. */
  readonly autoprint = input<string>();

  private readonly jobs = inject(Jobs);
  private readonly i18n = inject(I18n);
  private readonly titleService = inject(Title);
  private readonly toasts = inject(Toasts);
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

  /** Guards the effect below from re-firing once autoprint has already run. */
  private autoprinted = false;

  constructor() {
    // A meaningful page title becomes the suggested filename when the client
    // chooses "Save as PDF" in the browser's print dialog — so it lands as
    // "WORK ORDER 2026-0001 — Name.pdf" rather than the app's generic title.
    effect(() => {
      const job = this.job();
      this.titleService.setTitle(
        job ? `${this.d('print.workOrder')} ${job.number} — ${job.clientName}` : this.d('app.title'),
      );
    });
    inject(DestroyRef).onDestroy(() => this.titleService.setTitle(this.i18n.t('app.title')));

    // See print() — this tab was opened specifically to run the print dialog
    // once the sheet has rendered, then the flag is scrubbed from the URL.
    effect(() => {
      if (this.autoprint() !== '1' || !this.job() || this.autoprinted) return;
      this.autoprinted = true;
      history.replaceState(null, '', window.location.pathname);
      setTimeout(() => window.print(), 250);
    });
  }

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

  /** "Rabat (10%)" when a line was discounted by a percentage, otherwise just "Rabat". */
  protected itemDiscountLabel(item: JobItem): string {
    const base = this.d('job.discount');
    return item.discountType === 'percent' ? `${base} (${item.discountValue}%)` : base;
  }

  /**
   * A web app installed to an iPhone's Home Screen runs with no Safari chrome
   * at all — there is nothing to host a print/share sheet, so window.print()
   * silently does nothing there (a known, long-standing WebKit limitation;
   * it works fine in an ordinary Safari tab). `navigator.standalone` is the
   * iOS-only flag for "launched from the Home Screen icon". In that case,
   * reopen this same page with window.open(): iOS hands that off to a real
   * Safari tab even for a same-origin URL, and print works normally there.
   */
  protected print(): void {
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav.standalone) {
      const url = `${window.location.pathname}?autoprint=1`;
      const opened = window.open(url, '_blank');
      if (!opened) this.toasts.error(this.t('print.popupBlocked'));
      return;
    }
    window.print();
  }
}
