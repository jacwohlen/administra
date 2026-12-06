import { supabaseClient } from '#lib/supabase.ts';
import dayjs from 'dayjs';
import type { PlanTraining } from '#lib/trainingPlanUtils.ts';
import { canBeTrainer, hasTrainerLabel } from '#lib/memberStatus.ts';
import { loadIntegrationConfig } from '#lib/integrationConfigLoad.ts';
import type { MembershipStatus } from '#lib/models.ts';

export interface PlanMember {
  id: number;
  firstname: string;
  lastname: string;
  /**
   * In a trainer group (role 'trainer' in the integration catalog, Webling's
   * Erwachsenentrainer), led one of the planned trainings in the last year,
   * or is planned to: offered first
   */
  trainer: boolean;
}

interface RawPlanMember {
  id: number;
  firstname: string;
  lastname: string;
  labels: string[] | null;
  membership_status: MembershipStatus | null;
}

interface RawTrainerLog {
  memberId: number | null;
  trainingId?: number | null;
}

export interface PrefetchedPlanMemberInputs {
  members: PromiseLike<{ data: RawPlanMember[] | null; error: unknown }>;
  logs: PromiseLike<{ data: RawTrainerLog[] | null; error: unknown }>;
  config: Promise<void>;
}

/**
 * Starts the `members` and recent `main_trainer` `logs` queries right away
 * alongside the rest of a page's Stage 1 queries, eliminating the two-stage
 * waterfall on `/dashboard/training-plan` and its settings page.
 */
export function prefetchPlanMemberInputs(): PrefetchedPlanMemberInputs {
  return {
    members: supabaseClient
      .from('members')
      .select('id, firstname, lastname, labels, membership_status')
      .is('archivedAt', null)
      .order('lastname')
      .order('firstname')
      .returns<RawPlanMember[]>(),
    logs: supabaseClient
      .from('logs')
      .select('memberId, trainingId')
      .eq('trainerRole', 'main_trainer')
      .gte('date', dayjs().subtract(1, 'year').format('YYYY-MM-DD'))
      .returns<RawTrainerLog[]>(),
    config: loadIntegrationConfig()
  };
}

/**
 * The members a training can be planned for (active and passive members,
 * nobody archived), trainers of the planned trainings first
 */
export async function loadPlanMembers(
  trainings: PlanTraining[],
  plannedIds: number[] = [],
  prefetched?: PrefetchedPlanMemberInputs
): Promise<PlanMember[]> {
  const [members, logs] = prefetched
    ? await Promise.all([prefetched.members, prefetched.logs, prefetched.config])
    : await Promise.all([
        supabaseClient
          .from('members')
          .select('id, firstname, lastname, labels, membership_status')
          .is('archivedAt', null)
          .order('lastname')
          .order('firstname')
          .returns<RawPlanMember[]>(),
        trainings.length > 0
          ? supabaseClient
              .from('logs')
              .select('memberId, trainingId')
              .in(
                'trainingId',
                trainings.map((t) => t.id)
              )
              .eq('trainerRole', 'main_trainer')
              .gte('date', dayjs().subtract(1, 'year').format('YYYY-MM-DD'))
              .returns<RawTrainerLog[]>()
          : Promise.resolve({ data: [], error: null }),
        // The trainer groups: this load does not wait for the dashboard layout,
        // which loads them too (one request for both)
        loadIntegrationConfig()
      ]);
  if (members.error) throw members.error;
  if (logs.error) throw logs.error;

  const trainingIdSet = new Set(trainings.map((t) => Number(t.id)));
  const trainerIds = new Set<number>(plannedIds);
  for (const t of trainings) if (t.mainTrainerId) trainerIds.add(t.mainTrainerId);
  for (const l of logs.data ?? []) {
    if (l.memberId && (l.trainingId == null || trainingIdSet.has(Number(l.trainingId)))) {
      trainerIds.add(l.memberId);
    }
  }
  // The provider's trainer groups mark trainers too
  for (const m of members.data ?? []) {
    if (hasTrainerLabel(m.labels)) trainerIds.add(m.id);
  }

  // Who is already planned or the default trainer stays selectable; everybody
  // else only while an active or passive member
  const keep = new Set<number>(plannedIds);
  for (const t of trainings) if (t.mainTrainerId) keep.add(t.mainTrainerId);

  return (members.data ?? [])
    .filter((m) => keep.has(m.id) || canBeTrainer(m.membership_status))
    .map((m) => ({
      id: m.id,
      firstname: m.firstname,
      lastname: m.lastname,
      trainer: trainerIds.has(m.id)
    }));
}
