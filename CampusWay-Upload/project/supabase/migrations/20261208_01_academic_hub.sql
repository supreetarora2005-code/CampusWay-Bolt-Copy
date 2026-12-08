BEGIN;

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.profiles FROM anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (full_name) ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_read_own ON public.profiles;
CREATE POLICY profiles_read_own ON public.profiles
  FOR SELECT TO authenticated USING (id = auth.uid());
DROP POLICY IF EXISTS profiles_update_name_own ON public.profiles;
CREATE POLICY profiles_update_name_own ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE OR REPLACE FUNCTION public.handle_academic_hub_new_user()
RETURNS TRIGGER
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_academic_hub_user_created ON auth.users;
CREATE TRIGGER on_academic_hub_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_academic_hub_new_user();

INSERT INTO public.profiles (id, full_name)
SELECT u.id, NULLIF(trim(u.raw_user_meta_data ->> 'full_name'), '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.academic_professor_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS public.academic_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  branch TEXT NOT NULL CHECK (length(trim(branch)) BETWEEN 1 AND 80),
  semester SMALLINT NOT NULL CHECK (semester BETWEEN 1 AND 12),
  section TEXT NOT NULL CHECK (length(trim(section)) BETWEEN 1 AND 24),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (owner_id, branch, semester, section)
);

CREATE TABLE IF NOT EXISTS public.section_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.academic_sections(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.section_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.academic_sections(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  invite_token UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  CHECK (code ~ '^[A-F0-9]{12}$')
);

CREATE TABLE IF NOT EXISTS public.academic_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id UUID NOT NULL REFERENCES public.academic_sections(id) ON DELETE CASCADE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  subject TEXT NOT NULL CHECK (length(trim(subject)) BETWEEN 1 AND 100),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 5000),
  task_type TEXT NOT NULL CHECK (task_type IN (
    'internal_test', 'assignment', 'presentation', 'lab_submission',
    'record_submission', 'project_deadline', 'announcement'
  )),
  due_at TIMESTAMPTZ,
  resource_url TEXT CHECK (resource_url IS NULL OR length(resource_url) <= 2048),
  reminder_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  reminder_minutes_before INTEGER NOT NULL DEFAULT 60 CHECK (reminder_minutes_before BETWEEN 0 AND 10080),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (task_type = 'announcement' OR due_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS public.task_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.academic_tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (task_id, user_id),
  CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS academic_sections_owner_idx ON public.academic_sections(owner_id);
CREATE INDEX IF NOT EXISTS section_members_user_idx ON public.section_members(user_id, section_id);
CREATE INDEX IF NOT EXISTS section_invites_section_active_idx ON public.section_invites(section_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS academic_tasks_section_due_idx ON public.academic_tasks(section_id, due_at);
CREATE INDEX IF NOT EXISTS task_progress_user_idx ON public.task_progress(user_id, task_id);

CREATE OR REPLACE FUNCTION public.is_academic_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = auth.uid() AND p.is_admin IS TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_academic_professor()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_academic_admin() OR EXISTS (
    SELECT 1 FROM public.academic_professor_requests r
    WHERE r.user_id = auth.uid() AND r.status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_academic_section(p_section_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_academic_professor() AND EXISTS (
    SELECT 1 FROM public.academic_sections s
    WHERE s.id = p_section_id AND s.owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_academic_section(p_section_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.owns_academic_section(p_section_id) OR EXISTS (
    SELECT 1 FROM public.section_members m
    WHERE m.section_id = p_section_id AND m.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.request_academic_professor_access()
RETURNS UUID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  request_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  INSERT INTO public.academic_professor_requests (user_id)
  VALUES (auth.uid())
  ON CONFLICT (user_id) DO UPDATE
    SET status = 'pending', created_at = NOW(), reviewed_at = NULL, reviewed_by = NULL
    WHERE public.academic_professor_requests.status = 'rejected'
  RETURNING id INTO request_id;
  IF request_id IS NULL THEN
    SELECT r.id INTO request_id FROM public.academic_professor_requests r WHERE r.user_id = auth.uid();
  END IF;
  RETURN request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_academic_section(
  p_branch TEXT,
  p_semester SMALLINT,
  p_section TEXT
)
RETURNS UUID
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  section_id UUID;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_academic_professor() THEN
    RAISE EXCEPTION 'Approved professor access required';
  END IF;
  IF length(trim(p_branch)) NOT BETWEEN 1 AND 80 OR p_semester NOT BETWEEN 1 AND 12
     OR length(trim(p_section)) NOT BETWEEN 1 AND 24 THEN
    RAISE EXCEPTION 'Invalid section details';
  END IF;
  INSERT INTO public.academic_sections (owner_id, branch, semester, section)
  VALUES (auth.uid(), trim(p_branch), p_semester, trim(p_section))
  RETURNING id INTO section_id;
  RETURN section_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_academic_invite(p_section_id UUID)
RETURNS TABLE (invite_code TEXT, invite_token UUID)
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  generated_token UUID := gen_random_uuid();
  generated_code TEXT := upper(substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 12));
BEGIN
  IF auth.uid() IS NULL OR NOT public.owns_academic_section(p_section_id) THEN
    RAISE EXCEPTION 'You cannot invite students to this section';
  END IF;
  INSERT INTO public.section_invites (section_id, code, invite_token, created_by)
  VALUES (p_section_id, generated_code, generated_token, auth.uid());
  RETURN QUERY SELECT generated_code, generated_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_academic_invite(p_invite_id UUID)
RETURNS BOOLEAN
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected INTEGER;
BEGIN
  UPDATE public.section_invites i SET revoked_at = NOW()
  WHERE i.id = p_invite_id AND i.revoked_at IS NULL
    AND public.owns_academic_section(i.section_id);
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_academic_section(p_invite TEXT)
RETURNS TABLE (section_id UUID, branch TEXT, semester SMALLINT, section TEXT)
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  target_section UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  SELECT i.section_id INTO target_section
  FROM public.section_invites i
  WHERE i.revoked_at IS NULL
    AND (i.expires_at IS NULL OR i.expires_at > NOW())
    AND (i.code = upper(trim(p_invite)) OR i.invite_token::TEXT = trim(p_invite))
  LIMIT 1;
  IF target_section IS NULL THEN
    RAISE EXCEPTION 'Invitation is invalid or expired';
  END IF;
  INSERT INTO public.section_members (section_id, user_id)
  VALUES (target_section, auth.uid())
  ON CONFLICT (section_id, user_id) DO NOTHING;
  RETURN QUERY
  SELECT s.id, s.branch, s.semester, s.section
  FROM public.academic_sections s WHERE s.id = target_section;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_academic_section_roster(p_section_id UUID)
RETURNS TABLE (user_id UUID, full_name TEXT, joined_at TIMESTAMPTZ)
LANGUAGE PLPGSQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.owns_academic_section(p_section_id) THEN
    RAISE EXCEPTION 'You cannot view this roster';
  END IF;
  RETURN QUERY
  SELECT m.user_id, p.full_name, m.joined_at
  FROM public.section_members m
  LEFT JOIN public.profiles p ON p.id = m.user_id
  WHERE m.section_id = p_section_id
  ORDER BY m.joined_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_professor_access_requests()
RETURNS TABLE (request_id UUID, user_id UUID, full_name TEXT, email TEXT, requested_at TIMESTAMPTZ)
LANGUAGE PLPGSQL
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_academic_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  RETURN QUERY
  SELECT r.id, r.user_id, p.full_name, u.email::TEXT, r.created_at
  FROM public.academic_professor_requests r
  JOIN auth.users u ON u.id = r.user_id
  LEFT JOIN public.profiles p ON p.id = r.user_id
  WHERE r.status = 'pending'
  ORDER BY r.created_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_professor_access_request(p_request_id UUID, p_approve BOOLEAN)
RETURNS BOOLEAN
LANGUAGE PLPGSQL
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  affected INTEGER;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_academic_admin() THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;
  UPDATE public.academic_professor_requests r
  SET status = CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END,
      reviewed_at = NOW(), reviewed_by = auth.uid()
  WHERE r.id = p_request_id AND r.status = 'pending';
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected = 1;
END;
$$;

ALTER TABLE public.academic_professor_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.section_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_progress ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.academic_professor_requests, public.academic_sections,
  public.section_members, public.section_invites, public.academic_tasks, public.task_progress
FROM anon, authenticated;
GRANT SELECT ON TABLE public.academic_professor_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.academic_sections TO authenticated;
GRANT SELECT, DELETE ON TABLE public.section_members TO authenticated;
GRANT SELECT ON TABLE public.section_invites TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.academic_tasks TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.task_progress TO authenticated;

DROP POLICY IF EXISTS academic_professor_requests_read ON public.academic_professor_requests;
CREATE POLICY academic_professor_requests_read ON public.academic_professor_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_academic_admin());
DROP POLICY IF EXISTS academic_professor_requests_submit ON public.academic_professor_requests;
CREATE POLICY academic_professor_requests_submit ON public.academic_professor_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND status = 'pending');

DROP POLICY IF EXISTS academic_sections_read ON public.academic_sections;
CREATE POLICY academic_sections_read ON public.academic_sections
  FOR SELECT TO authenticated USING (public.can_view_academic_section(id));
DROP POLICY IF EXISTS academic_sections_create ON public.academic_sections;
CREATE POLICY academic_sections_create ON public.academic_sections
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.is_academic_professor());
DROP POLICY IF EXISTS academic_sections_update ON public.academic_sections;
CREATE POLICY academic_sections_update ON public.academic_sections
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND public.is_academic_professor())
  WITH CHECK (owner_id = auth.uid() AND public.is_academic_professor());
DROP POLICY IF EXISTS academic_sections_delete ON public.academic_sections;
CREATE POLICY academic_sections_delete ON public.academic_sections
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND public.is_academic_professor());

DROP POLICY IF EXISTS section_members_read ON public.section_members;
CREATE POLICY section_members_read ON public.section_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.owns_academic_section(section_id));
DROP POLICY IF EXISTS section_members_leave ON public.section_members;
CREATE POLICY section_members_leave ON public.section_members
  FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS section_invites_read ON public.section_invites;
CREATE POLICY section_invites_read ON public.section_invites
  FOR SELECT TO authenticated USING (public.owns_academic_section(section_id));

DROP POLICY IF EXISTS academic_tasks_read ON public.academic_tasks;
CREATE POLICY academic_tasks_read ON public.academic_tasks
  FOR SELECT TO authenticated USING (public.can_view_academic_section(section_id));
DROP POLICY IF EXISTS academic_tasks_create ON public.academic_tasks;
CREATE POLICY academic_tasks_create ON public.academic_tasks
  FOR INSERT TO authenticated
  WITH CHECK (created_by = auth.uid() AND public.owns_academic_section(section_id));
DROP POLICY IF EXISTS academic_tasks_update ON public.academic_tasks;
CREATE POLICY academic_tasks_update ON public.academic_tasks
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid() AND public.owns_academic_section(section_id))
  WITH CHECK (created_by = auth.uid() AND public.owns_academic_section(section_id));
DROP POLICY IF EXISTS academic_tasks_delete ON public.academic_tasks;
CREATE POLICY academic_tasks_delete ON public.academic_tasks
  FOR DELETE TO authenticated
  USING (created_by = auth.uid() AND public.owns_academic_section(section_id));

DROP POLICY IF EXISTS task_progress_read_own ON public.task_progress;
CREATE POLICY task_progress_read_own ON public.task_progress
  FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS task_progress_create_own ON public.task_progress;
CREATE POLICY task_progress_create_own ON public.task_progress
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.academic_tasks t
      JOIN public.section_members m ON m.section_id = t.section_id
      WHERE t.id = task_id AND m.user_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS task_progress_update_own ON public.task_progress;
CREATE POLICY task_progress_update_own ON public.task_progress
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.academic_tasks t
      JOIN public.section_members m ON m.section_id = t.section_id
      WHERE t.id = task_id AND m.user_id = auth.uid()
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.academic_tasks t
      JOIN public.section_members m ON m.section_id = t.section_id
      WHERE t.id = task_id AND m.user_id = auth.uid()
    )
  );

REVOKE ALL ON FUNCTION public.is_academic_admin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_academic_professor() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.owns_academic_section(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.can_view_academic_section(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_academic_professor_access() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_academic_section(TEXT, SMALLINT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_academic_invite(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_academic_invite(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_academic_section(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_academic_section_roster(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_professor_access_requests() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_professor_access_request(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_academic_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_academic_professor() TO authenticated;
GRANT EXECUTE ON FUNCTION public.owns_academic_section(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_academic_section(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_academic_professor_access() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_academic_section(TEXT, SMALLINT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_academic_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_academic_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_academic_section(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_academic_section_roster(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_professor_access_requests() TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_professor_access_request(UUID, BOOLEAN) TO authenticated;

COMMIT;
