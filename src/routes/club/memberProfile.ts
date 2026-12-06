import type {
  Badge,
  BadgeProgress,
  DirectoryMember,
  MemberAchievements,
  MemberCurrentGrade,
  MemberGrade,
  MemberMedal,
  PrivateDetails
} from '#lib/models.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { getBadgeDefinitions, getGradeDefinitions } from '#lib/referenceData.ts';

export interface MemberProfileData extends MemberAchievements {
  member: DirectoryMember;
  /** 128px thumbnail immediately; ClubProfile upgrades to the 512px Storage image after render */
  photo: string | null;
  details: PrivateDetails | null;
}

/** The signed-in account's own members (a parent may have several). */
export async function loadMyMembers(): Promise<DirectoryMember[]> {
  const { data } = await supabaseClient.rpc('get_member_directory').eq('isMine', true);
  return (data ?? []) as DirectoryMember[];
}

async function loadDetails(memberId: number): Promise<PrivateDetails | null> {
  const { data } = await supabaseClient
    .from('members')
    .select('birthday, mobile, email')
    .eq('id', memberId)
    .maybeSingle<PrivateDetails>();
  return data;
}

/**
 * Everything the club area shows about one member. Returns null when the
 * member is not in the directory (inactive, trial candidate or unknown id).
 * Pass the directory row when the caller already has it (the account's own
 * members): that saves asking the directory for it a second time.
 *
 * When called with a numeric id (`/club/members/[memberId]`), all
 * memberId-scoped queries run in parallel with `get_member_directory` so there
 * is no two-stage waterfall, and the 512px Storage photo upgrades
 * asynchronously in `ClubProfile.svelte`.
 */
export async function loadMemberProfile(
  memberOrId: number | DirectoryMember
): Promise<MemberProfileData | null> {
  const memberId = typeof memberOrId === 'number' ? memberOrId : memberOrId.id;
  const knownMember = typeof memberOrId === 'number' ? null : memberOrId;

  const memberPromise: Promise<DirectoryMember | null> = knownMember
    ? Promise.resolve(knownMember)
    : Promise.resolve(
        supabaseClient.rpc('get_member_directory').eq('id', memberId).maybeSingle<DirectoryMember>()
      ).then(({ data }) => data ?? null);

  // Own-only queries (`details`, `badgeProgress`): start right away when we
  // already know `isMine`, otherwise run once the directory row confirms it.
  const detailsPromise = knownMember
    ? knownMember.isMine
      ? loadDetails(memberId)
      : Promise.resolve(null)
    : memberPromise.then((m) => (m?.isMine ? loadDetails(memberId) : null));

  const progressPromise = knownMember
    ? knownMember.isMine
      ? supabaseClient.rpc('get_member_badge_progress', { p_member_id: memberId })
      : Promise.resolve(null)
    : memberPromise.then((m) =>
        m?.isMine
          ? supabaseClient.rpc('get_member_badge_progress', { p_member_id: memberId })
          : null
      );

  const [
    member,
    details,
    badgeResult,
    progressResult,
    badgeDefinitions,
    currentGradeResult,
    gradeHistoryResult,
    medalResult,
    gradeDefinitions
  ] = await Promise.all([
    memberPromise,
    detailsPromise,
    supabaseClient.rpc('get_member_badges', { p_member_id: memberId }),
    progressPromise,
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
    getGradeDefinitions()
  ]);

  if (!member) return null;

  const list = <T>(result: { data: unknown }): T[] =>
    (Array.isArray(result.data) ? result.data : []) as T[];

  return {
    member,
    photo: member.img ?? null,
    details,
    badges: list<Badge>(badgeResult),
    badgeProgress: progressResult ? list<BadgeProgress>(progressResult) : null,
    badgeDefinitions,
    currentGrades: list<MemberCurrentGrade>(currentGradeResult),
    gradeHistory: list<MemberGrade>(gradeHistoryResult),
    medals: list<MemberMedal>(medalResult),
    gradeDefinitions
  };
}
