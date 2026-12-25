import { Injectable, computed, inject, signal } from '@angular/core';
import { Role, Session } from '../models/types';
import { load, save } from './storage';
import { WorldStore } from './world.store';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly store = inject(WorldStore);
  readonly session = signal<Session>(load<Session>('laju.session', { role: 'public' }));
  readonly role = computed<Role>(() => this.session().role);
  readonly courierId = computed(() => this.session().courierId);
  readonly courier = computed(() => this.store.courier(this.courierId()));

  constructor() {
    const s = this.session();
    if (s.role === 'courier' && s.courierId) this.store.setManual(s.courierId, true);
  }

  loginOps(): void {
    this.release();
    this.set({ role: 'ops' });
  }

  loginCourier(courierId: string): void {
    this.release();
    this.store.setManual(courierId, true);
    this.set({ role: 'courier', courierId });
  }

  logout(): void {
    this.release();
    this.set({ role: 'public' });
  }

  private release(): void {
    const id = this.session().courierId;
    if (id) this.store.setManual(id, false);
  }

  private set(s: Session): void {
    this.session.set(s);
    save('laju.session', s);
  }
}
