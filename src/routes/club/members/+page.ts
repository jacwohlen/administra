import type { DirectoryMember, MemberSectionGrade } from '#lib/models.ts';
import { cachedQuery } from '#lib/queryCache.ts';
import { getMembersCurrentGrades, getMembersTopBadges } from '#lib/sharedLookups.ts';
import { supabaseClient } from '#lib/supabase.ts';
import { highestGrade } from '#lib/gradeUtils.ts';
import type { PageLoad } from './$types';

export const load: PageLoad = async () => {
  const [members, grades, topBadges] = await Promise.all([
    cachedQuery(
      'club:directory',
      async () => {
        const { data } = await supabaseClient.rpc('get_member_directory');
        return (data ?? []) as DirectoryMember[];
      },
      30_000
    ),
    getMembersCurrentGrades(),
    getMembersTopBadges()
  ]);

  const gradesByMember = new Map<number, MemberSectionGrade[]>();
  for (const g of grades) {
    const list = gradesByMember.get(g.memberId) ?? [];
    list.push(g);
    gradesByMember.set(g.memberId, list);
  }
  const topGrade = new Map<number, MemberSectionGrade>();
  for (const [memberId, list] of gradesByMember) {
    const top = highestGrade(list);
    if (top) topGrade.set(memberId, top);
  }

  const badge = new Map<number, string>();
  for (const b of topBadges) badge.set(b.memberId, b.emoji);

  return {
    members: members.map((m) => ({
      ...m,
      topGrade: topGrade.get(m.id) ?? null,
      topBadge: badge.get(m.id) ?? null
    }))
  };
};
