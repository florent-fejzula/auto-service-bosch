import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { I18n } from '../core/i18n/i18n';
import { Auth } from '../core/services/auth';
import { Settings } from '../core/services/settings';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly auth = inject(Auth);
  protected readonly settings = inject(Settings);
  protected readonly i18n = inject(I18n);
  protected readonly t = inject(I18n).t;

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    // Full reload: the root services hold live Firestore listeners, and a
    // signed-out session should leave none of them running.
    window.location.assign('/login');
  }
}
