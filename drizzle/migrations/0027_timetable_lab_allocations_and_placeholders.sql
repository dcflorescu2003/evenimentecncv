ALTER TABLE public.timetable_draft_teachers ALTER COLUMN teacher_id DROP NOT NULL;
ALTER TABLE public.timetable_draft_teachers ADD COLUMN placeholder_name text;
ALTER TABLE public.timetable_draft_teachers
  ADD CONSTRAINT timetable_draft_teachers_person_or_placeholder
  CHECK ((teacher_id IS NULL) <> (placeholder_name IS NULL)
         AND (placeholder_name IS NULL OR length(btrim(placeholder_name)) > 0));
CREATE UNIQUE INDEX timetable_draft_teachers_placeholder_key
  ON public.timetable_draft_teachers (draft_id, lower(btrim(placeholder_name))) WHERE placeholder_name IS NOT NULL;
ALTER TABLE public.timetable_draft_teachers
  ADD CONSTRAINT timetable_draft_teachers_draft_id_id_key UNIQUE (draft_id, id);
ALTER TABLE public.timetable_draft_classes
  ADD CONSTRAINT timetable_draft_classes_draft_id_id_key UNIQUE (draft_id, id);

CREATE TABLE public.timetable_draft_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
  draft_class_id uuid NOT NULL,
  subject text NOT NULL CHECK (length(btrim(subject)) > 0),
  weekly_hours smallint NOT NULL
    CONSTRAINT timetable_draft_allocations_hours_valid CHECK (weekly_hours BETWEEN 1 AND 20),
  -- true: only part of the class attends (a group)
  is_group boolean NOT NULL DEFAULT false,
  -- rows sharing a link are held at the same time (coupled lessons)
  link_id uuid,
  draft_teacher_id uuid,
  teacher_state text NOT NULL DEFAULT 'confirmed' CHECK (teacher_state IN ('confirmed', 'suggested')),
  origin text NOT NULL DEFAULT 'manual'
    CHECK (origin IN ('manual', 'timetable', 'continuity', 'new_cycle', 'same_level')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT timetable_draft_allocations_class_fk
    FOREIGN KEY (draft_id, draft_class_id) REFERENCES public.timetable_draft_classes (draft_id, id) ON DELETE CASCADE,
  CONSTRAINT timetable_draft_allocations_teacher_fk
    FOREIGN KEY (draft_id, draft_teacher_id) REFERENCES public.timetable_draft_teachers (draft_id, id)
    ON DELETE SET NULL (draft_teacher_id)
);
CREATE INDEX timetable_draft_allocations_draft_idx ON public.timetable_draft_allocations (draft_id);
CREATE INDEX timetable_draft_allocations_class_idx ON public.timetable_draft_allocations (draft_class_id);
CREATE INDEX timetable_draft_allocations_teacher_idx ON public.timetable_draft_allocations (draft_teacher_id);
CREATE INDEX timetable_draft_allocations_link_idx ON public.timetable_draft_allocations (link_id) WHERE link_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_draft_allocations TO authenticated;
GRANT ALL ON public.timetable_draft_allocations TO service_role;

ALTER TABLE public.timetable_draft_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage timetable draft allocations" ON public.timetable_draft_allocations FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TRIGGER timetable_draft_allocations_set_updated_at BEFORE UPDATE ON public.timetable_draft_allocations
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER timetable_draft_allocations_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_allocations
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();

-- Replaces a draft's allocations in one transaction and adds the teachers it still lacks.
-- Runs as the caller, so the admin-only policies decide who may use it.
CREATE OR REPLACE FUNCTION public.replace_timetable_draft_allocations(p_draft_id uuid, p_rows jsonb)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_added integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.timetable_drafts WHERE id = p_draft_id) THEN
    RAISE EXCEPTION 'timetable_draft_not_found';
  END IF;

  DELETE FROM public.timetable_draft_allocations WHERE draft_id = p_draft_id;

  INSERT INTO public.timetable_draft_teachers (draft_id, teacher_id)
  SELECT DISTINCT p_draft_id, r.teacher_id
  FROM jsonb_to_recordset(COALESCE(p_rows, '[]'::jsonb)) AS r(teacher_id uuid)
  JOIN public.profiles p ON p.id = r.teacher_id
  ON CONFLICT (draft_id, teacher_id) DO NOTHING;

  WITH rows AS (
    SELECT * FROM jsonb_to_recordset(COALESCE(p_rows, '[]'::jsonb)) AS r(
      class_id uuid, subject text, weekly_hours smallint, is_group boolean,
      link_key text, teacher_id uuid, teacher_state text, origin text)
  ), links AS MATERIALIZED (
    SELECT k.link_key, gen_random_uuid() AS id
    FROM (SELECT DISTINCT link_key FROM rows WHERE link_key IS NOT NULL) k
  )
  INSERT INTO public.timetable_draft_allocations
    (draft_id, draft_class_id, subject, weekly_hours, is_group, link_id, draft_teacher_id, teacher_state, origin)
  SELECT p_draft_id, dc.id, btrim(r.subject), r.weekly_hours, COALESCE(r.is_group, false), l.id, dt.id,
         CASE WHEN dt.id IS NULL THEN 'confirmed' ELSE COALESCE(r.teacher_state, 'confirmed') END,
         COALESCE(r.origin, 'manual')
  FROM rows r
  JOIN public.timetable_draft_classes dc ON dc.draft_id = p_draft_id AND dc.class_id = r.class_id
  LEFT JOIN links l ON l.link_key = r.link_key
  LEFT JOIN public.timetable_draft_teachers dt ON dt.draft_id = p_draft_id AND dt.teacher_id = r.teacher_id;

  GET DIAGNOSTICS v_added = ROW_COUNT;
  RETURN v_added;
END;
$$;
REVOKE ALL ON FUNCTION public.replace_timetable_draft_allocations(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.replace_timetable_draft_allocations(uuid, jsonb) TO authenticated, service_role;

-- Gives a placeholder post (substitute teacher) to a real person: the post's lessons become theirs.
-- If the person is already in the draft, the lessons move to them and the post is removed.
CREATE OR REPLACE FUNCTION public.assign_timetable_draft_placeholder(p_placeholder_id uuid, p_teacher_id uuid)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_draft uuid;
  v_existing uuid;
BEGIN
  SELECT draft_id INTO v_draft FROM public.timetable_draft_teachers
  WHERE id = p_placeholder_id AND placeholder_name IS NOT NULL
  FOR UPDATE;
  IF v_draft IS NULL THEN
    RAISE EXCEPTION 'timetable_draft_placeholder_not_found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_teacher_id) THEN
    RAISE EXCEPTION 'timetable_draft_person_not_found';
  END IF;

  SELECT id INTO v_existing FROM public.timetable_draft_teachers
  WHERE draft_id = v_draft AND teacher_id = p_teacher_id;

  IF v_existing IS NOT NULL THEN
    UPDATE public.timetable_draft_allocations SET draft_teacher_id = v_existing
    WHERE draft_id = v_draft AND draft_teacher_id = p_placeholder_id;
    DELETE FROM public.timetable_draft_teachers WHERE id = p_placeholder_id;
    RETURN v_existing;
  END IF;

  UPDATE public.timetable_draft_teachers SET teacher_id = p_teacher_id, placeholder_name = NULL
  WHERE id = p_placeholder_id;
  RETURN p_placeholder_id;
END;
$$;
REVOKE ALL ON FUNCTION public.assign_timetable_draft_placeholder(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assign_timetable_draft_placeholder(uuid, uuid) TO authenticated, service_role;