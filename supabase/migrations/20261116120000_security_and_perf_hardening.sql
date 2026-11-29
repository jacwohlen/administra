-- Security hardening and database performance improvements:
--
-- Security:
--   1. training_plan_request_mail(): only look up user_profiles.email for
--      approved staff accounts (viewer/trainer/admin), since only staff can
--      answer training plan requests; prevents reading private user_profiles
--      addresses of arbitrary non-staff members.
--   2. guard_main_trainer_email(): extend the email-change guard beyond
--      trainings."mainTrainerId" to also cover members assigned as trainer_id
--      on upcoming training_plan_sessions or involved in open
--      training_plan_requests (my_member_ids() matches by email).
--   3. get_trial_status(): stop returning current training enrollments once a
--      candidate has converted to a regular member or cancelled, so old
--      onboarding links do not expose ongoing club schedules indefinitely.
--   4. register_trial(): use normalize_email() (matching the index) and return
--      one uniform rate-limit message so anon callers cannot probe whether a
--      specific email hit the 24h limit.
--
-- Performance:
--   5. view_trial_members: replace full-table logs aggregation with a LATERAL
--      lookup per trial member using idx_logs_member_date.
--   6. api_keys RLS policies: wrap public.is_admin() in a scalar subselect
--      for InitPlan caching.
--   7. Merge duplicate permissive FOR SELECT policies on members, logs,
--      event_participants and event_logs so staff queries do not evaluate
--      my_member_ids().
--   8. Add missing hot-path / FK indexes and drop redundant indexes covered by
--      existing primary keys or composite indexes.

-- ---------------------------------------------------------------------------
-- 1. training_plan_request_mail(): staff-only user_profiles.email lookup
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.training_plan_request_mail(p_id bigint)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH r AS (
    SELECT * FROM public.training_plan_requests
    WHERE id = p_id
      AND (SELECT public.is_staff())
      AND (from_member_id IN (SELECT public.my_member_ids())
           OR to_member_id IN (SELECT public.my_member_ids())
           OR (SELECT public.is_exam_manager()))
  ), person AS (
    SELECT m.id,
           btrim(concat_ws(' ', m.firstname, m.lastname)) AS name,
           m.firstname,
           CASE WHEN btrim(m.email) ~* '\.invalid$' THEN btrim(m.email)
                ELSE coalesce(
                  (SELECT nullif(btrim(p.email), '') FROM public.user_profiles p
                   WHERE p.member_id = m.id
                     AND p.status = 'approved'
                     AND p.role IN ('viewer', 'trainer', 'admin')
                   LIMIT 1),
                  nullif(btrim(m.email), '')) END AS email,
           EXISTS (SELECT 1 FROM public.training_plan_mail_optouts o WHERE o.member_id = m.id) AS optout
    FROM public.members m
    WHERE m.id IN (SELECT from_member_id FROM r UNION SELECT to_member_id FROM r)
  ), slot AS (
    SELECT t.id AS training_id, d.date, t.title, t.weekday, t."dateFrom" AS time_from,
           t."dateTo" AS time_to, s.topic
    FROM r
    CROSS JOIN LATERAL (VALUES (r.training_id, r.date), (r.other_training_id, r.other_date)) d (tid, date)
    JOIN public.trainings t ON t.id = d.tid
    LEFT JOIN public.training_plan_sessions s ON s.training_id = t.id AND s.date = d.date
  )
  SELECT jsonb_build_object(
    'id', r.id, 'kind', r.kind, 'status', r.status, 'message', r.message,
    'from', (SELECT to_jsonb(p) FROM person p WHERE p.id = r.from_member_id),
    'to', (SELECT to_jsonb(p) FROM person p WHERE p.id = r.to_member_id),
    'date', (SELECT to_jsonb(s) FROM slot s WHERE s.training_id = r.training_id AND s.date = r.date),
    'other_date', (SELECT to_jsonb(s) FROM slot s
                   WHERE s.training_id = r.other_training_id AND s.date = r.other_date))
  FROM r;
$$;

REVOKE EXECUTE ON FUNCTION public.training_plan_request_mail(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.training_plan_request_mail(bigint) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. guard_main_trainer_email(): also protect planned substitutes & requests
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_main_trainer_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_today text := to_char(now() AT TIME ZONE 'Europe/Zurich', 'YYYY-MM-DD');
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;
  IF public.normalize_email(NEW.email) IS NOT DISTINCT FROM public.normalize_email(OLD.email) THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.trainings WHERE "mainTrainerId" = OLD.id)
     AND NOT EXISTS (
       SELECT 1 FROM public.training_plan_sessions s
       WHERE s.trainer_id = OLD.id
         AND s.date >= v_today
         AND (current_user <> 'authenticated'
              OR s.training_id NOT IN (SELECT public.my_main_training_ids()))
     )
     AND NOT EXISTS (
       SELECT 1 FROM public.training_plan_requests
       WHERE status = 'open' AND (from_member_id = OLD.id OR to_member_id = OLD.id)
     ) THEN
    RETURN NEW;
  END IF;
  IF current_user = 'authenticated' THEN
    IF public.is_exam_manager() THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'only the TK changes the e-mail of a main trainer'
    USING ERRCODE = '42501',
          HINT = 'member ' || OLD.id || ' leads a training or has an open training plan request; '
                 || 'my_member_ids() finds members by e-mail, so only the TK (is_exam_manager()) '
                 || 'changes it (docs/TRAINING_PLAN.md).';
END;
$$;

REVOKE EXECUTE ON FUNCTION public.guard_main_trainer_email() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. get_trial_status(): hide trainings once converted to member or cancelled
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_trial_status(p_token uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'firstname', m.firstname,
    'status', CASE WHEN m.labels @> '["probetraining"]'::jsonb THEN m."trialStatus" ELSE 'member' END,
    'selfCancelled', m."trialSelfCancelled",
    'section', m."trialSection",
    'locale', m."trialLocale",
    'registeredAt', m."trialRegisteredAt",
    'statusChangedAt', m."trialStatusChangedAt",
    'confirmedAt', m."trialConfirmedAt",
    'trainings', CASE
      WHEN m.labels @> '["probetraining"]'::jsonb AND m."trialStatus" IS DISTINCT FROM 'cancelled' THEN
        COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'title', t.title,
              'weekday', t.weekday,
              'dateFrom', t."dateFrom",
              'dateTo', t."dateTo",
              'section', t.section,
              'startDate', p."trialStartDate"
            )
            ORDER BY t.id
          )
          FROM public.participants AS p
          JOIN public.trainings AS t ON t.id = p."trainingId"
          WHERE p."memberId" = m.id
        ), '[]'::jsonb)
      ELSE '[]'::jsonb
    END
  )
  FROM public.members AS m
  WHERE p_token IS NOT NULL
    AND m."trialToken" = p_token
    AND m."trialStatus" IS NOT NULL;
$$;

REVOKE EXECUTE ON FUNCTION public.get_trial_status(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_trial_status(uuid) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. register_trial(): normalize_email() index usage & uniform 429 message
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_trial(
  p_firstname text,
  p_lastname text,
  p_birthday text,
  p_email text,
  p_mobile text DEFAULT NULL,
  p_section text DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_locale text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  TRIAL_MAX_PER_EMAIL constant integer := 3;
  TRIAL_MAX_PER_HOUR constant integer := 20;
  NAME_SPAM_PATTERN constant text := '(://|www\.|[@<>])';

  v_firstname text := nullif(btrim(p_firstname), '');
  v_lastname text := nullif(btrim(p_lastname), '');
  v_email text := nullif(btrim(p_email), '');
  v_birthday text := nullif(btrim(p_birthday), '');
  v_member_id integer;
  v_status_token uuid;
  v_email_id bigint;
  v_token uuid := gen_random_uuid();
BEGIN
  IF v_firstname IS NULL OR v_lastname IS NULL OR v_email IS NULL OR v_birthday IS NULL THEN
    RAISE EXCEPTION 'firstname, lastname, birthday and email are required'
      USING ERRCODE = '22023';
  END IF;
  IF length(v_firstname) > 100 OR length(v_lastname) > 100 OR length(v_email) > 254
     OR length(coalesce(p_mobile, '')) > 40 OR length(coalesce(p_section, '')) > 60
     OR length(coalesce(p_notes, '')) > 2000 THEN
    RAISE EXCEPTION 'input too long' USING ERRCODE = '22001';
  END IF;
  IF v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'invalid email' USING ERRCODE = '22023';
  END IF;
  IF v_birthday !~ '^\d{4}-\d{2}-\d{2}$' OR v_birthday::date > current_date THEN
    RAISE EXCEPTION 'invalid birthday' USING ERRCODE = '22023';
  END IF;
  IF v_firstname ~* NAME_SPAM_PATTERN OR v_lastname ~* NAME_SPAM_PATTERN THEN
    RAISE EXCEPTION 'invalid name' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('public.register_trial'));

  IF (
    SELECT count(*) FROM public.members
    WHERE public.normalize_email(email) = public.normalize_email(v_email)
      AND "trialRegisteredAt" > now() - interval '24 hours'
  ) >= TRIAL_MAX_PER_EMAIL THEN
    RAISE EXCEPTION 'too many registrations' USING ERRCODE = 'PT429';
  END IF;
  IF (
    SELECT count(*) FROM public.members
    WHERE "trialRegisteredAt" > now() - interval '1 hour'
  ) >= TRIAL_MAX_PER_HOUR THEN
    RAISE EXCEPTION 'too many registrations' USING ERRCODE = 'PT429';
  END IF;

  INSERT INTO public.members (
    firstname, lastname, birthday, email, mobile, "trialSection", notes,
    labels, "trialRegisteredAt", "trialLocale"
  ) VALUES (
    v_firstname, v_lastname, v_birthday, v_email,
    nullif(btrim(p_mobile), ''), nullif(btrim(p_section), ''), nullif(btrim(p_notes), ''),
    '["probetraining"]'::jsonb, now(),
    CASE WHEN p_locale IN ('de', 'en') THEN p_locale END
  )
  RETURNING id, "trialToken" INTO v_member_id, v_status_token;

  INSERT INTO public.trial_emails (member_id, kind, to_email, token, created_by)
  VALUES (v_member_id, 'welcome', v_email, v_token, NULL)
  RETURNING id INTO v_email_id;

  RETURN jsonb_build_object('emailId', v_email_id, 'token', v_token, 'statusToken', v_status_token);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_trial(text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_trial(text, text, text, text, text, text, text, text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. view_trial_members: LATERAL log lookup per trial member
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.view_trial_members
WITH (security_invoker = on) AS
SELECT
    m.id,
    m.firstname,
    m.lastname,
    m.birthday,
    m.email,
    m.mobile,
    m.notes,
    m.labels,
    m."trialSection",
    m."trialRegisteredAt",
    COALESCE(log_count.count, 0)::int AS "attendedCount",
    m."trialStatus",
    m."trialStatusChangedAt",
    m."trialLocale",
    m."trialToken",
    m."trialSelfCancelled",
    log_count.last_date AS "lastAttendedAt",
    m."archivedAt",
    m."trialConfirmedAt"
FROM public.members AS m
LEFT JOIN LATERAL (
    SELECT count(*) AS count, max(l.date) AS last_date
    FROM public.logs AS l
    WHERE l."memberId" = m.id
) AS log_count ON true
WHERE m.labels @> '["probetraining"]'::jsonb;

-- ---------------------------------------------------------------------------
-- 6. api_keys RLS policies: scalar subselect for InitPlan caching
-- ---------------------------------------------------------------------------
ALTER POLICY "Admins read API keys" ON public.api_keys
  USING ((SELECT public.is_admin()));
ALTER POLICY "Admins change API keys" ON public.api_keys
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));
ALTER POLICY "Admins revoke API keys" ON public.api_keys
  USING ((SELECT public.is_admin()));

-- ---------------------------------------------------------------------------
-- 7. Merge duplicate permissive FOR SELECT policies on hot tables
-- ---------------------------------------------------------------------------
ALTER POLICY members_read ON public.members
  USING ((SELECT public.is_staff()) OR id IN (SELECT public.my_member_ids()));
DROP POLICY IF EXISTS members_read_own ON public.members;

ALTER POLICY logs_read ON public.logs
  USING ((SELECT public.is_staff()) OR "memberId" IN (SELECT public.my_member_ids()));
DROP POLICY IF EXISTS logs_read_own ON public.logs;

ALTER POLICY event_participants_read ON public.event_participants
  USING ((SELECT public.is_staff()) OR "memberId" IN (SELECT public.my_member_ids()));
DROP POLICY IF EXISTS event_participants_read_own ON public.event_participants;

ALTER POLICY event_logs_read ON public.event_logs
  USING ((SELECT public.is_staff()) OR "memberId" IN (SELECT public.my_member_ids()));
DROP POLICY IF EXISTS event_logs_read_own ON public.event_logs;

-- ---------------------------------------------------------------------------
-- 8. Missing hot-path / FK indexes and redundant index cleanup
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_members_trial_registered_at
  ON public.members ("trialRegisteredAt")
  WHERE "trialRegisteredAt" IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_member_badges_earned_at
  ON public.member_badges ("earnedAt" DESC);

CREATE INDEX IF NOT EXISTS idx_training_plan_mails_created_by
  ON public.training_plan_mails (created_by);

CREATE INDEX IF NOT EXISTS idx_integration_issues_first_run
  ON public.integration_issues (first_run);

CREATE INDEX IF NOT EXISTS idx_integration_issues_last_run
  ON public.integration_issues (last_run);

DROP INDEX IF EXISTS public.idx_event_participants_event_id;
DROP INDEX IF EXISTS public.idx_member_badges_member;
DROP INDEX IF EXISTS public.idx_member_grades_member;
DROP INDEX IF EXISTS public.idx_member_medals_event;
DROP INDEX IF EXISTS public.idx_events_date;
