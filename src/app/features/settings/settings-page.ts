import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { I18n } from '../../core/i18n/i18n';
import { LANGS, LANG_LABELS, type Lang } from '../../core/models/models';
import { Auth } from '../../core/services/auth';
import { Settings } from '../../core/services/settings';
import { Toasts } from '../../core/services/toasts';

@Component({
  selector: 'app-settings-page',
  imports: [FormsModule],
  templateUrl: './settings-page.html',
  styleUrl: './settings-page.scss',
})
export class SettingsPage {
  private readonly settings = inject(Settings);
  private readonly toasts = inject(Toasts);
  protected readonly auth = inject(Auth);
  protected readonly i18n = inject(I18n);
  protected readonly t = inject(I18n).t;

  protected readonly langs = LANGS;
  protected readonly langLabels = LANG_LABELS;

  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly address = signal('');
  protected readonly currency = signal('MKD');
  protected readonly guaranteeMonths = signal(1);
  protected readonly footerSq = signal('');
  protected readonly footerMk = signal('');
  protected readonly footerEn = signal('');
  protected readonly busy = signal(false);

  private loaded = false;

  constructor() {
    effect(() => {
      const value = this.settings.value();
      if (this.loaded || this.settings.loading()) return;
      this.loaded = true;
      this.name.set(value.name);
      this.phone.set(value.phone);
      this.address.set(value.address);
      this.currency.set(value.currency);
      this.guaranteeMonths.set(value.guaranteeMonths);
      this.footerSq.set(value.footerNote.sq);
      this.footerMk.set(value.footerNote.mk);
      this.footerEn.set(value.footerNote.en);
    });
  }

  protected setUiLang(lang: Lang): void {
    this.i18n.setLang(lang);
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.settings.save({
        name: this.name().trim(),
        phone: this.phone().trim(),
        address: this.address().trim(),
        currency: this.currency().trim() || 'MKD',
        guaranteeMonths: Number(this.guaranteeMonths()) || 1,
        footerNote: {
          sq: this.footerSq().trim(),
          mk: this.footerMk().trim(),
          en: this.footerEn().trim(),
        },
      });
      this.toasts.show(this.t('settings.saved'));
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    } finally {
      this.busy.set(false);
    }
  }
}
