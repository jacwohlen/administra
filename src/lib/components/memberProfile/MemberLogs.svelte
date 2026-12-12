<script lang="ts">
  import { error as err } from '@sveltejs/kit';
  import Fa from 'svelte-fa';
  import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
  import { supabaseClient } from '#lib/supabase.ts';
  import { _ } from 'svelte-i18n';
  import type { CoachDay, Log } from '#lib/models.ts';
  import { coachingDayCounts, endsOnOrAfter, type AttendedEvent } from '#lib/eventUtils.ts';
  import AttendanceGraph from './AttendanceGraph.svelte';
  import AttendanceLog from './AttendanceLog.svelte';
  import AttendanceSummary from './AttendanceSummary.svelte';
  import EventLog from './EventLog.svelte';

  let {
    memberId,
    linkToTraining = true,
    initialLogs = null,
    initialEvents = null
  }: {
    memberId: string;
    linkToTraining?: boolean;
    initialLogs?: Promise<Log[]> | null;
    initialEvents?: Promise<AttendedEvent[]> | null;
  } = $props();

  let year = $state(new Date().getFullYear());
  // Reuse the streamed promises started in `+page.ts` for the initial year
  // (no post-mount waterfall); switching years fetches that year on demand.
  // svelte-ignore state_referenced_locally
  let l: Promise<Log[]> = $state(initialLogs ?? getLogs());
  // svelte-ignore state_referenced_locally
  let events: Promise<AttendedEvent[]> = $state(initialEvents ?? getEvents());

  async function getLogs() {
    // Fetch logs
    const { error, data } = await supabaseClient
      .from('logs')
      .select('date, trainingId ( id, title, section, weekday ), trainerRole')
      .eq('memberId', memberId)
      .gte('date', year + '-01-01')
      .lte('date', year + '-12-31')
      .order('date', { ascending: false })
      .returns<Log[]>();

    if (error) {
      throw err(404, error.message);
    }

    return data;
  }

  /** Events attended in the year, as participant or coach (a coach's days count full or half) */
  async function getEvents(): Promise<AttendedEvent[]> {
    const from = year + '-01-01';
    const to = year + '-12-31';
    const { error, data } = await supabaseClient
      .from('event_logs')
      .select('isCoach, coachDay, events:eventId!inner ( id, title, section, date, date_to )')
      .eq('memberId', memberId)
      .lte('events.date', to)
      .or(endsOnOrAfter(from), { referencedTable: 'events' })
      .returns<{ isCoach: boolean; coachDay: CoachDay; events: AttendedEvent['event'] }[]>();

    if (error) {
      throw err(404, error.message);
    }

    return data.map((row) => ({
      isCoach: row.isCoach,
      coachDay: row.coachDay,
      event: row.events
    }));
  }

  function load() {
    l = getLogs();
    events = getEvents();
  }

  async function previousYear() {
    year = year - 1;
    load();
  }

  async function nextYear() {
    year = year + 1;
    load();
  }

  function yearStats(logs: Log[], entries: AttendedEvent[]) {
    const asMainTrainer = logs.filter((log) => log.trainerRole === 'main_trainer').length;
    const asAssistant = logs.filter((log) => log.trainerRole === 'assistant').length;
    const days = coachingDayCounts(
      entries.filter((e) => e.isCoach),
      year + '-01-01',
      year + '-12-31'
    );
    return [
      {
        label: 'page.members.attendance.attended',
        value: logs.length - asMainTrainer - asAssistant
      },
      { label: 'page.members.attendance.asMainTrainer', value: asMainTrainer },
      { label: 'page.members.attendance.asAssistant', value: asAssistant },
      { label: 'page.members.attendance.total', value: logs.length },
      { label: 'page.members.attendance.coachFullDays', value: days.full },
      { label: 'page.members.attendance.coachHalfDays', value: days.half }
    ];
  }
</script>

<section class="card border border-surface-200-800 p-4 space-y-4">
  <div class="flex items-center justify-between gap-2">
    <h3 class="mb-0!">{$_('page.members.attendance.title')}</h3>
    <div class="flex items-center gap-1">
      <button
        class="btn btn-icon preset-tonal-surface"
        onclick={previousYear}
        title={$_('page.members.attendance.previousYear')}
        aria-label={$_('page.members.attendance.previousYear')}
      >
        <Fa icon={faChevronLeft} />
      </button>
      <span class="w-14 text-center font-semibold tabular-nums">{year}</span>
      <button
        class="btn btn-icon preset-tonal-surface"
        onclick={nextYear}
        title={$_('page.members.attendance.nextYear')}
        aria-label={$_('page.members.attendance.nextYear')}
      >
        <Fa icon={faChevronRight} />
      </button>
    </div>
  </div>

  <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
    {#await Promise.all([l, events])}
      {#each [0, 1, 2, 3, 4, 5] as i (i)}
        <div class="placeholder h-16 animate-pulse"></div>
      {/each}
    {:then [logs, entries]}
      {#each yearStats(logs, entries) as stat (stat.label)}
        <div class="rounded-container bg-surface-100-900 p-3 text-center">
          <div class="text-2xl font-bold tabular-nums">{stat.value}</div>
          <div class="text-xs text-surface-600-400">{$_(stat.label)}</div>
        </div>
      {/each}
    {:catch}
      <!-- errors are shown by the sections below -->
    {/await}
  </div>

  <AttendanceGraph logs={l} {year} />
</section>
<section class="card border border-surface-200-800 p-4">
  <AttendanceSummary logs={l} />
</section>
<section class="card border border-surface-200-800 p-4">
  <AttendanceLog logs={l} {linkToTraining} />
</section>
<section class="card border border-surface-200-800 p-4">
  <EventLog {events} {year} linkToEvent={linkToTraining} />
</section>
