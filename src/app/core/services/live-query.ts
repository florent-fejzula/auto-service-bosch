import { effect, signal, type Signal } from '@angular/core';
import {
  onSnapshot,
  type DocumentData,
  type DocumentReference,
  type Query,
} from 'firebase/firestore';

export interface Live<T> {
  readonly data: Signal<T>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<string | null>;
}

/**
 * Subscribes to a Firestore query and exposes it as signals. The query is
 * produced by a function, so any signal it reads (a selected client, a date
 * filter) re-subscribes automatically. Returning null unsubscribes.
 *
 * Must be called from an injection context.
 */
export function liveQuery<T>(
  queryFn: () => Query<DocumentData> | null,
  convert: (id: string, data: DocumentData) => T,
): Live<T[]> {
  const data = signal<T[]>([]);
  const loading = signal(true);
  const error = signal<string | null>(null);
  effect((onCleanup) => {
    const q = queryFn();
    if (!q) {
      data.set([]);
      loading.set(false);
      return;
    }
    loading.set(true);
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        data.set(snap.docs.map((d) => convert(d.id, d.data())));
        loading.set(false);
        error.set(null);
      },
      (err) => {
        error.set(err.message);
        loading.set(false);
      },
    );
    onCleanup(() => unsubscribe());
  });

  return { data: data.asReadonly(), loading: loading.asReadonly(), error: error.asReadonly() };
}

/** Same idea for a single document. */
export function liveDoc<T>(
  refFn: () => DocumentReference<DocumentData> | null,
  convert: (id: string, data: DocumentData) => T,
): Live<T | null> {
  const data = signal<T | null>(null);
  const loading = signal(true);
  const error = signal<string | null>(null);
  effect((onCleanup) => {
    const ref = refFn();
    if (!ref) {
      data.set(null);
      loading.set(false);
      return;
    }
    loading.set(true);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        data.set(snap.exists() ? convert(snap.id, snap.data()) : null);
        loading.set(false);
        error.set(null);
      },
      (err) => {
        error.set(err.message);
        loading.set(false);
      },
    );
    onCleanup(() => unsubscribe());
  });

  return { data: data.asReadonly(), loading: loading.asReadonly(), error: error.asReadonly() };
}
