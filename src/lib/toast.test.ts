import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { toaster, toasts } from './toast';

describe('toast store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    for (const item of get(toasts)) toaster.dismiss(item.id);
  });

  afterEach(() => {
    for (const item of get(toasts)) toaster.dismiss(item.id);
    vi.useRealTimers();
  });

  it('adds typed toasts and auto-dismisses them after duration', () => {
    toaster.success({ title: 'Saved', description: 'All good', duration: 2000 });
    expect(get(toasts)).toHaveLength(1);
    expect(get(toasts)[0]).toMatchObject({
      type: 'success',
      title: 'Saved',
      description: 'All good'
    });

    vi.advanceTimersByTime(2000);
    expect(get(toasts)).toHaveLength(0);
  });

  it('supports pause, resume, and manual dismiss', () => {
    const id = toaster.error({ title: 'Failed', duration: 1000 });
    toaster.pause(id);
    vi.advanceTimersByTime(5000);
    expect(get(toasts)).toHaveLength(1);

    toaster.resume(id, 1000);
    vi.advanceTimersByTime(1000);
    expect(get(toasts)).toHaveLength(0);
  });

  it('caps the stack at 5 visible toasts', () => {
    for (let i = 1; i <= 7; i++) {
      toaster.info({ title: `Toast ${i}` });
    }
    const items = get(toasts);
    expect(items).toHaveLength(5);
    expect(items[0].title).toBe('Toast 3');
    expect(items[4].title).toBe('Toast 7');
  });
});
