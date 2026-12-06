import { writable, type Readable } from 'svelte/store';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastInput {
  title: string;
  description?: string;
  type?: ToastType;
  duration?: number;
}

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  type: ToastType;
  duration: number;
}

const DEFAULT_DURATION_MS = 5000;
const MAX_TOASTS = 5;

let nextId = 1;
const store = writable<ToastItem[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function dismiss(id: number): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  store.update((items) => items.filter((item) => item.id !== id));
}

function scheduleDismiss(id: number, duration: number): void {
  if (duration <= 0 || !Number.isFinite(duration)) return;
  const existing = timers.get(id);
  if (existing) clearTimeout(existing);
  timers.set(
    id,
    setTimeout(() => dismiss(id), duration)
  );
}

function create(input: ToastInput): number {
  const id = nextId++;
  const item: ToastItem = {
    id,
    title: input.title,
    description: input.description,
    type: input.type ?? 'info',
    duration: input.duration ?? DEFAULT_DURATION_MS
  };
  store.update((items) => {
    const next = [...items, item];
    while (next.length > MAX_TOASTS) {
      const removed = next.shift();
      if (removed) {
        const timer = timers.get(removed.id);
        if (timer) {
          clearTimeout(timer);
          timers.delete(removed.id);
        }
      }
    }
    return next;
  });
  scheduleDismiss(id, item.duration);
  return id;
}

function pause(id: number): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

function resume(id: number, duration: number): void {
  scheduleDismiss(id, duration);
}

/**
 * Lightweight native toast store replacing `@skeletonlabs/skeleton-svelte`
 * (`@zag-js/toast`), keeping the exact same `toaster.success/error/warning/info`
 * API while cutting ~10 KB gzipped from every dashboard and club route.
 */
export const toasts: Readable<ToastItem[]> = { subscribe: store.subscribe };

export const toaster = {
  create,
  dismiss,
  pause,
  resume,
  success: (input: Omit<ToastInput, 'type'>) => create({ ...input, type: 'success' }),
  error: (input: Omit<ToastInput, 'type'>) => create({ ...input, type: 'error' }),
  warning: (input: Omit<ToastInput, 'type'>) => create({ ...input, type: 'warning' }),
  info: (input: Omit<ToastInput, 'type'>) => create({ ...input, type: 'info' })
};
