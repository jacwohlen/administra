# Product name: Azumus

The product is called **Azumus** (spelled A-Z-U-M-U-S; not the Latin
"Adsumus"). Earlier names were Administra, Adsumus (until October 2026) and
Alleda (until December 2026). Every text a person reads says Azumus: the app
(`de.json`, `en.json`), the PWA manifest, the sign-in code e-mail, the
mail sender name of club instances, the calendar feeds' `PRODID`, the API
docs, the assistant prompt, the brand guide and the marketing site.

## What keeps an old name, and why

| Kept                                                                                                                                                    | Why                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Domains `alleda.ch`, `demo.alleda.ch`, `kontakt@alleda.ch`                                                                                              | No Azumus domain exists yet; canonical URLs, sitemap, links and mail addresses point at what is live         |
| Demo accounts `vorstand@`, `trainer@`, `mitglied@`, `neu@demo.alleda.ch`                                                                                | They are accounts in the demo database and on the demo's sign-in buttons; move them with the demo domain     |
| API key prefix `alleda_` and `WWW-Authenticate: Bearer realm="alleda"`                                                                                  | Issued keys carry the prefix and `api_key_use()` checks it; a new prefix needs a migration that accepts both |
| Calendar event UIDs (host fallback `alleda`)                                                                                                            | Changing them makes subscribed calendars show every training twice                                           |
| Marketing theme key `alleda-theme` (localStorage)                                                                                                       | A new key forgets every visitor's light/dark choice                                                          |
| Repository `jacwohlen/administra`, package `administra`, `administra-logo.*`                                                                            | Identifiers, not shown as the product name                                                                   |
| Supabase projects (`Administra (Prod)`, `administra-demo`, `administra-<club>`), Netlify sites (`alleda-marketing`, `alleda-demo`, `administra-<club>`) | Names in the hosting accounts; renaming them is a dashboard task, see below                                  |
| Merged migrations                                                                                                                                       | Never edited                                                                                                 |

## Settings outside the repository

These are not in a pull request and are changed by hand:

1. **Supabase Prod** (Authentication → Email Templates): subject
   `Dein Anmeldecode für Azumus` and the template from
   `supabase/templates/sign_in_code.html` in _Magic Link_ and _Confirm
   signup_, right after the release reaches `prod` (docs/MEMBER_SIGN_IN.md).
   Dev gets them from `config.toml`. Also the SMTP sender name, if it
   names the product.
2. **Club instances**: `scripts/club-instances/provision.js` sets the
   sign-in mail and the sender name `<club> (Azumus)`; run it again for each
   club once the release is on branch `clubs` (rollout.js applies only
   migrations).
3. **Google OAuth consent screen** (Google Cloud Console → APIs & Services →
   OAuth consent screen): the app name shown at Google sign-in, for JAC
   Wohlen and in the operator's project for the club instances.
4. **Webling portal page** `…/portal#/page/29463/Administra`: the page title
   in Webling, if it should read Azumus (the URL is also an allowed redirect
   in `supabase/config.toml`).

## When an Azumus domain exists

1. Netlify: add it to `alleda-marketing` (and `demo.<domain>` to
   `alleda-demo`), DNS as in `marketing/README.md`; keep the alleda.ch
   domains as aliases redirecting to the new one (`marketing/netlify.toml`).
2. Marketing site: canonical, hreflang, `og:url`, `og:image`, sitemap,
   `robots.txt`, `marketing/marketing.test.js`, contact address.
3. Demo: `PUBLIC_SUPABASE_SITE_URL` on the demo site, the demo project's
   Auth site URL, `DEMO_INFO_URL` in `src/lib/demo.ts`, the demo accounts
   and contact in `supabase/demo/seed.sql` with its check and tests,
   `scripts/perf/measure.mjs`.
4. Datenschutzerklärung and Impressum: the new domain and address.
