import { error as err } from '@sveltejs/kit';
import type { Member } from '#lib/models.ts';
import { cachedQuery } from '#lib/queryCache.ts';
import { getMembersTopBadges } from '#lib/sharedLookups.ts';
import { supabaseClient } from '#lib/supabase.ts';

export async function load({ depends }) {
  // Set a dependency for this route to reload when member data changes
  depends('members:list');

  const [members, topBadges] = await Promise.all([
    cachedQuery(
      'members:list',
      async () => {
        const { error, data } = await supabaseClient
          .from('members')
          .select('id, lastname, firstname, labels, membership_status')
          .is('archivedAt', null)
          .order('lastname', { ascending: true })
          .order('firstname', { ascending: true })
          .returns<Member[]>();
        if (error) throw err(404, error.message);
        return data;
      },
      30_000
    ),
    getMembersTopBadges()
  ]);

  const badgeMap: Record<string, string> = {};
  for (const tb of topBadges) {
    badgeMap[tb.memberId] = tb.emoji;
  }

  return {
    members,
    badgeMap
  };
}
