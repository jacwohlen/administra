<script lang="ts">
  import type { StatsSummary } from './+page';

  let {
    year,
    yearmode,
    initialSummary = undefined
  }: { year: number; yearmode: 'YEAR' | 'ALL'; initialSummary?: StatsSummary | null } = $props();

  import { cachedQuery } from '#lib/queryCache.ts';
  import { supabaseClient } from '#lib/supabase.ts';
  import { _, locale } from 'svelte-i18n';
  import Fa from 'svelte-fa';
  import {
    faCalendarCheck,
    faUsers,
    faTrophy,
    faPeopleGroup,
    faMedal
  } from '@fortawesome/free-solid-svg-icons';

  // svelte-ignore state_referenced_locally
  let summary = $state<StatsSummary | null>(initialSummary ?? null);

  async function loadSummary(mode: 'YEAR' | 'ALL', y: number) {
    const yearParam = mode === 'ALL' ? '' : y.toString();
    const data = await cachedQuery(
      `stats:summary:${yearParam}`,
      async () => {
        const res = await supabaseClient
          .rpc('get_stats_summary', { year_param: yearParam })
          .returns<StatsSummary>()
          .single();
        return (res.data ?? null) as StatsSummary | null;
      },
      60_000
    );
    // Ignore a slow answer for a period that is no longer shown
    if (mode !== yearmode || y !== year) return;
    summary = data;
  }

  $effect(() => {
    if (initialSummary !== undefined) {
      summary = initialSummary;
      return;
    }
    summary = null;
    loadSummary(yearmode, year);
  });

  function format(value: number | null | undefined): string {
    if (value === null || value === undefined) return '–';
    return new Intl.NumberFormat($locale ?? 'de', { maximumFractionDigits: 1 }).format(
      Number(value)
    );
  }

  let tiles = $derived([
    {
      icon: faCalendarCheck,
      label: $_('page.stats.totalTrainingSessions'),
      value: summary?.total_training_sessions
    },
    {
      icon: faUsers,
      label: $_('page.stats.uniqueParticipants'),
      value: summary?.total_unique_participants
    },
    {
      icon: faPeopleGroup,
      label: $_('page.stats.avgAttendanceTraining'),
      value: summary?.avg_attendance_per_training
    },
    { icon: faTrophy, label: $_('page.stats.totalEvents'), value: summary?.total_events },
    {
      icon: faMedal,
      label: $_('page.stats.avgAttendanceEvent'),
      value: summary?.avg_attendance_per_event
    }
  ]);
</script>

<section class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
  {#each tiles as tile, i (tile.label)}
    <div
      class="card border border-surface-200-800 p-3 flex items-center gap-3 min-w-0 {i === 0
        ? 'col-span-2 sm:col-span-1'
        : ''}"
    >
      <div class="entity-badge text-primary-600-400"><Fa icon={tile.icon} /></div>
      <div class="min-w-0">
        {#if summary}
          <div class="text-2xl font-bold leading-tight tabular-nums">{format(tile.value)}</div>
        {:else}
          <div class="placeholder animate-pulse h-7 w-12"></div>
        {/if}
        <div class="text-xs leading-tight text-surface-600-400 hyphens-auto break-words">
          {tile.label}
        </div>
      </div>
    </div>
  {/each}
</section>
