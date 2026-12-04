import { Injectable, computed } from '@angular/core';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { injectFirestore } from '../firebase';
import type { Appointment, AppointmentStatus } from '../models/models';
import { liveDoc, liveQuery, type Live } from './live-query';

export interface AppointmentInput {
  day: string;
  time: string;
  clientId: string | null;
  clientName: string;
  clientPhone: string;
  vehicleId: string | null;
  vehicleText: string;
  plate: string;
  reason: string;
}

/** Inclusive range of yyyy-MM-dd days. */
export interface DayRange {
  from: string;
  to: string;
}

export function toAppointment(id: string, data: DocumentData): Appointment {
  return {
    id,
    day: (data['day'] as string) ?? '',
    time: (data['time'] as string) ?? '',
    clientId: (data['clientId'] as string) || null,
    clientName: (data['clientName'] as string) ?? '',
    clientPhone: (data['clientPhone'] as string) ?? '',
    vehicleId: (data['vehicleId'] as string) || null,
    vehicleText: (data['vehicleText'] as string) ?? '',
    plate: (data['plate'] as string) ?? '',
    reason: (data['reason'] as string) ?? '',
    status: (data['status'] as AppointmentStatus) ?? 'booked',
    jobId: (data['jobId'] as string) || null,
    createdAt: data['createdAt'] ?? null,
    updatedAt: data['updatedAt'] ?? null,
  };
}

/** Day, then time. Both are zero-padded strings, so text order is time order. */
export function compareAppointments(a: Appointment, b: Appointment): number {
  return a.day.localeCompare(b.day) || a.time.localeCompare(b.time);
}

/** The headline of a booking: the car if known, otherwise who is coming. */
export function appointmentTitle(appointment: Appointment): string {
  return appointment.vehicleText || appointment.clientName || appointment.clientPhone;
}

/** The line under the headline: who (unless the headline already says it) and what for. */
export function appointmentDetails(appointment: Appointment): string {
  const who =
    appointment.clientName !== appointmentTitle(appointment) ? appointment.clientName : '';
  return [who, appointment.reason].filter(Boolean).join(' · ');
}

function payload(input: AppointmentInput) {
  return {
    day: input.day,
    time: input.time,
    clientId: input.clientId,
    clientName: input.clientName.trim(),
    clientPhone: input.clientPhone.trim(),
    vehicleId: input.vehicleId,
    vehicleText: input.vehicleText.trim(),
    plate: input.plate.trim(),
    reason: input.reason.trim(),
  };
}

/**
 * Bookings are looked up by day only — a single-field range on `day` — so
 * no composite index is needed.
 *
 * The write methods return the Firestore promise, but callers should not
 * hold the UI on it: offline it only settles once the shop is back online,
 * while the change itself shows up in every live query immediately.
 */
@Injectable({ providedIn: 'root' })
export class Appointments {
  private readonly db = injectFirestore();
  private readonly ref = collection(this.db, 'appointments');

  /** Call from an injection context; re-subscribes when the range changes. */
  watchRange(rangeFn: () => DayRange | null): Live<Appointment[]> {
    const live = liveQuery(() => {
      const range = rangeFn();
      return range
        ? query(this.ref, where('day', '>=', range.from), where('day', '<=', range.to))
        : null;
    }, toAppointment);
    return {
      data: computed(() => [...live.data()].sort(compareAppointments)),
      loading: live.loading,
      error: live.error,
    };
  }

  watchOne(idFn: () => string | null): Live<Appointment | null> {
    return liveDoc(() => {
      const id = idFn();
      return id ? doc(this.ref, id) : null;
    }, toAppointment);
  }

  async create(input: AppointmentInput): Promise<void> {
    await addDoc(this.ref, {
      ...payload(input),
      status: 'booked' satisfies AppointmentStatus,
      jobId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  async update(id: string, input: AppointmentInput): Promise<void> {
    await updateDoc(doc(this.ref, id), { ...payload(input), updatedAt: serverTimestamp() });
  }

  async setStatus(id: string, status: AppointmentStatus): Promise<void> {
    await updateDoc(doc(this.ref, id), { status, updatedAt: serverTimestamp() });
  }

  /**
   * The car came and a work order was opened for it. The client and car the
   * job settled on are linked back, so a walk-in booked by name alone ends up
   * pointing at the register.
   */
  async markArrived(id: string, jobId: string, clientId: string, vehicleId: string): Promise<void> {
    await updateDoc(doc(this.ref, id), {
      status: 'arrived' satisfies AppointmentStatus,
      jobId,
      clientId,
      vehicleId,
      updatedAt: serverTimestamp(),
    });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.ref, id));
  }
}
