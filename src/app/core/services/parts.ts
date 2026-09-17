import { Injectable } from '@angular/core';
import {
  collection,
  doc,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { injectFirestore } from '../firebase';
import type { JobItem, JobItemKind, PartSuggestion } from '../models/models';
import { foldText, slugify } from '../utils/format';
import { liveQuery } from './live-query';

function toSuggestion(id: string, data: DocumentData): PartSuggestion {
  return {
    id,
    name: (data['name'] as string) ?? '',
    kind: (data['kind'] as JobItemKind) ?? 'part',
    lastPrice: (data['lastPrice'] as number) ?? 0,
    count: (data['count'] as number) ?? 0,
  };
}

/**
 * There is no parts catalog to maintain: every line written on a work order is
 * remembered with its last price, so the second brake-pad job autocompletes
 * from the first.
 */
@Injectable({ providedIn: 'root' })
export class Parts {
  private readonly db = injectFirestore();
  private readonly ref = collection(this.db, 'parts');

  private readonly live = liveQuery(
    () => query(this.ref, orderBy('count', 'desc'), limit(400)),
    toSuggestion,
  );

  readonly all = this.live.data;

  suggest(term: string, kind: JobItemKind, max = 8): PartSuggestion[] {
    const needle = foldText(term.trim());
    const pool = this.all().filter((p) => p.kind === kind);
    if (!needle) return pool.slice(0, max);
    return pool.filter((p) => foldText(p.name).includes(needle)).slice(0, max);
  }

  /** Called after a job is saved; failures here must never block the save. */
  async remember(items: readonly JobItem[]): Promise<void> {
    const named = items.filter((item) => item.name.trim().length > 1);
    if (!named.length) return;

    // One entry per name, so a job listing the same part twice counts once.
    const unique = new Map<string, JobItem>();
    for (const item of named) unique.set(`${item.kind}:${slugify(item.name)}`, item);

    const batch = writeBatch(this.db);
    for (const [id, item] of unique) {
      batch.set(
        doc(this.ref, id),
        {
          name: item.name.trim(),
          kind: item.kind,
          lastPrice: item.unitPrice,
          count: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    await batch.commit();
  }
}
