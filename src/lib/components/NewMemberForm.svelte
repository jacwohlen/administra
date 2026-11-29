<script lang="ts">
  import { _ } from 'svelte-i18n';
  import Fa from 'svelte-fa';
  import { faSpinner } from '@fortawesome/free-solid-svg-icons';

  let {
    lastname = '',
    firstname = '',
    isSubmitting = false,
    onclose,
    onsubmit
  }: {
    lastname?: string;
    firstname?: string;
    isSubmitting?: boolean;
    onclose?: () => void;
    onsubmit?: (data: { lastname: string; firstname: string }) => void;
  } = $props();

  let formData = $state({
    lastname: lastname,
    firstname: firstname
  });

  function cancel() {
    if (!isSubmitting) onclose?.();
  }

  function onFormSubmit(event: SubmitEvent): void {
    event.preventDefault();
    if (isSubmitting) return;
    const trimmed = {
      lastname: formData.lastname.trim(),
      firstname: formData.firstname.trim()
    };
    if (!trimmed.lastname || !trimmed.firstname) return;
    onsubmit?.(trimmed);
  }
</script>

<form class="space-y-4" onsubmit={onFormSubmit}>
  <label class="label">
    <span>{$_('dialog.newMember.lastName')} *</span>
    <input
      class="input"
      bind:value={formData.lastname}
      type="text"
      required
      placeholder={$_('dialog.newMember.lastNamePlaceholder')}
    />
  </label>
  <label class="label">
    <span>{$_('dialog.newMember.firstName')} *</span>
    <input
      class="input"
      bind:value={formData.firstname}
      type="text"
      required
      placeholder={$_('dialog.newMember.firstNamePlaceholder')}
    />
  </label>
  <footer class="flex justify-end gap-2 mt-4">
    <button type="button" class="btn preset-tonal-surface" disabled={isSubmitting} onclick={cancel}>
      {$_('button.cancel')}
    </button>
    <button
      type="submit"
      class="btn preset-filled-primary-500"
      disabled={isSubmitting || !formData.lastname.trim() || !formData.firstname.trim()}
    >
      {#if isSubmitting}
        <Fa icon={faSpinner} spin />
      {:else}
        {$_('button.add')}
      {/if}
    </button>
  </footer>
</form>
