import type { PageLoad } from './$types';
import { supabaseClient } from '#lib/supabase.ts';

export interface LogSummary {
  trainingId: number;
  date: string;
  count: number;
  totalTrainerCount: number;
  hasLessonPlan: boolean;
}

// Start the session log summary alongside `[trainingId]/+layout.ts` instead of
// waiting for `LogList.svelte` to mount (eliminates a 2-stage waterfall).
export const load: PageLoad = async ({ params }) => {
  const { error, data } = await supabaseClient
    .from('view_logs_summary')
    .select('trainingId, date, count, totalTrainerCount, hasLessonPlan')
    .eq('trainingId', params.trainingId)
    .order('date', { ascending: false })
    .returns<LogSummary[]>();

  return {
    logSummaries: error ? null : (data ?? [])
  };
};
