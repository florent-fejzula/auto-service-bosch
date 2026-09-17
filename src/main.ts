import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { environment } from './environments/environment';

/**
 * Without a real Firebase config the SDK fails with an opaque error, so say
 * plainly what is missing instead of booting into a broken app.
 */
if (environment.firebase.apiKey.startsWith('REPLACE_ME')) {
  document.body.innerHTML = `
    <div style="font:16px system-ui,sans-serif;max-width:640px;margin:12vh auto;padding:24px;
                border:1px solid #e2e8f0;border-radius:12px;background:#fff;color:#0f172a">
      <h1 style="margin:0 0 8px;font-size:20px">Firebase is not configured yet</h1>
      <p style="margin:0 0 12px;color:#475569">
        Paste your project's web config into
        <code style="background:#f1f5f9;padding:2px 5px;border-radius:4px">src/environments/environment.ts</code>,
        then reload. See <code style="background:#f1f5f9;padding:2px 5px;border-radius:4px">README.md</code>
        for the full setup.
      </p>
      <p style="margin:0;color:#7c8aa0;font-size:14px">
        Firebase console → Project settings → General → Your apps → Web app → SDK setup and configuration.
      </p>
    </div>`;
} else {
  bootstrapApplication(App, appConfig).catch((err) => console.error(err));
}
