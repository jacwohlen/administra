<script lang="ts">
  import Fa from 'svelte-fa';
  import { faChevronRight } from '@fortawesome/free-solid-svg-icons';
  import { _ } from 'svelte-i18n';
  import { displayConfig } from '#lib/appSettings.ts';
  import { eventHistory, formatEventDates, type AttendedEvent } from '#lib/eventUtils.ts';

  // The events a member attended in the year shown by MemberLogs, as
  // participant or coach (with the days each coaching counts, a half day
  // 0.5), next to the training history.
  let {
    events,
    year,
    linkToEvent = true
  }: { events: Promise<AttendedEvent[]>; year: number; linkToEvent?: boolean } = $props();
  let currentItem = $state(displayConfig.attendanceLogPageSize);

  $effect(() => {
    void events;
    currentItem = displayConfig.attendanceLogPageSize;
  });

  function history(entries: AttendedEvent[]) {
    return eventHistory(entries, `${year}-01-01`, `${year}-12-31`);
  }

  function summary(list: ReturnType<typeof history>): string {
    const coached = list.filter((e) => e.isCoach);
    if (coached.length === 0) {
      return $_('page.members.eventsHistory.summary', { values: { events: list.length } });
    }
    const sum = coached.reduce((s, e) => s + e.value, 0);
    return $_('page.members.eventsHistory.summaryCoaching', {
      values: {
        events: list.length,
        coached: coached.length,
        days: Number.isInteger(sum) ? String(sum) : sum.toFixed(1)
      }
    });
  }

  function role(entry: ReturnType<typeof history>[number]): string {
    if (!entry.isCoach) return $_('page.members.eventsHistory.participant');
    return $_(
      entry.coachDay === 'half'
        ? 'page.members.eventsHistory.coachHalfDays'
        : 'page.members.eventsHistory.coachFullDays',
      { values: { days: entry.days } }
    );
  }
</script>

{#snippet row(entry: ReturnType<typeof history>[number])}
  <div class="flex-auto truncate">
    <div class="font-semibold">{formatEventDates(entry.event)}</div>
    <div class="text-sm text-surface-600-400 truncate">{entry.event.title}</div>
  </div>
  {#if entry.event.section}
    <span class="chip preset-tonal-secondary text-sm hidden sm:inline-flex">
      {entry.event.section}
    </span>
  {/if}
  <span
    class="chip text-sm flex-none {entry.isCoach ? 'preset-tonal-primary' : 'preset-tonal-surface'}"
  >
    {role(entry)}
  </span>
{/snippet}

{#await events}
  <h3>{$_('page.members.eventsHistory.title')}</h3>
  <div class="space-y-2">
    <div class="placeholder animate-pulse"></div>
    <div class="placeholder animate-pulse"></div>
  </div>
{:then entries}
  {@const list = history(entries)}
  <div class="flex flex-wrap items-baseline justify-between gap-x-4">
    <h3>{$_('page.members.eventsHistory.title')}</h3>
    {#if list.length > 0}
      <span class="text-sm text-surface-600-400 tabular-nums">{summary(list)}</span>
    {/if}
  </div>
  <ul class="flex flex-col">
    {#each list.slice(0, currentItem) as entry (`${entry.event.id}`)}
      <li>
        {#if linkToEvent}
          <a href="/dashboard/events/{entry.event.id}" class="list-item list-item-link">
            {@render row(entry)}
            <Fa icon={faChevronRight} class="text-surface-400-600 flex-none" />
          </a>
        {:else}
          <div class="list-item">
            {@render row(entry)}
          </div>
        {/if}
      </li>
    {:else}
      <span class="flex justify-center text-surface-600-400 py-4">
        {$_('page.members.eventsHistory.noItems')}
      </span>
    {/each}
  </ul>
  {#if currentItem < list.length}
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
  <h3>{$_('page.members.eventsHistory.title')}</h3>
  <p class="text-sm text-error-600-400">{$_('page.stats.loadError')}</p>
{/await}
