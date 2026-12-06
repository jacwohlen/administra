import type { LayoutLoad } from './$types';
import { error as err } from '@sveltejs/kit';
import type { Training } from '#lib/models.ts';
import { supabaseClient } from '#lib/supabase.ts';

export const load = (async ({ params }) => {
  // Fetch whether this training is in the training plan alongside the training
  // row itself: it depends only on `trainingId`, so switching dates on the
  // check-in page never re-queries `training_plan_trainings`.
  const [{ error, data }, { data: planned }] = await Promise.all([
    supabaseClient
      .from('trainings')
      .select(
        `*, participants (memberId, trialStartDate), mainTrainer:members!trainings_main_trainer_id_fkey (id, firstname, lastname, mobile, email)`
      )
      .eq('id', params.trainingId)
      .single(),
    supabaseClient
      .from('training_plan_trainings')
      .select('training_id')
      .eq('training_id', params.trainingId)
      .maybeSingle()
  ]);

  if (error) {
    throw err(404, error.message);
  }

  return {
    ...(data as Training),
    isPlannedTraining: Boolean(planned)
  };
}) satisfies LayoutLoad;
