import type { PageLoad } from './$types';
import { error as err } from '@sveltejs/kit';
import { supabaseClient } from '#lib/supabase.ts';
import type { TrialEmail, TrialMember, Training, TrainingActivity } from '#lib/models.ts';

export const load = (async ({ depends }) => {
  depends('probetraining:list');

  const [
    { data: trialMembers, error: trialErr },
    { data: trainings, error: trainingsErr },
    { data: trainingActivity, error: activityErr }
  ] = await Promise.all([
    supabaseClient
      .from('view_trial_members')
      .select('*')
      .order('trialRegisteredAt', { ascending: false, nullsFirst: false })
      .order('lastname', { ascending: true })
      .returns<TrialMember[]>(),
    supabaseClient
      .from('trainings')
      .select(
        '*, mainTrainer:members!trainings_main_trainer_id_fkey(id, firstname, lastname, mobile, email)'
      )
      .returns<Training[]>(),
    supabaseClient.from('view_training_activity').select('*').returns<TrainingActivity[]>()
  ]);

  if (trialErr) throw err(404, trialErr.message);
  if (trainingsErr) throw err(404, trainingsErr.message);
  if (activityErr) throw err(404, activityErr.message);

  const memberIds = (trialMembers ?? []).map((m) => m.id);
  let assignments: { memberId: number; trainingId: number; trialStartDate: string | null }[] = [];
  let emails: TrialEmail[] = [];
  if (memberIds.length) {
    const [{ data: participantRows, error: partErr }, { data: emailRows, error: emailErr }] =
      await Promise.all([
        supabaseClient
          .from('participants')
          .select('memberId, trainingId, trialStartDate')
          .in('memberId', memberIds),
        supabaseClient
          .from('trial_emails')
          .select('id, member_id, kind, to_email, subject, status, error, created_at, sent_at')
          .in('member_id', memberIds)
          .order('created_at', { ascending: true })
          .returns<TrialEmail[]>()
      ]);
    if (partErr) throw err(404, partErr.message);
    if (emailErr) throw err(404, emailErr.message);
    assignments = participantRows ?? [];
    emails = emailRows ?? [];
  }

  return {
    trialMembers: trialMembers ?? [],
    trainings: trainings ?? [],
    trainingActivity: trainingActivity ?? [],
    assignments,
    emails
  };
}) satisfies PageLoad;
