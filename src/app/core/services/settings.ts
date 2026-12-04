import { Injectable, computed } from '@angular/core';
import { doc, setDoc, type DocumentData } from 'firebase/firestore';
import { injectFirestore } from '../firebase';
import { DEFAULT_SETTINGS, type Lang, type ShopSettings } from '../models/models';
import { liveDoc } from './live-query';

function toSettings(_id: string, data: DocumentData): ShopSettings {
  const footer = (data['footerNote'] as Partial<Record<Lang, string>>) ?? {};
  return {
    name: (data['name'] as string) ?? '',
    phone: (data['phone'] as string) ?? '',
    address: (data['address'] as string) ?? '',
    currency: (data['currency'] as string) || DEFAULT_SETTINGS.currency,
    guaranteeMonths: (data['guaranteeMonths'] as number) ?? DEFAULT_SETTINGS.guaranteeMonths,
    footerNote: {
      sq: footer.sq ?? '',
      mk: footer.mk ?? '',
      en: footer.en ?? '',
    },
    // Settings saved before the schedule existed have none of these.
    dayStart: (data['dayStart'] as string) || DEFAULT_SETTINGS.dayStart,
    dayEnd: (data['dayEnd'] as string) || DEFAULT_SETTINGS.dayEnd,
    slotMinutes: (data['slotMinutes'] as number) || DEFAULT_SETTINGS.slotMinutes,
  };
}

@Injectable({ providedIn: 'root' })
export class Settings {
  private readonly db = injectFirestore();
  private readonly ref = doc(this.db, 'settings', 'shop');

  private readonly live = liveDoc(() => this.ref, toSettings);

  /** Always a usable object — falls back to defaults before the doc exists. */
  readonly value = computed<ShopSettings>(() => this.live.data() ?? DEFAULT_SETTINGS);
  readonly loading = this.live.loading;

  readonly currency = computed(() => this.value().currency);
  readonly guaranteeMonths = computed(() => this.value().guaranteeMonths);

  async save(settings: ShopSettings): Promise<void> {
    await setDoc(this.ref, settings, { merge: true });
  }
}
