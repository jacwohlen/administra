# Product name: Azumus

The product is called **Azumus** (spelled A-Z-U-M-U-S; not the Latin
"Adsumus"), on **azumus.ch**. Earlier names were Administra, Adsumus (until
October 2026) and Alleda (until December 2026). Every text a person reads
says Azumus: the app (`de.json`, `en.json`), the PWA manifest, the sign-in
code e-mail, the mail sender name of club instances, the calendar feeds'
`PRODID`, the API docs, the assistant prompt, the brand guide and the
marketing site.

| Address              | What                                                                         |
| -------------------- | ---------------------------------------------------------------------------- |
| `azumus.ch`          | Marketing site (Netlify `azumus-marketing`); `www.azumus.ch` redirects here  |
| `alleda.ch`, `www.…` | Old name: redirect to `azumus.ch` while they are aliases of the same site    |
| `demo.azumus.ch`     | Public demo (Netlify `azumus-demo`), accounts `…@demo.azumus.ch`             |
| `kontakt@alleda.ch`  | Contact address of the site, `demo@alleda.ch` the demo club's (still alleda) |

## What keeps an old name, and why

| Kept                                                                                                            | Why                                                                                                          |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Mail addresses `kontakt@alleda.ch`, `demo@alleda.ch`                                                            | They receive mail today; switch them once the azumus.ch mailboxes or forwardings work                        |
| API key prefix `alleda_` and `WWW-Authenticate: Bearer realm="alleda"`                                          | Issued keys carry the prefix and `api_key_use()` checks it; a new prefix needs a migration that accepts both |
| Calendar event UIDs (host fallback `alleda`)                                                                    | Changing them makes subscribed calendars show every training twice                                           |
| Marketing theme key `alleda-theme` (localStorage)                                                               | A new key forgets every visitor's light/dark choice                                                          |
| Repository `jacwohlen/administra`, package `administra`, `administra-logo.*`                                    | Identifiers, not shown as the product name                                                                   |
| Supabase projects (`Administra (Prod)`, `administra-demo`, `administra-<club>`), club sites `administra-<club>` | Names in the hosting accounts; `administra-demo` is also the demo's database marker                          |
| Merged migrations                                                                                               | Never edited                                                                                                 |

## Settings outside the repository

These are not in a pull request and are changed by hand:

1. **Supabase Prod** (Authentication → Email Templates): subject
   `Dein Anmeldecode für Azumus` and the template from
   `supabase/templates/sign_in_code.html` in _Magic Link_ and _Confirm
   signup_, right after the release reaches `prod` (docs/MEMBER_SIGN_IN.md).
   Dev gets them from `config.toml`.
2. **Club instances**: `scripts/club-instances/provision.js` sets the
   sign-in mail and the sender name `<club> (Azumus)`; run it again for each
   club once the release is on branch `clubs` (rollout.js applies only
   migrations).
3. **Google OAuth consent screen** (Google Cloud Console → APIs & Services →
   OAuth consent screen): the app name shown at Google sign-in.
4. **Demo**: `PUBLIC_SUPABASE_SITE_URL` of the Netlify site `azumus-demo` and
   the Site URL in the demo Supabase project's Auth settings:
   `https://demo.azumus.ch` (docs/DEMO.md).
5. **Webling portal page** `…/portal#/page/29463/Administra`: the page title
   in Webling, if it should read Azumus.
