import { Component, input } from '@angular/core';
import { HUBS } from '../../core/data/hubs';
import { HubId } from '../../core/models/types';

const W = 640;
const H = 390;
const px = (lng: number) => ((lng - 96.5) / 24.5) * W;
const py = (lat: number) => ((5.2 - lat) / 14.7) * H;
const EDGES: [HubId, HubId][] = [['JKT', 'MDN'], ['JKT', 'PLM'], ['JKT', 'BDG'], ['JKT', 'SMG'], ['SMG', 'YOG'], ['SMG', 'SUB'], ['SUB', 'MLG'], ['SUB', 'DPS'], ['SUB', 'UPG'], ['DPS', 'UPG'], ['JKT', 'SUB']];
const HUB = Object.fromEntries(HUBS.map((h) => [h.id, { ...h, x: px(h.lng), y: py(h.lat) }])) as Record<HubId, (typeof HUBS)[number] & { x: number; y: number }>;
const LABEL_DX: Partial<Record<HubId, number>> = { MDN: 12, PLM: 12, UPG: -12, DPS: 12, MLG: 12, YOG: -12, BDG: -12, JKT: -12, SMG: -12, SUB: 12 };

/** Decorative schematic of the hub network drawn from the real hub coordinates. */
@Component({
  selector: 'app-network-motif',
  host: { 'aria-hidden': 'true', class: 'block' },
  styles: `
    .flow { stroke-dasharray: 5 9; animation: flow 18s linear infinite; }
    @keyframes flow { to { stroke-dashoffset: -280; } }
  `,
  template: `
    <svg [attr.viewBox]="'0 0 ' + w + ' ' + h" class="h-auto w-full" fill="none">
      @for (e of edges; track e.d) {
        <path [attr.d]="e.d" class="flow stroke-brand/40" stroke-width="2" stroke-linecap="round" />
      }
      @for (n of nodes; track n.id) {
        <circle [attr.cx]="n.x" [attr.cy]="n.y" r="16" class="fill-accent/15" />
        <circle [attr.cx]="n.x" [attr.cy]="n.y" [attr.r]="n.id === 'JKT' ? 8 : 6" [class]="n.id === 'JKT' ? 'fill-accent' : 'fill-brand'" />
        @if (labels()) {
        <text [attr.x]="n.x + n.dx" [attr.y]="n.y + 4" [attr.text-anchor]="n.dx > 0 ? 'start' : 'end'" class="fill-ink text-[15px] font-bold">{{ n.city }}</text>
        }
      }
    </svg>
  `,
})
export class NetworkMotif {
  readonly labels = input(false);
  protected readonly w = W;
  protected readonly h = H;
  protected readonly edges = EDGES.map(([a, b]) => {
    const p = HUB[a];
    const q = HUB[b];
    const mx = (p.x + q.x) / 2 - (q.y - p.y) * 0.12;
    const my = (p.y + q.y) / 2 + (q.x - p.x) * 0.12;
    return { d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}` };
  });
  protected readonly nodes = HUBS.map((h) => ({ ...HUB[h.id], dx: LABEL_DX[h.id] ?? 12 }));
}
