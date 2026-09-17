import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { LANGS, LANG_LABELS, type Lang } from '../../core/models/models';
import { Auth } from '../../core/services/auth';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);
  protected readonly t = inject(I18n).t;

  protected readonly langs = LANGS;
  protected readonly langLabels = LANG_LABELS;

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.signIn(this.email(), this.password());
      await this.router.navigate(['/']);
    } catch {
      this.error.set(this.t('auth.failed'));
    } finally {
      this.busy.set(false);
    }
  }

  protected setLang(lang: Lang): void {
    this.i18n.setLang(lang);
  }
}
