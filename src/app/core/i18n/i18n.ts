import { Injectable, signal } from '@angular/core';
import type { AppointmentStatus, JobStatus, Lang } from '../models/models';
import { formatDayLong, formatMonthYear, weekdayShort } from './calendar';
import { DICTIONARIES, monthsPeriod, type TranslationKey } from './translations';

const STORAGE_KEY = 'cs.lang';

function initialLang(): Lang {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === 'sq' || stored === 'mk' || stored === 'en') return stored;
  const browser = navigator.language.slice(0, 2);
  return browser === 'mk' ? 'mk' : browser === 'en' ? 'en' : 'sq';
}

@Injectable({ providedIn: 'root' })
export class I18n {
  /** Language of the app chrome. The printed work order uses the client's. */
  readonly lang = signal<Lang>(initialLang());

  constructor() {
    document.documentElement.lang = this.lang();
  }

  setLang(lang: Lang): void {
    this.lang.set(lang);
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }

  /**
   * Arrow property so templates can call a short `t('key')` after
   * `protected readonly t = inject(I18n).t`. Reading `lang()` inside keeps the
   * call reactive: switching language re-renders every view that uses it.
   */
  readonly t = (key: TranslationKey, params?: Record<string, string | number>): string =>
    this.tIn(this.lang(), key, params);

  /** Translate into an explicit language, whatever the UI is set to. */
  readonly tIn = (
    lang: Lang,
    key: TranslationKey,
    params?: Record<string, string | number>,
  ): string => {
    const raw = DICTIONARIES[lang][key] ?? DICTIONARIES.en[key] ?? key;
    if (!params) return raw;
    return raw.replace(/\{(\w+)\}/g, (match, name: string) =>
      name in params ? String(params[name]) : match,
    );
  };

  readonly months = (count: number, lang?: Lang): string =>
    monthsPeriod(count, lang ?? this.lang());

  /** Templates cannot build a key by concatenation under strict type checking. */
  readonly status = (status: JobStatus, lang?: Lang): string =>
    this.tIn(lang ?? this.lang(), `job.status.${status}` as TranslationKey);

  readonly appointmentStatus = (status: AppointmentStatus): string =>
    this.t(`appt.status.${status}` as TranslationKey);

  /** "E enjte, 4 dhjetor 2026", in the app's language. */
  readonly dayLong = (date: Date): string => formatDayLong(date, this.lang());
  readonly weekdayShort = (date: Date): string => weekdayShort(date, this.lang());
  readonly monthYear = (date: Date): string => formatMonthYear(date, this.lang());
}
