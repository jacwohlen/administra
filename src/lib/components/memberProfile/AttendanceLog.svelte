<script lang="ts">
  import Fa from 'svelte-fa';
  import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
  import dayjs from 'dayjs';
  import { _ } from 'svelte-i18n';
  import type { Log } from '#lib/models.ts';
  import { displayConfig } from '#lib/appSettings.ts';

  let { logs, linkToTraining = true }: { logs: Promise<Log[]>; linkToTraining?: boolean } =
    $props();
  let currentItem = $state(displayConfig.attendanceLogPageSize);

  // Reset currentItem when logs changes
  $effect(() => {
    void logs;
    currentItem = displayConfig.attendanceLogPageSize;
  });

  function formatDate(date: string): string {
    return dayjs(date).format('DD.MM.YYYY');
  }
</script>

<h3>{$_('page.members.trainingsHistory.title')}</h3>
{#await logs}
  <div class="space-y-4">
    <div class="placeholder animate-pulse"></div>
    <div class="grid grid-cols-3 gap-8">
      <div class="placeholder animate-pulse"></div>
      <div class="placeholder animate-pulse"></div>
      <div class="placeholder animate-pulse"></div>
    </div>
    <div class="grid grid-cols-4 gap-4">
      <div class="placeholder animate-pulse"></div>
      <div class="placeholder animate-pulse"></div>
      <div class="placeholder animate-pulse"></div>
      <div class="placeholder animate-pulse"></div>
    </div>
  </div>
{:then l}
  <ul class="flex flex-col">
    {#each l.slice(0, currentItem) as i (`${i.date}:${i.trainingId.id}`)}
      <li>
        {#if linkToTraining}
          <a
            href="/dashboard/trainings/{i.trainingId.id}/{i.date}"
            class="list-item list-item-link"
          >
            <div class="flex-auto truncate">
              <div class="font-semibold">{formatDate(i.date)}</div>
              <div class="text-sm text-surface-600-400">{i.trainingId.title}</div>
            </div>
            <span class="chip preset-tonal-secondary text-sm">{i.trainingId.section}</span>
            <Fa icon={faChevronRight} class="text-surface-400-600 flex-none" />
          </a>
        {:else}
          <div class="list-item">
            <div class="flex-auto truncate">
              <div class="font-semibold">{formatDate(i.date)}</div>
              <div class="text-sm text-surface-600-400">{i.trainingId.title}</div>
            </div>
            <span class="chip preset-tonal-secondary text-sm">{i.trainingId.section}</span>
          </div>
        {/if}
      </li>
    {:else}
      <span class="flex justify-center text-surface-600-400 py-4">
        {$_('page.members.trainingsHistory.noItems')}
      </span>
    {/each}
  </ul>
  {#if currentItem < l.length}
    <span class="flex justify-center mt-3">
      <button
        type="button"
        class="btn preset-tonal-primary"
        onclick={() => (currentItem = currentItem + displayConfig.attendanceLogPageSize)}
      >
        {$_('button.loadMore')}
      </button>
    </span>
  {/if}
{:catch}
  <p class="text-sm text-error-600-400">{$_('page.stats.loadError')}</p>
{/await}
