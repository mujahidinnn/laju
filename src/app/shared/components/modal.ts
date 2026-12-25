import { Component, ElementRef, effect, input, output, viewChild } from '@angular/core';
import { Icon } from './icon';

/** Thin wrapper over the native <dialog>: focus trap, Escape, and focus return come from the platform. */
@Component({
  selector: 'app-modal',
  imports: [Icon],
  template: `
    <dialog #dlg [attr.aria-labelledby]="'dlg-title-' + uid" (close)="closed.emit()" (click)="backdrop($event)" [class]="'w-[calc(100%-1.5rem)] ' + width()">
      <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
        <h2 [id]="'dlg-title-' + uid" class="text-lg">{{ title() }}</h2>
        <button type="button" class="btn-ghost btn-sm" [attr.aria-label]="closeLabel()" (click)="dlg.close()"><app-icon name="x" [size]="16" /></button>
      </div>
      <div class="max-h-[70dvh] overflow-y-auto px-5 py-4"><ng-content /></div>
      <div class="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3.5 empty:hidden"><ng-content select="[footer]" /></div>
    </dialog>
  `,
})
export class Modal {
  readonly open = input.required<boolean>();
  readonly title = input.required<string>();
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly closeLabel = input('Tutup');
  readonly closed = output();
  protected readonly uid = Math.random().toString(36).slice(2, 8);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');

  protected readonly width = () => ({ sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' })[this.size()];

  constructor() {
    effect(() => {
      const el = this.dlg().nativeElement;
      if (this.open() && !el.open) el.showModal();
      else if (!this.open() && el.open) el.close();
    });
  }

  protected backdrop(e: MouseEvent): void {
    if (e.target === this.dlg().nativeElement) this.dlg().nativeElement.close();
  }
}
