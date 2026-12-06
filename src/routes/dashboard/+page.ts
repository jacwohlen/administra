import dayjs from 'dayjs';
import { displayConfig, loadAppSettings } from '#lib/appSettings.ts';
import utils from '#lib/utils.ts';
import { loadDayOverview, loadRecentAchievements } from './dayOverview';
import type { PageLoad } from './$types';

// Today's trainings, events, and recent achievements, asked while the layouts
// still load (no post-mount waterfall, docs/PERFORMANCE.md). `loadAppSettings()`
// resolves immediately on normal loads because `+layout.server.ts` hydrates it.
export const load: PageLoad = async () => {
  const date = utils.getMostRecentDateByWeekday(dayjs().day());
  const [day, recentAchievements] = await Promise.all([
    loadDayOverview(date),
    loadAppSettings().then(() => loadRecentAchievements(displayConfig.recentAchievementsLimit))
  ]);
  return { date: date.format('YYYY-MM-DD'), day, recentAchievements };
};
