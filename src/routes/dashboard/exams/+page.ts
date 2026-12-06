import { cachedQuery } from '#lib/queryCache.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { error as err } from '@sveltejs/kit';
import type { Exam, ExamCandidate } from '#lib/models.ts';
import type { PageLoad } from './$types';

export type ExamListEntry = Exam & {
  candidates: Pick<ExamCandidate, 'status' | 'started_at' | 'result'>[];
};

export const load: PageLoad = async () => {
  const exams = await cachedQuery(
    'exams:list',
    async () => {
      const { data, error } = await supabaseClient
        .from('exams')
        .select('*, candidates:exam_candidates(status, started_at, result)')
        .order('date', { ascending: false })
        .returns<ExamListEntry[]>();
      if (error) {
        throw err(500, error.message);
      }
      return data ?? [];
    },
    30_000
  );
  return { exams };
};
