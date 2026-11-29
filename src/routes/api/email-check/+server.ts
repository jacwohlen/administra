import type { RequestHandler } from '@sveltejs/kit';
import { emailDomain } from '#lib/emailAddress.ts';
import { createRateLimiter } from '#lib/server/demoRateLimit.ts';
import { domainReceivesMail } from '#lib/server/emailDomain.ts';
import { readTextLimited } from '#lib/server/readBody.ts';

const emailCheckLimiter = createRateLimiter(30, 5 * 60 * 1000);

/**
 * Whether an e-mail address can receive mail: valid syntax and a domain with
 * mail servers (`#lib/server/emailDomain.ts`). The sign-in page asks before it
 * requests a one-time code, since Supabase creates the account with the
 * request and a mistyped address would wait on the users page for ever.
 * Answers `{ ok }` only; a failed lookup counts as ok.
 */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
  const clientIp = typeof getClientAddress === 'function' ? getClientAddress() : null;
  if (clientIp && !emailCheckLimiter.take(clientIp)) {
    return Response.json({ ok: true }, { status: 429 });
  }

  const raw = await readTextLimited(request, 2048);
  if (raw === null) return Response.json({ ok: false }, { status: 413 });

  let email: unknown;
  try {
    ({ email } = JSON.parse(raw));
  } catch {
    return Response.json({ ok: false }, { status: 400 });
  }
  const domain = typeof email === 'string' ? emailDomain(email) : null;
  return Response.json({ ok: domain !== null && (await domainReceivesMail(domain)) });
};
