import type { MedalCounts, MemberSectionGrade, MemberTopBadge } from './models';
import { cachedQuery } from './queryCache';
import { supabaseClient } from './supabase';

const LOOKUP_TTL_MS = 60_000;

/**
 * Club-wide read-only lookup RPCs shared across the members list, training
 * check-in (including week switches), and club directory. Cached for 60s in
 * the browser so switching weeks on Check-in or bouncing between tabs skips
 * re-fetching these 3 RPCs every time.
 */
export function getMembersTopBadges(): Promise<MemberTopBadge[]> {
  return cachedQuery(
    'club:topBadges',
    async () => {
      const { data } = await supabaseClient.rpc('get_members_top_badges');
      return Array.isArray(data) ? (data as MemberTopBadge[]) : [];
    },
    LOOKUP_TTL_MS
  );
}

export function getMembersCurrentGrades(): Promise<MemberSectionGrade[]> {
  return cachedQuery(
    'club:currentGrades',
    async () => {
      const { data } = await supabaseClient.rpc('get_members_current_grades');
      return Array.isArray(data) ? (data as MemberSectionGrade[]) : [];
    },
    LOOKUP_TTL_MS
  );
}

export function getMembersMedalCounts(): Promise<MedalCounts[]> {
  return cachedQuery(
    'club:medalCounts',
    async () => {
      const { data } = await supabaseClient.rpc('get_members_medal_counts');
      return Array.isArray(data) ? (data as MedalCounts[]) : [];
    },
    LOOKUP_TTL_MS
  );
}
