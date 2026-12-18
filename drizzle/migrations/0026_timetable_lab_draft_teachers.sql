CREATE TABLE public.timetable_draft_teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  weekly_hours integer NOT NULL DEFAULT 0 CHECK (weekly_hours BETWEEN 0 AND 60),
  max_days smallint CHECK (max_days IS NULL OR max_days BETWEEN 1 AND 5),
  available_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}'
    CONSTRAINT timetable_draft_teachers_days_valid
    CHECK (cardinality(available_days) >= 1 AND available_days <@ '{1,2,3,4,5}'::smallint[]),
  first_period smallint CHECK (first_period IS NULL OR first_period BETWEEN 1 AND 12),
  last_period smallint CHECK (last_period IS NULL OR last_period BETWEEN 1 AND 12),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draft_id, teacher_id),
  CONSTRAINT timetable_draft_teachers_interval_valid
    CHECK (first_period IS NULL OR last_period IS NULL OR first_period <= last_period)
);
CREATE INDEX timetable_draft_teachers_teacher_idx ON public.timetable_draft_teachers (teacher_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_draft_teachers TO authenticated;
GRANT ALL ON public.timetable_draft_teachers TO service_role;

ALTER TABLE public.timetable_draft_teachers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage timetable draft teachers" ON public.timetable_draft_teachers FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TRIGGER timetable_draft_teachers_set_updated_at BEFORE UPDATE ON public.timetable_draft_teachers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER timetable_draft_teachers_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_teachers
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();

-- Adds to a draft the teachers found in the existing timetable of the draft's year,
-- with their weekly hours. A lesson held for two coupled classes counts once.
-- Runs as the caller, so the admin-only policy above decides who may use it.
CREATE OR REPLACE FUNCTION public.seed_timetable_draft_teachers(p_draft_id uuid)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_year text;
  v_added integer;
BEGIN
  SELECT academic_year INTO v_year FROM public.timetable_drafts WHERE id = p_draft_id;
  IF v_year IS NULL THEN
    RAISE EXCEPTION 'timetable_draft_not_found';
  END IF;

  INSERT INTO public.timetable_draft_teachers (draft_id, teacher_id, weekly_hours)
  SELECT p_draft_id, x.teacher_id, x.hours
  FROM (
    SELECT t.teacher_id, count(DISTINCT (e.day_of_week, e.period))::integer AS hours
    FROM public.schedule_entries e
    JOIN public.class_schedules s ON s.id = e.schedule_id
    CROSS JOIN LATERAL unnest(e.teacher_ids) AS t(teacher_id)
    WHERE s.academic_year = v_year
    GROUP BY t.teacher_id
  ) x
  JOIN public.profiles p ON p.id = x.teacher_id
  ON CONFLICT (draft_id, teacher_id) DO NOTHING;

  GET DIAGNOSTICS v_added = ROW_COUNT;
  RETURN v_added;
END;
$$;
REVOKE ALL ON FUNCTION public.seed_timetable_draft_teachers(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_timetable_draft_teachers(uuid) TO authenticated, service_role;