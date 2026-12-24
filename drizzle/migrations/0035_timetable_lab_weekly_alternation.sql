ALTER TABLE public.timetable_draft_allocations ADD COLUMN alternating boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.timetable_draft_allocations.alternating IS 'Coupled rows (same link_id) that rotate weekly (week A / week B) instead of running as groups.';

-- A normal (simultaneous) coupling is never an alternation.
CREATE OR REPLACE FUNCTION public.link_timetable_draft_allocations(p_draft_id uuid, p_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_all uuid[];
  v_link uuid;
BEGIN
  IF (SELECT count(DISTINCT x) FROM unnest(COALESCE(p_ids, '{}'::uuid[])) AS x) < 2 THEN
    RAISE EXCEPTION 'timetable_draft_link_too_few';
  END IF;

  PERFORM 1 FROM public.timetable_draft_allocations WHERE draft_id = p_draft_id ORDER BY id FOR UPDATE;

  IF (SELECT count(*) FROM public.timetable_draft_allocations WHERE draft_id = p_draft_id AND id = ANY (p_ids))
     <> (SELECT count(DISTINCT x) FROM unnest(p_ids) AS x) THEN
    RAISE EXCEPTION 'timetable_draft_allocation_not_found';
  END IF;

  SELECT array_agg(a.id) INTO v_all
  FROM public.timetable_draft_allocations a
  WHERE a.draft_id = p_draft_id
    AND (a.id = ANY (p_ids) OR a.link_id IN (
      SELECT s.link_id FROM public.timetable_draft_allocations s
      WHERE s.draft_id = p_draft_id AND s.id = ANY (p_ids) AND s.link_id IS NOT NULL));

  IF (SELECT count(DISTINCT weekly_hours) FROM public.timetable_draft_allocations WHERE id = ANY (v_all)) > 1 THEN
    RAISE EXCEPTION 'timetable_draft_link_hours_differ';
  END IF;

  SELECT link_id INTO v_link FROM public.timetable_draft_allocations
  WHERE id = ANY (v_all) AND link_id IS NOT NULL ORDER BY link_id LIMIT 1;
  v_link := COALESCE(v_link, gen_random_uuid());

  UPDATE public.timetable_draft_allocations a
  SET link_id = v_link,
      alternating = false,
      is_group = a.is_group OR (
        SELECT count(*) FROM public.timetable_draft_allocations o
        WHERE o.id = ANY (v_all) AND o.draft_class_id = a.draft_class_id) > 1
  WHERE a.id = ANY (v_all);

  RETURN v_link;
END;
$$;

-- Weekly alternation: 1 or 2 classes, exactly 2 subjects, each class has both once,
-- one teacher per subject, and two classes need two different teachers.
CREATE OR REPLACE FUNCTION public.set_timetable_draft_alternation(p_draft_id uuid, p_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_all uuid[];
  v_link uuid;
  v record;
BEGIN
  PERFORM 1 FROM public.timetable_draft_allocations WHERE draft_id = p_draft_id ORDER BY id FOR UPDATE;

  SELECT array_agg(a.id) INTO v_all
  FROM public.timetable_draft_allocations a
  WHERE a.draft_id = p_draft_id
    AND (a.id = ANY (p_ids) OR a.link_id IN (
      SELECT s.link_id FROM public.timetable_draft_allocations s
      WHERE s.draft_id = p_draft_id AND s.id = ANY (p_ids) AND s.link_id IS NOT NULL));

  SELECT count(*) AS n,
         count(DISTINCT draft_class_id) AS classes,
         count(DISTINCT lower(btrim(subject))) AS subjects,
         count(DISTINCT (draft_class_id, lower(btrim(subject)))) AS class_subjects,
         count(DISTINCT (lower(btrim(subject)), COALESCE(draft_teacher_id::text, ''))) AS subject_teachers,
         count(DISTINCT draft_teacher_id) AS teachers,
         count(draft_teacher_id) AS assigned,
         count(DISTINCT weekly_hours) AS hour_values
  INTO v
  FROM public.timetable_draft_allocations WHERE id = ANY (v_all);

  IF v.hour_values > 1 THEN RAISE EXCEPTION 'timetable_draft_link_hours_differ'; END IF;
  IF v.classes NOT BETWEEN 1 AND 2 OR v.subjects <> 2 OR v.n <> 2 * v.classes OR v.class_subjects <> v.n
     OR v.subject_teachers <> 2 OR (v.classes = 2 AND v.assigned = v.n AND v.teachers <> 2) THEN
    RAISE EXCEPTION 'timetable_draft_alternation_invalid';
  END IF;

  SELECT link_id INTO v_link FROM public.timetable_draft_allocations
  WHERE id = ANY (v_all) AND link_id IS NOT NULL ORDER BY link_id LIMIT 1;
  v_link := COALESCE(v_link, gen_random_uuid());

  UPDATE public.timetable_draft_allocations
  SET link_id = v_link, alternating = true, is_group = false
  WHERE id = ANY (v_all);

  RETURN v_link;
END;
$$;
REVOKE ALL ON FUNCTION public.set_timetable_draft_alternation(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_timetable_draft_alternation(uuid, uuid[]) TO authenticated, service_role;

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
      link_key text, teacher_id uuid, teacher_state text, origin text, alternating boolean)
  ), links AS MATERIALIZED (
    SELECT k.link_key, gen_random_uuid() AS id
    FROM (SELECT DISTINCT link_key FROM rows WHERE link_key IS NOT NULL) k
  )
  INSERT INTO public.timetable_draft_allocations
    (draft_id, draft_class_id, subject, weekly_hours, is_group, link_id, draft_teacher_id, teacher_state, origin, alternating)
  SELECT p_draft_id, dc.id, btrim(r.subject), r.weekly_hours, COALESCE(r.is_group, false), l.id, dt.id,
         CASE WHEN dt.id IS NULL THEN 'confirmed' ELSE COALESCE(r.teacher_state, 'confirmed') END,
         COALESCE(r.origin, 'manual'), l.id IS NOT NULL AND COALESCE(r.alternating, false)
  FROM rows r
  JOIN public.timetable_draft_classes dc ON dc.draft_id = p_draft_id AND dc.class_id = r.class_id
  LEFT JOIN links l ON l.link_key = r.link_key
  LEFT JOIN public.timetable_draft_teachers dt ON dt.draft_id = p_draft_id AND dt.teacher_id = r.teacher_id;

  GET DIAGNOSTICS v_added = ROW_COUNT;
  RETURN v_added;
END;
$$;

-- Music + art couplings already in the lab rotate weekly.
WITH arts AS (
  SELECT link_id
  FROM public.timetable_draft_allocations
  WHERE link_id IS NOT NULL
  GROUP BY link_id
  HAVING bool_or(subject ILIKE '%muzic%') AND bool_or(subject ILIKE '%plastic%' OR subject ILIKE '%desen%')
     AND count(DISTINCT lower(btrim(subject))) = 2
     AND count(DISTINCT draft_class_id) <= 2
     AND count(*) = 2 * count(DISTINCT draft_class_id)
     AND count(DISTINCT (draft_class_id, lower(btrim(subject)))) = count(*)
     AND count(DISTINCT (lower(btrim(subject)), COALESCE(draft_teacher_id::text, ''))) = 2
     AND count(DISTINCT weekly_hours) = 1
     AND (count(DISTINCT draft_class_id) = 1 OR count(DISTINCT draft_teacher_id) = 2)
)
UPDATE public.timetable_draft_allocations a
SET alternating = true, is_group = false
WHERE a.link_id IN (SELECT link_id FROM arts);