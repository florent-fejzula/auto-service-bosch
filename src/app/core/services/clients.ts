import { Injectable, computed, inject, type Signal } from '@angular/core';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore';
import { injectFirestore } from '../firebase';
import type { Client, Lang } from '../models/models';
import { foldText, normalizeName } from '../utils/format';
import { liveQuery } from './live-query';

export interface ClientInput {
  name: string;
  phone: string;
  language: Lang;
  note: string;
}

function toClient(id: string, data: DocumentData): Client {
  return {
    id,
    name: (data['name'] as string) ?? '',
    nameLower: (data['nameLower'] as string) ?? '',
    phone: (data['phone'] as string) ?? '',
    language: (data['language'] as Lang) ?? 'sq',
    note: (data['note'] as string) ?? '',
    createdAt: data['createdAt'] ?? null,
    updatedAt: data['updatedAt'] ?? null,
  };
}

/**
 * The whole client list is kept live in memory. A one-man shop has hundreds of
 * clients, not millions, and having them all present makes every picker,
 * autocomplete and filter instant — including offline.
 */
@Injectable({ providedIn: 'root' })
export class Clients {
  private readonly db = injectFirestore();
  private readonly ref = collection(this.db, 'clients');

  private readonly live = liveQuery(() => query(this.ref, orderBy('nameLower')), toClient);

  readonly all = this.live.data;
  readonly loading = this.live.loading;
  readonly error = this.live.error;

  readonly byId = computed(() => new Map(this.all().map((c) => [c.id, c])));

  get(id: string | null | undefined): Client | null {
    return id ? (this.byId().get(id) ?? null) : null;
  }

  search(term: string): Client[] {
    const needle = foldText(term.trim());
    if (!needle) return this.all();
    return this.all().filter(
      (c) => foldText(c.name).includes(needle) || c.phone.replace(/\s/g, '').includes(needle),
    );
  }

  async create(input: ClientInput): Promise<string> {
    const ref = await addDoc(this.ref, {
      name: input.name.trim(),
      nameLower: normalizeName(input.name),
      phone: input.phone.trim(),
      language: input.language,
      note: input.note.trim(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }

  async update(id: string, input: ClientInput): Promise<void> {
    await updateDoc(doc(this.ref, id), {
      name: input.name.trim(),
      nameLower: normalizeName(input.name),
      phone: input.phone.trim(),
      language: input.language,
      note: input.note.trim(),
      updatedAt: serverTimestamp(),
    });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.ref, id));
  }
}

/** Convenience for components that only need a reactive lookup by id. */
export function injectClient(id: Signal<string | null>): Signal<Client | null> {
  const clients = inject(Clients);
  return computed(() => clients.get(id()));
}
