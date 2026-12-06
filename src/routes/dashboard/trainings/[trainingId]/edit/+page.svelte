<script lang="ts">
  import type { PageData } from './$types';
  import { supabaseClient } from '#lib/supabase.ts';
  import { invalidateQueryCache } from '#lib/queryCache.ts';
  import { goto, refreshAll } from '$app/navigation';
  import { _ } from 'svelte-i18n';
  import Fa from 'svelte-fa';
  import { faSave, faArrowLeft } from '@fortawesome/free-solid-svg-icons';
  import { clubConfig } from '#lib/clubConfig.ts';

  let { data }: { data: PageData } = $props();

  let title = $state(data.title);
  let weekday = $state(data.weekday);
  let dateFrom = $state(data.dateFrom);
  let dateTo = $state(data.dateTo || '');
  let section = $state(data.section);
  let ageFrom = $state<number | null>(data.ageFrom ?? null);
  let ageTo = $state<number | null>(data.ageTo ?? null);
  let mainTrainerId = $state<number | null>(data.mainTrainerId ?? null);
  let loading = $state(false);
  let error = $state('');

  const sections = clubConfig.sections;
  // Only the TK sets the main trainer (trigger trainings_guard_main_trainer);
  // everyone else sees it read-only and the form leaves it out
  let canSetMainTrainer = $derived(data.canPlanTrainings);
  let participantTrainers = $derived(data.trainerOptions.filter((o) => o.participant));
  let otherTrainers = $derived(data.trainerOptions.filter((o) => !o.participant));
  let mainTrainerName = $derived(
    data.mainTrainer
      ? `${data.mainTrainer.lastname} ${data.mainTrainer.firstname}`
      : $_('page.trainings.form.no_main_trainer')
  );

  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  async function updateTraining() {
    if (!title || !weekday || !dateFrom || !section) {
      error = $_('page.trainings.validation.required_fields');
      return;
    }

    loading = true;
    error = '';

    try {
      if (ageFrom !== null && ageTo !== null && ageFrom > ageTo) {
        error = $_('page.trainings.validation.age_range_invalid');
        return;
      }

      const { error: updateError } = await supabaseClient
        .from('trainings')
        .update({
          title,
          weekday,
          dateFrom,
          dateTo: dateTo || null,
          section,
          ageFrom,
          ageTo,
          ...(canSetMainTrainer ? { mainTrainerId } : {})
        })
        .eq('id', data.id);

      if (updateError) {
        console.error('Error updating training:', updateError);
        error = $_('page.trainings.updateError');
        return;
      }

      invalidateQueryCache('trainings:');
      invalidateQueryCache('dashboard:day:');
      await refreshAll();
      await goto(`/dashboard/trainings/${data.id}`);
    } catch (e) {
      console.error('Error updating training:', e);
      error = $_('page.trainings.updateError');
    } finally {
      loading = false;
    }
  }
</script>

<div class="page-header-back">
  <a
    href="/dashboard/trainings/{data.id}"
    class="btn preset-tonal-surface"
    title={$_('page.trainings.backToTraining')}
    aria-label={$_('page.trainings.backToTraining')}
  >
    <Fa icon={faArrowLeft} />
  </a>
  <h1>{$_('page.trainings.edit_training')}</h1>
</div>

<form
  onsubmit={(e: SubmitEvent) => {
    e.preventDefault();
    updateTraining();
  }}
  class="space-y-6"
>
  <div class="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
    <!-- Title -->
    <div class="md:col-span-2">
      <label class="label" for="title">
        <span>{$_('page.trainings.form.title')} *</span>
      </label>
      <input
        id="title"
        type="text"
        class="input"
        bind:value={title}
        required
        placeholder={$_('page.trainings.form.title_placeholder')}
      />
    </div>

    <!-- Weekday -->
    <div>
      <label class="label" for="weekday">
        <span>{$_('page.trainings.form.weekday')} *</span>
      </label>
      <select id="weekday" class="select" bind:value={weekday} required>
        <option value="">{$_('page.trainings.form.select_weekday')}</option>
        {#each weekdays as w}
          <option value={w}>{$_('weekday.' + w)}</option>
        {/each}
      </select>
    </div>

    <!-- Section -->
    <div>
      <label class="label" for="section">
        <span>{$_('page.trainings.form.section')} *</span>
      </label>
      <select id="section" class="select" bind:value={section} required>
        <option value="">{$_('page.trainings.form.select_section')}</option>
        {#each sections as s}
          <option value={s}>{s}</option>
        {/each}
      </select>
    </div>

    <!-- Time From -->
    <div>
      <label class="label" for="dateFrom">
        <span>{$_('page.trainings.form.time_from')} *</span>
      </label>
      <input id="dateFrom" type="time" class="input" bind:value={dateFrom} required />
    </div>

    <!-- Time To -->
    <div>
      <label class="label" for="dateTo">
        <span>{$_('page.trainings.form.time_to')}</span>
      </label>
      <input id="dateTo" type="time" class="input" bind:value={dateTo} />
    </div>

    <!-- Age From -->
    <div>
      <label class="label" for="ageFrom">
        <span>{$_('page.trainings.form.age_from')}</span>
      </label>
      <input
        id="ageFrom"
        type="number"
        min="0"
        max="120"
        class="input"
        bind:value={ageFrom}
        placeholder={$_('page.trainings.form.age_placeholder')}
      />
    </div>

    <!-- Age To -->
    <div>
      <label class="label" for="ageTo">
        <span>{$_('page.trainings.form.age_to')}</span>
      </label>
      <input
        id="ageTo"
        type="number"
        min="0"
        max="120"
        class="input"
        bind:value={ageTo}
        placeholder={$_('page.trainings.form.age_placeholder')}
      />
    </div>

    <!-- Main trainer -->
    <div class="md:col-span-2">
      <label class="label" for="mainTrainer">
        <span>{$_('page.trainings.form.main_trainer')}</span>
      </label>
      {#if canSetMainTrainer}
        <select id="mainTrainer" class="select" bind:value={mainTrainerId}>
          <option value={null}>{$_('page.trainings.form.no_main_trainer')}</option>
          {#if participantTrainers.length > 0}
            <optgroup label={$_('page.trainings.form.main_trainer_participants')}>
              {#each participantTrainers as o (o.id)}
                <option value={o.id}>{o.lastname} {o.firstname}</option>
              {/each}
            </optgroup>
          {/if}
          <optgroup label={$_('page.trainings.form.main_trainer_others')}>
            {#each otherTrainers as o (o.id)}
              <option value={o.id}>{o.lastname} {o.firstname}</option>
            {/each}
          </optgroup>
        </select>
        <p class="text-xs text-surface-600-400 mt-1">
          {$_('page.trainings.form.main_trainer_hint')}
        </p>
      {:else}
        <input id="mainTrainer" type="text" class="input" value={mainTrainerName} disabled />
        <p class="text-xs text-surface-600-400 mt-1">
          {$_('page.trainings.form.main_trainer_tk_only')}
        </p>
      {/if}
    </div>
  </div>

  {#if error}
    <div class="flex items-center gap-4 p-4 rounded-lg preset-filled-error-500">
      <div class="flex-1">
        <p>{error}</p>
      </div>
    </div>
  {/if}

  <div class="flex justify-end gap-4">
    <a href="/dashboard/trainings/{data.id}" class="btn preset-tonal-surface">
      {$_('button.cancel')}
    </a>
    <button type="submit" class="btn preset-filled-primary-500" disabled={loading}>
      <Fa icon={faSave} />
      <span>{loading ? $_('button.saving') : $_('button.save')}</span>
    </button>
  </div>
</form>
