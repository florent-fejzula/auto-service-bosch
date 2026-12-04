import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { I18n } from '../core/i18n/i18n';
import { Auth } from '../core/services/auth';
import { Settings } from '../core/services/settings';

const isSchedule = (url: string) => url === '/schedule' || url.startsWith('/schedule?');

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly settings = inject(Settings);
  protected readonly i18n = inject(I18n);
  protected readonly t = inject(I18n).t;

  /** On the schedule, the bottom bar's + books an appointment instead of opening a work order. */
  protected readonly onSchedule = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => isSchedule(event.urlAfterRedirects)),
    ),
    { initialValue: isSchedule(this.router.url) },
  );

  protected async signOut(): Promise<void> {
    await this.auth.signOut();
    // Full reload: the root services hold live Firestore listeners, and a
    // signed-out session should leave none of them running.
    window.location.assign('/login');
  }
}
