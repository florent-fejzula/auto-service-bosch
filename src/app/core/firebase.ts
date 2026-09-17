import { InjectionToken, inject } from '@angular/core';
import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import { environment } from '../../environments/environment';

let app: FirebaseApp | undefined;
let db: Firestore | undefined;
let auth: Auth | undefined;

function firebaseApp(): FirebaseApp {
  return (app ??= initializeApp(environment.firebase));
}

/**
 * Offline persistence is on: the shop's wifi is not the point of failure we
 * want. Reads/writes queue locally and sync when the connection returns.
 */
function firestore(): Firestore {
  return (db ??= initializeFirestore(firebaseApp(), {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  }));
}

function firebaseAuth(): Auth {
  return (auth ??= getAuth(firebaseApp()));
}

export const FIRESTORE = new InjectionToken<Firestore>('Firestore', {
  providedIn: 'root',
  factory: firestore,
});

export const AUTH = new InjectionToken<Auth>('FirebaseAuth', {
  providedIn: 'root',
  factory: firebaseAuth,
});

export const injectFirestore = () => inject(FIRESTORE);
export const injectAuth = () => inject(AUTH);
