<script lang="ts">
  import type { RecentAchievement } from '#lib/models.ts';
  import { badgeKey, badgeSuffix } from '#lib/badgeUtils.ts';
  import { hoverTip, isPinned, leaveTip, tapTip } from '#lib/badgeTip.svelte.ts';
  import BadgeTile from './BadgeTile.svelte';
  import BadgeTooltip from './BadgeTooltip.svelte';
  import { displayConfig } from '#lib/appSettings.ts';
  import { loadRecentAchievements } from '../../routes/dashboard/dayOverview';
  import { _ } from 'svelte-i18n';
  import dayjs from 'dayjs';
  import relativeTime from 'dayjs/plugin/relativeTime';

  dayjs.extend(relativeTime);

  let { initial }: { initial?: RecentAchievement[] } = $props();

  let achievements: RecentAchievement[] = $state(initial ?? []);
  let loading = $state(initial === undefined);

  $effect(() => {
    if (initial !== undefined) {
      achievements = initial;
      loading = false;
      return;
    }
    let active = true;
    loadRecentAchievements(displayConfig.recentAchievementsLimit).then((rows) => {
      if (!active) return;
      achievements = rows;
      loading = false;
    });
    return () => {
      active = false;
    };
  });
</script>

<h3 class="mb-3">{$_('badges.recentAchievements.title')}</h3>
{#if loading}
  <p class="text-surface-600-400">{$_('page.stats.loading')}</p>
{:else if achievements.length === 0}
  <p class="text-surface-600-400">{$_('badges.recentAchievements.noAchievements')}</p>
{:else}
  <ul class="flex flex-col">
    {#each achievements as a (a.memberId + ':' + badgeKey(a))}
      {@const key = a.memberId + ':' + badgeKey(a)}
      <li class="achievement-row">
        <button
          type="button"
          class="badge-btn"
          data-badge-tip
          aria-label={$_('badges.' + a.badgeId + '.description')}
          onmouseenter={(e) => hoverTip(e.currentTarget, key, a.badgeId)}
          onmouseleave={leaveTip}
          onclick={(e) => tapTip(e.currentTarget, key, a.badgeId)}
        >
          <BadgeTile emoji={a.emoji} size="sm" pinned={isPinned(key)} />
        </button>
        <span class="flex-1 min-w-0 truncate">
          <a href="/dashboard/members/{a.memberId}" class="font-bold hover:underline">
            {a.firstname}
            {a.lastname}</a
          >
          <span class="text-surface-600-400">
            · {$_('badges.' + a.badgeId + '.name')}
            {badgeSuffix(a)}
          </span>
        </span>
        <time
          class="text-xs text-surface-600-400 flex-none"
          datetime={a.earnedAt}
          title={dayjs(a.earnedAt).format('DD.MM.YYYY HH:mm')}
        >
          {dayjs(a.earnedAt).fromNow(true)}
        </time>
      </li>
    {/each}
  </ul>
{/if}

<BadgeTooltip />

<style>
  .achievement-row {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding-block: 0.3rem;
    font-size: 0.925rem;
  }
  .badge-btn {
    flex: none;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
    border-radius: 9999px;
    -webkit-tap-highlight-color: transparent;
  }
  .badge-btn:focus-visible {
    outline: 2px solid var(--color-primary-500);
    outline-offset: 2px;
  }
</style>
