<script lang="ts">
  import { _, locale } from 'svelte-i18n';
  import Fa from 'svelte-fa';
  import { faSpinner, faCheck, faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons';
  import { clubConfig } from '#lib/clubConfig.ts';
  import ClubLogo from '#lib/components/ClubLogo.svelte';
  import { setPublicLocale } from '#lib/publicLocale.ts';
  import { isValidEmail } from '#lib/emailAddress.ts';
  import { checkEmail } from '#lib/emailCheck.ts';
  import EmailSuggestion from '#lib/components/EmailSuggestion.svelte';

  let firstname = $state('');
  let lastname = $state('');
  let birthday = $state('');
  let email = $state('');
  let mobile = $state('');
  let section = $state('');
  let notes = $state('');
  // Honeypot – bots fill this; humans don't see it.
  let website = $state('');

  let submitting = $state(false);
  let submitted = $state(false);
  /** Link to the candidate's status page, returned by the server. */
  let statusUrl = $state<string | null>(null);
  let error = $state('');
  // A likely typo in the address ("Meintest du …?"), and the address the
  // person kept anyway after being asked once
  let emailSuggestion = $state<string | null>(null);
  let keptEmail = $state<string | null>(null);

  const sections = clubConfig.sections;
  // "Judo und Aikido" / "Judo and Aikido" for the search and share snippet
  let metaDescription = $derived(
    $_('page.trialRegistration.metaDescription', {
      values: {
        club: clubConfig.name,
        sections: new Intl.ListFormat($locale ?? 'de', { type: 'conjunction' }).format(sections)
      }
    })
  );

  async function submit() {
    error = '';
    if (website.trim() !== '') {
      // Honeypot triggered – silently pretend success.
      submitted = true;
      return;
    }

    if (!firstname.trim() || !lastname.trim() || !email.trim() || !birthday) {
      error = $_('page.trialRegistration.validation.required');
      return;
    }
    // The address is the only way to reach the candidate: catch typos here,
    // the server checks the syntax and the domain again.
    email = email.trim();
    const check = checkEmail(email, keptEmail);
    emailSuggestion = check.result === 'ok' ? null : check.suggestion;
    if (check.result !== 'ok') {
      error = emailSuggestion
        ? $_('components.emailCheck.checkAbove')
        : $_('components.emailCheck.invalid');
      return;
    }

    submitting = true;
    try {
      // The server registers the candidate and sends the thank-you mail.
      const response = await fetch('/api/probetraining/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          firstname,
          lastname,
          birthday,
          email,
          mobile,
          section,
          notes,
          locale: $locale?.startsWith('en') ? 'en' : 'de',
          website
        })
      });

      if (!response.ok) {
        const { code } = (await response.json().catch(() => ({}))) as { code?: string };
        error =
          code === 'invalid_email'
            ? $_('components.emailCheck.unreachable')
            : response.status === 400
              ? $_('page.trialRegistration.validation.invalid')
              : response.status === 429
                ? $_('page.trialRegistration.tooManyRequests')
                : $_('page.trialRegistration.submitError');
        return;
      }

      statusUrl = ((await response.json()) as { statusUrl?: string | null }).statusUrl ?? null;
      submitted = true;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      error = $_('page.trialRegistration.submitError');
    } finally {
      submitting = false;
    }
  }
</script>

<svelte:head>
  <title>{clubConfig.name} – {$_('page.trialRegistration.title')}</title>
  <meta name="description" content={metaDescription} />
  <meta property="og:site_name" content={clubConfig.name} />
  <meta property="og:title" content="{clubConfig.name} – {$_('page.trialRegistration.title')}" />
  <meta property="og:description" content={metaDescription} />
  <meta property="og:type" content="website" />
</svelte:head>

<!--
  The root layout clips its children in DEV and DEMO mode (h-dvh + overflow-hidden),
  expecting each page to bring its own scroll container the way the dashboard
  layout does. This page is rendered directly into it, so it scrolls itself.
-->
<div class="h-full overflow-y-auto">
  <div class="max-w-lg mx-auto px-4 py-8">
    <div class="flex justify-end mb-2">
      <div class="flex items-center gap-1 text-xs" role="group" aria-label="Sprache / Language">
        <button
          type="button"
          class="btn btn-sm {$locale?.startsWith('de')
            ? 'preset-filled-primary-500'
            : 'preset-tonal-surface'}"
          aria-pressed={$locale?.startsWith('de')}
          onclick={() => setPublicLocale('de')}
        >
          DE
        </button>
        <button
          type="button"
          class="btn btn-sm {$locale?.startsWith('en')
            ? 'preset-filled-primary-500'
            : 'preset-tonal-surface'}"
          aria-pressed={$locale?.startsWith('en')}
          onclick={() => setPublicLocale('en')}
        >
          EN
        </button>
      </div>
    </div>

    {#if submitted}
      <div class="card p-6 text-center space-y-4">
        <div class="flex justify-center">
          <span
            class="size-14 rounded-full preset-filled-primary-500 flex items-center justify-center"
          >
            <Fa icon={faCheck} size="2x" />
          </span>
        </div>
        <h1>{$_('page.trialRegistration.successTitle')}</h1>
        <p class="text-surface-600-400">{$_('page.trialRegistration.successMessage')}</p>
        {#if statusUrl}
          <a class="btn preset-filled-primary-500" href={statusUrl}>
            {$_('page.trialRegistration.viewStatus')}
          </a>
        {/if}
        {#if clubConfig.contactEmail}
          <p class="text-sm text-surface-600-400">
            {$_('page.trialRegistration.contactHint')}
            <a class="underline" href="mailto:{clubConfig.contactEmail}">
              {clubConfig.contactEmail}
            </a>
          </p>
        {/if}
        <a
          class="btn preset-tonal-surface"
          href={clubConfig.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>{$_('page.trialRegistration.backToWebsite')}</span>
          <Fa icon={faArrowUpRightFromSquare} size="xs" />
        </a>
      </div>
    {:else}
      <div class="flex flex-col items-center mb-6">
        <ClubLogo class="h-24 w-auto" />
        <p class="mt-3 text-sm font-semibold tracking-wide text-surface-700-300">
          {clubConfig.name}
        </p>
        <h1 class="mt-2 text-center">{$_('page.trialRegistration.title')}</h1>
        <p class="text-center text-surface-600-400 mt-2">
          {$_('page.trialRegistration.subtitle')}
        </p>
      </div>

      <form
        class="card p-6 space-y-4"
        onsubmit={(e: SubmitEvent) => {
          e.preventDefault();
          submit();
        }}
      >
        <!-- Honeypot, hidden from humans -->
        <div style="position:absolute;left:-9999px;top:-9999px;" aria-hidden="true">
          <label>
            Website
            <input type="text" tabindex="-1" autocomplete="off" bind:value={website} />
          </label>
        </div>

        <label class="label">
          <span>{$_('page.trialRegistration.firstName')} *</span>
          <!-- No placeholder: it would only repeat the label right above it. -->
          <input
            class="input"
            bind:value={firstname}
            type="text"
            required
            autocomplete="given-name"
          />
        </label>

        <label class="label">
          <span>{$_('page.trialRegistration.lastName')} *</span>
          <input
            class="input"
            bind:value={lastname}
            type="text"
            required
            autocomplete="family-name"
          />
        </label>

        <label class="label">
          <span>{$_('page.trialRegistration.birthday')} *</span>
          <input
            class="input"
            bind:value={birthday}
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            autocomplete="bday"
            required
          />
        </label>

        <label class="label">
          <span>{$_('page.trialRegistration.email')} *</span>
          <input
            class="input"
            bind:value={email}
            type="email"
            required
            autocomplete="email"
            placeholder="name@example.com"
            oninput={() => (emailSuggestion = null)}
          />
          <span class="text-xs text-surface-600-400">
            {$_('page.trialRegistration.emailHint')}
          </span>
        </label>
        {#if emailSuggestion}
          <EmailSuggestion
            suggestion={emailSuggestion}
            onaccept={() => {
              email = emailSuggestion!;
              emailSuggestion = null;
              error = '';
            }}
            onkeep={isValidEmail(email)
              ? () => {
                  keptEmail = email.trim();
                  emailSuggestion = null;
                  error = '';
                }
              : undefined}
          />
        {/if}

        <label class="label">
          <span>{$_('page.trialRegistration.mobile')}</span>
          <input
            class="input"
            bind:value={mobile}
            type="tel"
            autocomplete="tel"
            placeholder="+41 79 123 45 67"
          />
        </label>

        <label class="label">
          <span>{$_('page.trialRegistration.section')}</span>
          <select class="select" bind:value={section}>
            <option value="">{$_('page.trialRegistration.sectionPlaceholder')}</option>
            {#each sections as s (s)}
              <option value={s}>{s}</option>
            {/each}
          </select>
        </label>

        <label class="label">
          <span>{$_('page.trialRegistration.notes')}</span>
          <textarea
            class="textarea"
            bind:value={notes}
            rows="3"
            placeholder={$_('page.trialRegistration.notesPlaceholder')}
          ></textarea>
        </label>

        {#if error}
          <div role="alert" class="flex items-center gap-4 p-4 rounded-lg preset-filled-error-500">
            <p class="flex-1">{error}</p>
          </div>
        {/if}

        <button type="submit" class="btn preset-filled-primary-500 w-full" disabled={submitting}>
          {#if submitting}
            <Fa icon={faSpinner} spin />
            <span>{$_('page.trialRegistration.submitting')}</span>
          {:else}
            <span>{$_('page.trialRegistration.submit')}</span>
          {/if}
        </button>
      </form>
    {/if}
  </div>
</div>
