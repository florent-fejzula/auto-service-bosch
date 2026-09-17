import { Injectable, computed } from '@angular/core';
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
import type { Vehicle } from '../models/models';
import { foldText, plateKey } from '../utils/format';
import { liveQuery } from './live-query';

export interface VehicleInput {
  clientId: string;
  plate: string;
  make: string;
  model: string;
  year: number | null;
  vin: string;
  note: string;
}

function toVehicle(id: string, data: DocumentData): Vehicle {
  return {
    id,
    clientId: (data['clientId'] as string) ?? '',
    plate: (data['plate'] as string) ?? '',
    plateKey: (data['plateKey'] as string) ?? '',
    make: (data['make'] as string) ?? '',
    model: (data['model'] as string) ?? '',
    year: (data['year'] as number) ?? null,
    vin: (data['vin'] as string) ?? '',
    note: (data['note'] as string) ?? '',
    createdAt: data['createdAt'] ?? null,
    updatedAt: data['updatedAt'] ?? null,
  };
}

/** "Golf 5 (2007)" — what goes on the work order next to the plate. */
export function vehicleLabel(vehicle: Pick<Vehicle, 'make' | 'model' | 'year'>): string {
  const name = [vehicle.make, vehicle.model].filter(Boolean).join(' ').trim();
  if (!name) return vehicle.year ? String(vehicle.year) : '';
  return vehicle.year ? `${name} (${vehicle.year})` : name;
}

@Injectable({ providedIn: 'root' })
export class Vehicles {
  private readonly db = injectFirestore();
  private readonly ref = collection(this.db, 'vehicles');

  private readonly live = liveQuery(() => query(this.ref, orderBy('plateKey')), toVehicle);

  readonly all = this.live.data;
  readonly loading = this.live.loading;

  readonly byId = computed(() => new Map(this.all().map((v) => [v.id, v])));

  readonly byClient = computed(() => {
    const map = new Map<string, Vehicle[]>();
    for (const vehicle of this.all()) {
      const list = map.get(vehicle.clientId);
      if (list) list.push(vehicle);
      else map.set(vehicle.clientId, [vehicle]);
    }
    return map;
  });

  get(id: string | null | undefined): Vehicle | null {
    return id ? (this.byId().get(id) ?? null) : null;
  }

  forClient(clientId: string | null | undefined): Vehicle[] {
    return clientId ? (this.byClient().get(clientId) ?? []) : [];
  }

  /** Plate lookup that forgives spacing and dashes. */
  findByPlate(plate: string): Vehicle[] {
    const key = plateKey(plate);
    if (!key) return [];
    return this.all().filter((v) => v.plateKey.includes(key));
  }

  search(term: string): Vehicle[] {
    const needle = foldText(term.trim());
    if (!needle) return this.all();
    const key = plateKey(term);
    return this.all().filter(
      (v) =>
        (key && v.plateKey.includes(key)) ||
        foldText(vehicleLabel(v)).includes(needle) ||
        foldText(v.vin).includes(needle),
    );
  }

  private payload(input: VehicleInput) {
    return {
      clientId: input.clientId,
      plate: input.plate.trim().toUpperCase(),
      plateKey: plateKey(input.plate),
      make: input.make.trim(),
      model: input.model.trim(),
      year: input.year,
      vin: input.vin.trim().toUpperCase(),
      note: input.note.trim(),
    };
  }

  async create(input: VehicleInput): Promise<string> {
    const ref = await addDoc(this.ref, {
      ...this.payload(input),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }

  async update(id: string, input: VehicleInput): Promise<void> {
    await updateDoc(doc(this.ref, id), {
      ...this.payload(input),
      updatedAt: serverTimestamp(),
    });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.ref, id));
  }
}
