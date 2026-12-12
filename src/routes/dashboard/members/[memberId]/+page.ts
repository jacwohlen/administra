import type { PageLoad } from './$types';
import { error as err } from '@sveltejs/kit';
import dayjs from 'dayjs';
import type {
  Member,
  Badge,
  BadgeProgress,
  CoachDay,
  Log,
  MemberCurrentGrade,
  MemberGrade,
  MemberMedal,
  PastEvent
} from '#lib/models.ts';
import { activityStart } from '#lib/activityUtils.ts';
import { endsOnOrAfter, type AttendedEvent } from '#lib/eventUtils.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { getBadgeDefinitions, getGradeDefinitions } from '#lib/referenceData.ts';

export const load = (async ({ params, depends }) => {
  // Register a dependency on this key, so we can invalidate it after edits
  depends(`app:member:${params.memberId}`);
  const memberId = parseInt(params.memberId);
  const year = new Date().getFullYear();
  const yearFrom = `${year}-01-01`;
  const yearTo = `${year}-12-31`;

  // Start the below-the-fold attendance queries right away alongside the hero
  // data, without awaiting them here so they never delay page render while
  // eliminating the post-mount 2-stage waterfall.
  const activityDates: Promise<string[]> = Promise.resolve(
    supabaseClient
      .from('logs')
      .select('date')
      .eq('memberId', memberId)
      .gte('date', activityStart(dayjs(), 53).format('YYYY-MM-DD'))
  )
    .then(({ data }) => ((data ?? []) as { date: string }[]).map((l) => l.date))
    .catch(() => []);

  const yearLogs: Promise<Log[]> = Promise.resolve(
    supabaseClient
      .from('logs')
      .select('date, trainingId ( id, title, section, weekday ), trainerRole')
      .eq('memberId', memberId)
      .gte('date', yearFrom)
      .lte('date', yearTo)
      .order('date', { ascending: false })
      .returns<Log[]>()
  ).then(({ data, error }) => {
    if (error) throw err(404, error.message);
    return data ?? [];
  });

  const yearEvents: Promise<AttendedEvent[]> = Promise.resolve(
    supabaseClient
      .from('event_logs')
      .select('isCoach, coachDay, events:eventId!inner ( id, title, section, date, date_to )')
      .eq('memberId', memberId)
      .lte('events.date', yearTo)
      .or(endsOnOrAfter(yearFrom), { referencedTable: 'events' })
      .returns<{ isCoach: boolean; coachDay: CoachDay; events: AttendedEvent['event'] }[]>()
  ).then(({ data, error }) => {
    if (error) throw err(404, error.message);
    return (data ?? []).map((row) => ({
      isCoach: row.isCoach,
      coachDay: row.coachDay,
      event: row.events
    }));
  });

  // Suppress unhandled rejections if the user navigates away before streamed
  // promises settle or if memberResult throws 404 below.
  activityDates.catch(() => {});
  yearLogs.catch(() => {});
  yearEvents.catch(() => {});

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
    managedBy: list<{ connection: string }>(linkResult)[0]?.connection ?? null,
    activityDates,
    yearLogs,
    yearEvents
  };
}) satisfies PageLoad;
