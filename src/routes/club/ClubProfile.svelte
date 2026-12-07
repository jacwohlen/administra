<script lang="ts">
  import type { Snippet } from 'svelte';
  import MemberProfile from '#lib/components/memberProfile/MemberProfile.svelte';
  import { avatarPath } from '#lib/memberMerge.ts';
  import { supabaseClient } from '#lib/supabase.ts';
  import type { MemberProfileData } from './memberProfile';

  // A member profile as members see it: read-only, contact data and
  // attendance only on their own profile (the database enforces the same).
  let { profile, children }: { profile: MemberProfileData; children?: Snippet } = $props();

  let highResPhoto = $state<string | null>(null);
  let displayPhoto = $derived(highResPhoto ?? profile.photo);

  // Upgrade the 128px thumbnail to the full 512px Storage image after render so
  // navigation never waits on the storage download.
  $effect(() => {
    const id = profile.member.id;
    const uploaded = profile.member.imgUploaded;
    const hasThumb = Boolean(profile.member.img);
    highResPhoto = null;
    if (!hasThumb || !uploaded) return;

    let active = true;
    let objectUrl: string | null = null;
    supabaseClient.storage
      .from('avatars')
      .download(avatarPath(id, uploaded))
      .then(({ data: blob }) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        highResPhoto = objectUrl;
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  });
</script>

<MemberProfile
  id={profile.member.id}
  firstname={profile.member.firstname}
  lastname={profile.member.lastname}
  photo={displayPhoto}
  tags={profile.member.sections}
  isMine={profile.member.isMine}
  details={profile.details}
  detailsHint
  showAttendance={profile.member.isMine}
  linkToTraining={false}
  achievements={profile}
  {children}
/>
