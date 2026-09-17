import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { I18n } from '../../core/i18n/i18n';
import { LANGS, LANG_LABELS, type Lang } from '../../core/models/models';
import { Clients } from '../../core/services/clients';
import { Toasts } from '../../core/services/toasts';

@Component({
  selector: 'app-client-form',
  imports: [FormsModule, RouterLink],
  templateUrl: './client-form.html',
})
export class ClientForm {
  /** Bound from the route by withComponentInputBinding(); absent when creating. */
  readonly id = input<string | undefined>();

  private readonly clients = inject(Clients);
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = inject(I18n).t;

  protected readonly langs = LANGS;
  protected readonly langLabels = LANG_LABELS;

  protected readonly name = signal('');
  protected readonly phone = signal('');
  protected readonly language = signal<Lang>('sq');
  protected readonly note = signal('');
  protected readonly busy = signal(false);
  protected readonly submitted = signal(false);

  protected readonly editing = computed(() => !!this.id());
  protected readonly nameInvalid = computed(() => this.submitted() && !this.name().trim());

  constructor() {
    // The client list is live, so an edit may load a moment after the route does.
    effect(() => {
      const existing = this.clients.get(this.id() ?? null);
      if (!existing) return;
      this.name.set(existing.name);
      this.phone.set(existing.phone);
      this.language.set(existing.language);
      this.note.set(existing.note);
    });
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    if (!this.name().trim() || this.busy()) return;

    this.busy.set(true);
    const input = {
      name: this.name(),
      phone: this.phone(),
      language: this.language(),
      note: this.note(),
    };
    try {
      const id = this.id();
      if (id) {
        await this.clients.update(id, input);
        await this.router.navigate(['/clients', id]);
      } else {
        const newId = await this.clients.create(input);
        await this.router.navigate(['/clients', newId]);
      }
      this.toasts.show(this.t('settings.saved'));
    } catch (error) {
      this.toasts.error(String((error as Error).message ?? error));
    } finally {
      this.busy.set(false);
    }
  }
}
