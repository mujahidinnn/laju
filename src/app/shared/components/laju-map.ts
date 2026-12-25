import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, viewChild } from '@angular/core';
import * as L from 'leaflet';
import { ICONS, IconName } from '../icon-data';
import { ToneName, toneColor, toneInk } from '../tone';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  icon: IconName;
  title: string;
  tone?: ToneName;
  label?: string;
  pulse?: boolean;
  /** Smoothly glides to new positions (moving vehicles). */
  glide?: boolean;
}

export interface MapLine {
  id: string;
  points: [number, number][];
  tone?: ToneName;
  dashed?: boolean;
  weight?: number;
}

const pinHtml = (m: MapMarker) =>
  `<span class="pin${m.pulse ? ' pulse' : ''}" style="background:${toneColor(m.tone)};color:${toneInk(m.tone)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[m.icon]}</svg></span>${m.label ? `<span class="pin-label">${m.label.replace(/[<>&"]/g, '')}</span>` : ''}`;

/** Leaflet map that keeps markers and lines in sync with signals. Straight lines only; there is no road routing. */
@Component({
  selector: 'app-map',
  host: { class: 'relative isolate z-0 block min-h-60 overflow-hidden rounded-2xl border border-line bg-sunken', dir: 'ltr' },
  template: `<div #canvas class="absolute inset-0" role="application" [attr.aria-label]="label()"></div>`,
})
export class LajuMap {
  readonly markers = input<MapMarker[]>([]);
  readonly lines = input<MapLine[]>([]);
  readonly label = input('Peta');
  /** Re-fits the view whenever this value changes. */
  readonly fitKey = input<unknown>(null);
  readonly picked = output<string>();

  private readonly canvas = viewChild.required<ElementRef<HTMLElement>>('canvas');
  private map?: L.Map;
  private readonly layer = L.layerGroup();
  private readonly lineLayer = L.layerGroup();
  private readonly pins = new Map<string, { marker: L.Marker; sig: string }>();
  private fitted = false;

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.canvas().nativeElement;
      this.map = L.map(el, { scrollWheelZoom: false, zoomControl: true, attributionControl: true, worldCopyJump: false }).setView([-2.5, 117], 5);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(this.map);
      this.lineLayer.addTo(this.map);
      this.layer.addTo(this.map);
      const observer = new ResizeObserver(() => {
        this.map?.invalidateSize();
        if (!this.fitted) this.fit();
      });
      observer.observe(el);
      destroy.onDestroy(() => {
        observer.disconnect();
        this.map?.remove();
      });
      this.drawLines();
      this.drawMarkers();
      this.fit();
    });
    effect(() => {
      this.markers();
      this.drawMarkers();
    });
    effect(() => {
      this.lines();
      this.drawLines();
    });
    effect(() => {
      this.fitKey();
      this.fit();
    });
  }

  private drawMarkers(): void {
    if (!this.map) return;
    const seen = new Set<string>();
    for (const m of this.markers()) {
      seen.add(m.id);
      const sig = `${m.icon}|${m.tone}|${m.label}|${m.pulse}|${m.title}`;
      const known = this.pins.get(m.id);
      if (known) {
        known.marker.setLatLng([m.lat, m.lng]);
        if (known.sig !== sig) {
          known.marker.setIcon(this.icon(m));
          known.marker.getElement()?.setAttribute('title', m.title);
          known.sig = sig;
        }
        continue;
      }
      const marker = L.marker([m.lat, m.lng], { title: m.title, alt: m.title, keyboard: true, icon: this.icon(m) });
      marker.on('click', () => this.picked.emit(m.id));
      marker.addTo(this.layer);
      this.pins.set(m.id, { marker, sig });
    }
    for (const [id, p] of this.pins) {
      if (!seen.has(id)) {
        p.marker.remove();
        this.pins.delete(id);
      }
    }
    if (!this.fitted) this.fit();
  }

  private icon(m: MapMarker): L.DivIcon {
    return L.divIcon({ className: m.glide ? 'glide' : '', html: pinHtml(m), iconSize: [30, 30], iconAnchor: [15, 15] });
  }

  private drawLines(): void {
    if (!this.map) return;
    this.lineLayer.clearLayers();
    for (const l of this.lines()) {
      L.polyline(l.points, { color: toneColor(l.tone ?? 'brand'), weight: l.weight ?? 3, opacity: 0.75, dashArray: l.dashed ? '6 8' : undefined, interactive: false }).addTo(this.lineLayer);
    }
  }

  private fit(): void {
    if (!this.map) return;
    const points: L.LatLngTuple[] = [...this.markers().map((m) => [m.lat, m.lng] as L.LatLngTuple), ...this.lines().flatMap((l) => l.points as L.LatLngTuple[])];
    if (!points.length) return;
    this.fitted = true;
    this.map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 14, animate: false });
  }
}
