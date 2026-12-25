import { ApplicationRef, Injectable, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Install prompt, update notice, and online status for the PWA. */
@Injectable({ providedIn: 'root' })
export class PwaService {
  private readonly sw = inject(SwUpdate, { optional: true });
  readonly canInstall = signal(false);
  readonly updateReady = signal(false);
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly installed = signal(typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
  private deferred?: InstallPromptEvent;

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferred = e as InstallPromptEvent;
      this.canInstall.set(true);
    });
    window.addEventListener('appinstalled', () => {
      this.canInstall.set(false);
      this.installed.set(true);
    });
    window.addEventListener('online', () => this.online.set(true));
    window.addEventListener('offline', () => this.online.set(false));
    if (this.sw?.isEnabled) {
      this.sw.versionUpdates.pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY')).subscribe(() => this.updateReady.set(true));
      inject(ApplicationRef).whenStable().then(() => setInterval(() => this.sw?.checkForUpdate().catch(() => undefined), 30 * 60_000));
    }
  }

  async install(): Promise<void> {
    if (!this.deferred) return;
    await this.deferred.prompt();
    const { outcome } = await this.deferred.userChoice;
    if (outcome === 'accepted') this.canInstall.set(false);
    this.deferred = undefined;
  }

  dismissInstall(): void {
    this.canInstall.set(false);
  }

  reload(): void {
    this.sw?.activateUpdate().then(() => location.reload());
  }
}
