import * as Sentry from '@sentry/sveltekit';
import { PUBLIC_SENTRY_DSN, PUBLIC_SENTRY_TRACES_SAMPLE_RATE } from '$app/env/public';
import { browserBeforeSend, isReportedError, sentryOptions } from '#lib/sentry.ts';

// Error reports from the browser, see docs/ERROR_MONITORING.md.
// Dropped connections are not reported (see browserNetworkNoise).
// Runtime settings and the integration catalog arrive embedded in the initial
// HTML from `+layout.server.ts` / `dashboard/+layout.server.ts` (zero extra
// browser round trips on boot).
Sentry.init({
  ...sentryOptions(PUBLIC_SENTRY_DSN, __NETLIFY_CONTEXT__, PUBLIC_SENTRY_TRACES_SAMPLE_RATE),
  beforeSend: browserBeforeSend
});

// The message and status stay SvelteKit's (the safe message, 'Internal Error'
// for unknown errors); reported errors get their Sentry event id.
export const handleError = Sentry.handleErrorWithSentry(({ kind, error }) =>
  isReportedError(kind, error) ? { errorId: Sentry.lastEventId() } : undefined
);
