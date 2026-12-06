<script lang="ts">
  import { navigating, page } from '$app/state';
  import { goto, preloadCode } from '$app/navigation';
  import { clearQueryCache } from '#lib/queryCache.ts';
  import Fa from 'svelte-fa';
  import {
    faArrowRightFromBracket,
    faMoon,
    faScrewdriverWrench,
    faSun,
    faUser,
    faUsers
  } from '@fortawesome/free-solid-svg-icons';
  import { onMount, type Snippet } from 'svelte';
  import { _ } from 'svelte-i18n';
  import { supabaseClient } from '#lib/supabase.ts';
  import AppToaster from '#lib/components/AppToaster.svelte';
  import LanguageSwitcher from '#lib/components/LanguageSwitcher.svelte';
  import type { LayoutData } from './$types';

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  let menuOpen = $state(false);
  let avatarError = $state(false);
  let isDark = $state(
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  let avatarUrl = $derived(data.session.user.user_metadata?.avatar_url as string | undefined);
  let displayName = $derived(
    (data.userProfile.full_name || data.session.user.user_metadata?.full_name || '') as string
  );
  let initials = $derived(
    displayName
      ? displayName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part.charAt(0).toUpperCase())
          .join('')
      : data.userProfile.email.charAt(0).toUpperCase()
  );

  const tabs = [
    { href: '/club', label: 'page.club.myProfile', icon: faUser },
    { href: '/club/members', label: 'page.club.members', icon: faUsers }
  ];

  let activeTab = $derived(
    (page.route.id ?? '').startsWith('/club/members') ? '/club/members' : '/club'
  );

  function persistThemeCookie(dark: boolean) {
    document.cookie = `azumus_theme=${dark ? 'dark' : 'light'}; path=/; max-age=31536000; SameSite=Lax`;
  }

  function toggleDarkMode() {
    isDark = !isDark;
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    persistThemeCookie(isDark);
  }

  async function logout() {
    menuOpen = false;
    clearQueryCache();
    await supabaseClient.auth.signOut({ scope: 'local' });
    await goto('/');
  }

  onMount(() => {
    const saved = localStorage.getItem('theme');
    const dark =
      saved === 'dark' || (!saved && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    isDark = dark;
    persistThemeCookie(dark);

    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData) return;
    const warm = () => {
      void preloadCode('/club');
      void preloadCode('/club/members');
    };
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2500 });
      return () => cancelIdleCallback(id);
    }
    const timer = setTimeout(warm, 1200);
    return () => clearTimeout(timer);
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && menuOpen) menuOpen = false;
  }}
/>

<div class="h-full flex flex-col overflow-hidden">
  <header class="bg-surface-100-900 relative flex items-center px-2">
    {#if navigating.to}
      <div
        class="pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden z-50"
        aria-hidden="true"
      >
        <div class="nav-progress-bar h-full bg-primary-500"></div>
      </div>
    {/if}
    <div class="flex-1 min-w-0 nav-scroll">
      <nav aria-label={$_('page.club.myProfile')}>
        <div role="tablist" data-scope="tabs" data-part="list">
          {#each tabs as tab (tab.href)}
            {@const selected = activeTab === tab.href}
            <a
              href={tab.href}
              role="tab"
              aria-selected={selected}
              data-scope="tabs"
              data-part="trigger"
              data-selected={selected ? '' : undefined}
              class="shrink-0 whitespace-nowrap"
            >
              <Fa icon={tab.icon} class="nav-icon" />
              <span>{$_(tab.label)}</span>
            </a>
          {/each}
        </div>
      </nav>
    </div>

    <div class="shrink-0 flex items-center pr-2 relative">
      <button
        type="button"
        class="nav-avatar cursor-pointer flex items-center justify-center"
        aria-label={$_('page.club.accountMenu')}
        aria-expanded={menuOpen}
        onclick={() => (menuOpen = !menuOpen)}
      >
        {#if avatarUrl && !avatarError}
          <img
            src={avatarUrl}
            alt=""
            class="size-8 rounded-full object-cover hover:ring-2 ring-primary-600-400"
            onerror={() => (avatarError = true)}
          />
        {:else}
          <span
            class="size-8 rounded-full bg-surface-200-800 flex items-center justify-center text-xs font-bold hover:ring-2 ring-primary-600-400"
          >
            {initials}
          </span>
        {/if}
      </button>
      {#if menuOpen}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="fixed inset-0 z-40" onclick={() => (menuOpen = false)}></div>
        <div
          class="absolute right-0 top-full mt-2 card p-4 w-64 shadow-xl z-50 bg-surface-50-950 border border-surface-300-700 space-y-2"
        >
          <div class="pb-2 mb-1 border-b border-surface-300-700 min-w-0">
            {#if displayName}
              <p class="font-semibold truncate">{displayName}</p>
            {/if}
            <p class="text-sm text-surface-600-400 truncate">{data.userProfile.email}</p>
          </div>
          {#if data.isStaff}
            <a
              href="/dashboard"
              class="btn preset-tonal-surface w-full"
              onclick={() => (menuOpen = false)}
            >
              <Fa icon={faScrewdriverWrench} />
              <span>{$_('page.club.toDashboard')}</span>
            </a>
          {/if}
          <button type="button" class="btn preset-tonal-surface w-full" onclick={toggleDarkMode}>
            <Fa icon={isDark ? faSun : faMoon} />
            <span>{isDark ? $_('button.lightMode') : $_('button.darkMode')}</span>
          </button>
          <LanguageSwitcher onselect={() => (menuOpen = false)} />
          <button type="button" class="btn preset-tonal-surface w-full" onclick={logout}>
            <Fa icon={faArrowRightFromBracket} />
            <span>{$_('button.logout')}</span>
          </button>
        </div>
      {/if}
    </div>
  </header>

  <main class="flex-1 overflow-auto">
    <div class="max-w-4xl px-3 sm:px-4 py-2 mx-auto">
      {@render children()}
    </div>
  </main>
</div>

<AppToaster />
