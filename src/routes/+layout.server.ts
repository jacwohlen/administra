import type { LayoutServerLoad } from './$types';
import type { AppSettingRow } from '#lib/appSettings.ts';
import type { MyAccess, UserProfile } from '#lib/models.ts';
import { followsMembership } from '#lib/roles.ts';

export const load: LayoutServerLoad = async ({ locals: { safeGetSession, supabase } }) => {
  // Settings are public and read on every cold visit: start them alongside
  // session verification so they arrive embedded in the initial HTML instead
  // of costing a browser round trip + CORS preflight after JS boots.
  const settingsPromise = Promise.resolve(supabase.from('app_settings').select('key, value')).catch(
    () => ({ data: null, error: true })
  );

  const { session, user } = await safeGetSession();

  let access: MyAccess | null = null;
  const [profileRes, settingsRes] = await Promise.all([
    user
      ? supabase.from('user_profiles').select('*').eq('user_id', user.id).maybeSingle()
      : Promise.resolve({ data: null }),
    settingsPromise
  ]);
  const userProfile = (profileRes?.data as UserProfile | null) ?? null;

  const appSettings: AppSettingRow[] | null =
    !settingsRes?.error && Array.isArray(settingsRes?.data)
      ? (settingsRes.data as AppSettingRow[])
      : null;

  // A member account may use Azumus only while a member record counts,
  // which the nightly Webling sync can change at any time: ask whenever this
  // load runs (page load, refreshAll, the hourly token refresh). Staff get
  // in by their role and skip the call. On an error access stays null and
  // routing goes by the status alone; the database still refuses every query.
  if (userProfile && followsMembership(userProfile)) {
    const { data, error } = await supabase.rpc('my_access').maybeSingle<MyAccess>();
    access = error ? null : (data ?? null);
  }

  return {
    session,
    userProfile,
    access,
    appSettings
  };
};
