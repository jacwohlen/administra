import type { PageLoad } from './$types';
import { error as err } from '@sveltejs/kit';
import type {
  Member,
  Badge,
  BadgeProgress,
  MemberCurrentGrade,
  MemberGrade,
  MemberMedal,
  PastEvent
} from '#lib/models.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { getBadgeDefinitions, getGradeDefinitions } from '#lib/referenceData.ts';

export const load = (async ({ params, depends }) => {
  // Register a dependency on this key, so we can invalidate it after edits
  depends(`app:member:${params.memberId}`);
  const memberId = parseInt(params.memberId);

  // Start all memberId-scoped queries in parallel with the member row itself
  // (no two-stage waterfall). The 512px Storage photo upgrades asynchronously
  // in +page.svelte so the 128px thumbnail renders immediately, and past events
  // for adding a medal load lazily when the modal opens.
  const [
    memberResult,
    badgeResult,
    progressResult,
    badgeDefinitions,
    currentGradeResult,
    gradeHistoryResult,
    medalResult,
    gradeDefinitions,
    linkResult
  ] = await Promise.all([
    supabaseClient.from('members').select().eq('id', params.memberId).single<Member>(),
    supabaseClient.rpc('get_member_badges', { p_member_id: memberId }),
    supabaseClient.rpc('get_member_badge_progress', { p_member_id: memberId }),
    getBadgeDefinitions(),
    supabaseClient.rpc('get_member_current_grades', { p_member_id: memberId }),
    supabaseClient
      .from('member_grades')
      .select('*')
      .eq('memberId', memberId)
      .order('examDate', { ascending: false }),
    supabaseClient
      .from('member_medals')
      .select('*')
      .eq('memberId', memberId)
      .order('date', { ascending: false }),
    getGradeDefinitions(),
    // The provider a member comes from owns name, birthday, contact and groups,
    // as long as it still has the member (no gone_at)
    supabaseClient
      .from('member_links')
      .select('connection')
      .eq('member_id', memberId)
      .is('gone_at', null)
      .limit(1)
      .returns<{ connection: string }[]>()
  ]);

  if (memberResult.error || !memberResult.data) {
    throw err(404, memberResult.error?.message ?? 'Not found');
  }
  const member = memberResult.data;

  const list = <T>(result: { data: unknown }): T[] =>
    (Array.isArray(result.data) ? result.data : []) as T[];

  return {
    ...member,
    badges: list<Badge>(badgeResult),
    badgeProgress: list<BadgeProgress>(progressResult),
    badgeDefinitions,
    currentGrades: list<MemberCurrentGrade>(currentGradeResult),
    gradeHistory: list<MemberGrade>(gradeHistoryResult),
    medals: list<MemberMedal>(medalResult),
    gradeDefinitions,
    pastEvents: [] as PastEvent[],
    managedBy: list<{ connection: string }>(linkResult)[0]?.connection ?? null
  };
}) satisfies PageLoad;
