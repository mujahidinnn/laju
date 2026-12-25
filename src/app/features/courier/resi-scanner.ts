import { Component, ElementRef, OnDestroy, inject, output, signal, viewChild } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { Icon } from '../../shared/components/icon';
import { Modal } from '../../shared/components/modal';
import { Detector, createDetector, extractResi } from './scan-utils';

/**
 * Scans the QR code on a parcel label with the camera (platform BarcodeDetector), or from a photo of the label.
 * Where BarcodeDetector is missing (e.g. Firefox, Safari) the button explains it and typing still works.
 */
@Component({
  selector: 'app-resi-scanner',
  imports: [Icon, Modal],
  template: `
    <button type="button" class="btn-ghost w-full" (click)="open()"><app-icon name="qr-code" [size]="18" />{{ i18n.x('Pindai QR label', 'Scan label QR') }}</button>
    <app-modal [open]="isOpen()" [title]="i18n.x('Pindai QR label paket', 'Scan the parcel label QR')" [closeLabel]="i18n.x('Tutup', 'Close')" (closed)="stop()">
      @if (!supported()) {
        <p class="text-sm" role="status">{{ i18n.x('Peramban ini belum bisa memindai kode. Ketik nomor resi secara manual.', 'This browser cannot scan codes yet. Type the tracking number instead.') }}</p>
      } @else {
        <div class="relative overflow-hidden rounded-xl bg-black" style="aspect-ratio: 4 / 3">
          <video #video class="h-full w-full object-cover" playsinline muted [attr.aria-label]="i18n.x('Pratinjau kamera', 'Camera preview')"></video>
          <div class="pointer-events-none absolute inset-8 rounded-2xl border-2 border-white/80" aria-hidden="true"></div>
        </div>
        <p class="mt-3 text-sm text-muted" aria-live="polite">{{ status() }}</p>
        <div class="mt-3">
          <label class="label" for="scan-file">{{ i18n.x('Atau pindai dari foto label', 'Or scan from a photo of the label') }}</label>
          <input id="scan-file" type="file" accept="image/*" class="field file:mr-3 file:rounded-lg file:border-0 file:bg-sunken file:px-3 file:py-1.5 file:font-bold file:text-ink" (change)="fromFile($event)" />
        </div>
      }
    </app-modal>
  `,
})
export class ResiScanner implements OnDestroy {
  protected readonly i18n = inject(I18nService);
  readonly scanned = output<string>();
  protected readonly isOpen = signal(false);
  protected readonly supported = signal(true);
  protected readonly status = signal('');
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private stream?: MediaStream;
  private detector: Detector | null = null;
  private timer?: ReturnType<typeof setInterval>;

  protected open(): void {
    this.detector = createDetector();
    this.supported.set(!!this.detector);
    this.status.set(this.i18n.x('Mengarahkan kamera…', 'Starting camera…'));
    this.isOpen.set(true);
    if (this.detector) setTimeout(() => this.start(), 0);
  }

  private async start(): Promise<void> {
    const el = this.video()?.nativeElement;
    if (!el || !navigator.mediaDevices?.getUserMedia) {
      this.status.set(this.i18n.x('Kamera tidak tersedia. Pindai dari foto atau ketik manual.', 'Camera unavailable. Scan from a photo or type it.'));
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      el.srcObject = this.stream;
      await el.play();
      this.status.set(this.i18n.x('Arahkan kamera ke QR pada label.', 'Point the camera at the QR on the label.'));
      this.timer = setInterval(() => this.tick(el), 350);
    } catch {
      this.status.set(this.i18n.x('Izin kamera ditolak. Pindai dari foto atau ketik manual.', 'Camera permission denied. Scan from a photo or type it.'));
    }
  }

  private async tick(el: HTMLVideoElement): Promise<void> {
    if (!this.detector || el.readyState < 2) return;
    try {
      this.accept((await this.detector.detect(el)).map((r) => r.rawValue));
    } catch {
      /* frame not ready */
    }
  }

  protected async fromFile(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.detector) return;
    try {
      const bmp = await createImageBitmap(file);
      const found = this.accept((await this.detector.detect(bmp)).map((r) => r.rawValue));
      bmp.close();
      if (!found) this.status.set(this.i18n.x('Tidak ada nomor resi Laju yang terbaca di foto itu.', 'No Laju tracking number could be read in that photo.'));
    } catch {
      this.status.set(this.i18n.x('Foto tidak bisa dibaca.', 'That photo could not be read.'));
    }
    input.value = '';
  }

  private accept(values: string[]): boolean {
    for (const v of values) {
      const resi = extractResi(v);
      if (resi) {
        this.scanned.emit(resi);
        this.isOpen.set(false);
        this.stop();
        return true;
      }
    }
    return false;
  }

  protected stop(): void {
    clearInterval(this.timer);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.isOpen.set(false);
  }

  ngOnDestroy(): void {
    this.stop();
  }
}
