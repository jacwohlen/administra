import type { Dayjs } from 'dayjs';
import type { Event, RecentAchievement, Training } from '#lib/models.ts';
import { cachedQuery } from '#lib/queryCache.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { compareTrainings } from '#lib/trainingUtils.ts';
import { endsOnOrAfter } from '#lib/eventUtils.ts';

export interface DayOverview {
  trainings: Training[];
  events: Event[];
}

/**
 * The dashboard's day: the trainings on its weekday and the events on the
 * day, one-day events of that day and multi-day events under way (first day
 * on or before it, last day on or after it), all-day ones (no time) first.
 * Cached for 30s per date so switching days back and forth is instant.
 * A failed query shows nothing, as before.
 */
export function loadDayOverview(date: Dayjs): Promise<DayOverview> {
  const day = date.format('YYYY-MM-DD');
  const weekday = date.locale('en').format('dddd');
  return cachedQuery(
    `dashboard:day:${day}`,
    async () => {
      const [trainings, events] = await Promise.all([
        supabaseClient
          .from('trainings')
          .select(`id, title, dateFrom, dateTo, weekday, section`)
          .eq('weekday', weekday)
          .returns<Training[]>(),
        supabaseClient
          .from('events')
          .select('*')
          .lte('date', day)
          .or(endsOnOrAfter(day))
          .order('timeFrom', { ascending: true, nullsFirst: true })
          .order('date', { ascending: true })
          .returns<Event[]>()
      ]);
      return {
        trainings: [...(trainings.data ?? [])].sort(compareTrainings),
        events: events.data ?? []
      };
    },
    30_000
  );
}

/**
 * Recent badge achievements for the dashboard, started in `+page.ts` alongside
 * `loadDayOverview()` instead of waiting for `RecentAchievements.svelte` to
 * mount. Cached for 30s so returning to Today is instant.
 */
export function loadRecentAchievements(limit: number): Promise<RecentAchievement[]> {
  return cachedQuery(
    `dashboard:achievements:${limit}`,
    async () => {
      const { data, error } = await supabaseClient.rpc('get_recent_achievements', {
        p_limit: limit
      });
      return !error && Array.isArray(data) ? (data as RecentAchievement[]) : [];
    },
    30_000
  );
}
