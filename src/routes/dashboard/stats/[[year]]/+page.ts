import { cachedQuery } from '#lib/queryCache.ts';
import { rpcRows, supabaseClient } from '#lib/supabase.ts';
import type { PageLoad } from './$types';
import { error as err } from '@sveltejs/kit';
import type { Athletes } from '#lib/models.ts';
import { groupBySection, resolveYearParam } from '#lib/statsUtils.ts';
import { loadCharts } from './charts';

export interface StatsSummary {
  total_training_sessions: number;
  total_unique_participants: number;
  total_events: number;
  avg_attendance_per_training: number | null;
  avg_attendance_per_event: number | null;
}

const STATS_TTL_MS = 60_000;

export const load = (async ({ params }) => {
  const { year, yearmode } = resolveYearParam(params.year);
  const yearParam = yearmode === 'ALL' ? '' : year.toString();

  // Start downloading Carbon Charts as soon as the route begins loading
  // (including on tab hover preload!) instead of waiting for component mount.
  if (typeof window !== 'undefined' && !import.meta.env?.VITEST) {
    void loadCharts();
  }

  // Start the above-the-fold KPI summary alongside `topAthletes` so the top
  // cards render in the very first frame with zero post-mount waterfall.
  const [topAthletes, summary] = await Promise.all([
    cachedQuery(
      `stats:topAthletes:${yearParam}`,
      async () => {
        const { error, data } = await rpcRows<Athletes>('get_top_athletes_by_section', {
          year: yearmode === 'ALL' ? '' : year
        });
        if (error) {
          throw err(404, error.message);
        }
        return groupBySection(data);
      },
      STATS_TTL_MS
    ),
    cachedQuery(
      `stats:summary:${yearParam}`,
      async () => {
        const { data } = await supabaseClient
          .rpc('get_stats_summary', { year_param: yearParam })
          .returns<StatsSummary>()
          .single();
        return (data ?? null) as StatsSummary | null;
      },
      STATS_TTL_MS
    ).catch(() => null)
  ]);

  return {
    yearmode,
    year,
    topAthletes,
    summary
  };
}) satisfies PageLoad;
