import { supabaseClient } from '#lib/supabase.ts';
import type { BadgeDefinition, GradeDefinition } from '#lib/models.ts';

// Badge and grade definitions are static reference data (they only change
// through migrations), so fetch them once per app session instead of on
// every member page visit. Concurrent callers share one in-flight request, and
// failed fetches are not cached so the next navigation retries.
function cached<T>(table: string): () => Promise<T[]> {
  let cache: T[] | null = null;
  let pending: Promise<T[]> | null = null;
  return () => {
    if (cache) return Promise.resolve(cache);
    if (!pending) {
      pending = (async () => {
        const { data } = await supabaseClient.from(table).select('*');
        if (Array.isArray(data)) {
          cache = data as T[];
          return cache;
        }
        return [];
      })().finally(() => {
        pending = null;
      });
    }
    return pending;
  };
}

export const getBadgeDefinitions = cached<BadgeDefinition>('badge_definitions');
export const getGradeDefinitions = cached<GradeDefinition>('grade_definitions');
