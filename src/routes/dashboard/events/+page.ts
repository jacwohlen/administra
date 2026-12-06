import { cachedQuery } from '#lib/queryCache.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { error as err } from '@sveltejs/kit';
import type { Event } from '#lib/models.ts';
import { fetchAllRows } from '#lib/assistant/attendance.ts';

export async function load() {
  const events = await cachedQuery(
    'events:list',
    async () => {
      try {
        // Page by page: PostgREST returns at most 1000 rows, the oldest first
        return await fetchAllRows<Event>((from, to) =>
          supabaseClient
            .from('events')
            .select('*')
            .order('date', { ascending: true })
            .order('id', { ascending: true })
            .range(from, to)
        );
      } catch (error) {
        throw err(404, (error as { message?: string } | null)?.message ?? 'Events not loaded');
      }
    },
    30_000
  );

  return {
    events
  };
}
