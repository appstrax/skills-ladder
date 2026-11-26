import { Injectable, signal } from '@angular/core';

export type ToastVariant = 'success' | 'info';

export interface Toast {
  id: number;
  variant: ToastVariant;
  message: string;
}

/** Lightweight toast queue rendered by <app-toast-host>. */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  readonly toasts = signal<Toast[]>([]);

  show(message: string, variant: ToastVariant = 'success', autoDismissMs = 3200): void {
    const toast: Toast = { id: this.nextId++, variant, message };
    this.toasts.update((list) => [...list, toast]);
    setTimeout(() => this.dismiss(toast.id), autoDismissMs);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }
}
