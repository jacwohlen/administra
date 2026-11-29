<script lang="ts">
  import type { Snippet } from 'svelte';
  import { _ } from 'svelte-i18n';
  import { supabaseClient } from '#lib/supabase.ts';
  import StatsSection from './StatsSection.svelte';
  import TopList from './TopList.svelte';
  import type { Rankings } from './rankings';

  /** One ranking (athletes, trainers, ...) as a card with a podium per section. */
  let {
    title,
    category,
    period,
    rankings,
    emptyText,
    actions
  }: {
    title: string;
    category: string;
    /** Year or 'ALL', as used in the detail page URL */
    period: string;
    rankings: Promise<Rankings> | Rankings;
    emptyText?: string;
    actions?: Snippet;
  } = $props();

  let images: Record<number, string | null> = $state({});

  // Batch podium avatars across all sections in one query instead of N queries
  // per TopList card.
  $effect(() => {
    let active = true;
    const current = rankings;
    Promise.resolve(current)
      .then((sections) => {
        if (!active) return;
        const ids = [
          ...new Set(
            Object.values(sections).flatMap((entries) => entries.slice(0, 3).map((e) => e.memberId))
          )
        ];
        if (ids.length === 0) {
          images = {};
          return;
        }
        return supabaseClient
          .from('members')
          .select('id, img')
          .in('id', ids)
          .then(({ data }) => {
            if (!active) return;
            images = Object.fromEntries(
              ((data ?? []) as { id: number; img: string | null }[]).map((m) => [m.id, m.img])
            );
          });
      })
      .catch(() => {
        // Ranking load errors are handled by the {#await} block below
      });
    return () => {
      active = false;
    };
  });
</script>

<StatsSection {title} {actions}>
  {#await rankings}
    <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div class="placeholder animate-pulse h-64"></div>
      <div class="placeholder animate-pulse h-64 hidden md:block"></div>
    </div>
  {:then sections}
    {#if Object.keys(sections).length > 0}
      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {#each Object.entries(sections) as [section, entries] (section)}
          <TopList
            {section}
            {entries}
            {images}
            href="/dashboard/stats/{period}/top/{category}/{encodeURIComponent(section)}"
          />
        {/each}
      </div>
    {:else}
      <p class="empty-state">{emptyText ?? $_('page.stats.no_data')}</p>
    {/if}
  {:catch}
    <p class="text-sm text-error-600-400">{$_('page.stats.loadError')}</p>
  {/await}
</StatsSection>
