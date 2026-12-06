<script lang="ts">
  import { fly } from 'svelte/transition';
  import { _ } from 'svelte-i18n';
  import { toaster, toasts } from '#lib/toast.ts';

  const PRESETS: Record<string, string> = {
    success: 'preset-filled-success-500',
    error: 'preset-filled-error-500',
    warning: 'preset-filled-warning-500'
  };
</script>

{#if $toasts.length > 0}
  <div
    data-scope="toast"
    data-part="group"
    class="fixed bottom-4 right-4 z-60 flex flex-col gap-2 items-end pointer-events-none max-w-[calc(100vw-2rem)] print:hidden"
    aria-live="polite"
    aria-relevant="additions text"
  >
    {#each $toasts as toast (toast.id)}
      <div
        data-scope="toast"
        data-part="root"
        role={toast.type === 'error' ? 'alert' : 'status'}
        class="pointer-events-auto card shadow-xl {PRESETS[toast.type] ??
          'preset-filled-surface-950-50'}"
        onpointerenter={() => toaster.pause(toast.id)}
        onpointerleave={() => toaster.resume(toast.id, toast.duration)}
        in:fly={{ y: 16, duration: 200 }}
        out:fly={{ y: 8, duration: 150 }}
      >
        <div data-scope="toast" data-part="message">
          <div data-scope="toast" data-part="title">{toast.title}</div>
          {#if toast.description}
            <div data-scope="toast" data-part="description">{toast.description}</div>
          {/if}
        </div>
        <button
          type="button"
          data-scope="toast"
          data-part="close-trigger"
          aria-label={$_('button.close')}
          onclick={() => toaster.dismiss(toast.id)}
        >
          <span aria-hidden="true">&times;</span>
        </button>
      </div>
    {/each}
  </div>
{/if}
