import { Injectable, signal } from '@angular/core';
import {
  browserLocalPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { injectAuth } from '../firebase';

@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly auth = injectAuth();

  readonly user = signal<User | null>(null);
  /** False until Firebase has told us whether a session exists. */
  readonly ready = signal(false);

  constructor() {
    // Stay signed in across app restarts — this runs on a phone in a workshop,
    // nobody wants to type a password every morning.
    void setPersistence(this.auth, browserLocalPersistence);
    onAuthStateChanged(this.auth, (user) => {
      this.user.set(user);
      this.ready.set(true);
    });

    // Every route waits on `ready`, so if Firebase never answers — blocked
    // IndexedDB, a private window, a dead network on first load — the app would
    // sit on a blank screen forever. Fall through as signed out instead.
    setTimeout(() => this.ready.set(true), 5000);
  }

  async signIn(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.auth, email.trim(), password);
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
  }
}
