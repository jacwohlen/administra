export const ssr = false;
import { redirect } from '@sveltejs/kit';
import { hydrateAssistantConfigured } from '#lib/assistant/client.ts';
import { isModuleEnabled } from '#lib/integrationConfig.ts';
import { hydrateIntegrationConfig, loadIntegrationConfig } from '#lib/integrationConfigLoad.ts';
import {
  canGrade,
  canManageExams,
  canPlanTrainings,
  homePath,
  isAdmin,
  isStaff,
  isWriter
} from '#lib/roles.ts';
import type { LayoutLoad } from './$types';

export const load: LayoutLoad = async ({ data, parent }) => {
  // Hydrate synchronously before awaiting `parent()` so concurrent child page
  // loads (`loadIntegrationConfig()`, `loadAssistantStatus()`) resolve with
  // zero extra browser network round trips.
  hydrateIntegrationConfig(data.integrationConfig);
  hydrateAssistantConfigured(data.assistantConfigured);

  const { session, userProfile, access } = await parent();
  if (!session) {
    redirect(303, '/');
  }
  if (!userProfile || !isStaff(userProfile)) {
    redirect(303, homePath(userProfile, access));
  }

  // Fallback when server data had no catalog (e.g. after invalidateIntegrationConfig()):
  // once per session, before a page renders (never fails: the built-in rules apply).
  await loadIntegrationConfig();

  return {
    session,
    userProfile,
    pendingUsers: data.pendingUsers,
    integrationAlert: data.integrationAlert,
    assistantConfigured: data.assistantConfigured ?? false,
    // Viewers browse read-only; pages hide their add/edit/delete controls
    canWrite: isWriter(userProfile),
    // User management, merging duplicate members
    isAdmin: isAdmin(userProfile),
    // Q-Prüfungen: the TK runs exam days and programs, examiners score
    canManageExams: canManageExams(userProfile),
    canGrade: canGrade(userProfile),
    // Trainingsplanung: the TK plans trainers and topics
    canPlanTrainings: canPlanTrainings(userProfile),
    // Optional modules, switched on the Integrations page; J+S is for
    // trainers and admins only (RLS: is_writer())
    jsEnabled: isWriter(userProfile) && isModuleEnabled('js')
  };
};
