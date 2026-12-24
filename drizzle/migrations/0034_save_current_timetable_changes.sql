CREATE OR REPLACE FUNCTION public.save_current_timetable_changes(p_changes jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n integer;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Doar administratorul poate modifica orarul curent';
  END IF;
  IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' THEN
    RAISE EXCEPTION 'Modificările orarului trebuie să fie o listă';
  END IF;
  IF jsonb_array_length(p_changes) = 0 THEN
    RETURN 0;
  END IF;
  IF jsonb_array_length(p_changes) > 2000 THEN
    RAISE EXCEPTION 'Prea multe modificări într-o singură salvare';
  END IF;

  DROP TABLE IF EXISTS pg_temp._current_timetable_changes;
  CREATE TEMP TABLE _current_timetable_changes ON COMMIT DROP AS
  SELECT
    se.id,
    se.schedule_id,
    (j.value->>'day_of_week')::integer AS day_of_week,
    (j.value->>'period')::integer AS period,
    j.value->>'room' AS room,
    se.subject,
    se.teacher_name,
    se.teacher_ids,
    se.created_at
  FROM jsonb_array_elements(p_changes) AS j(value)
  JOIN public.schedule_entries se ON se.id = (j.value->>'id')::uuid;

  IF (SELECT count(*) FROM _current_timetable_changes) <> jsonb_array_length(p_changes) THEN
    RAISE EXCEPTION 'Una dintre ore nu mai există. Reîncarcă orarul.';
  END IF;
  IF (SELECT count(*) FROM _current_timetable_changes) <> (SELECT count(DISTINCT id) FROM _current_timetable_changes) THEN
    RAISE EXCEPTION 'Aceeași oră apare de mai multe ori în modificări';
  END IF;

  DELETE FROM public.schedule_entries se
  USING _current_timetable_changes c
  WHERE se.id = c.id;

  INSERT INTO public.schedule_entries (id, schedule_id, day_of_week, period, subject, teacher_name, room, teacher_ids, created_at)
  SELECT id, schedule_id, day_of_week, period, subject, teacher_name, room, teacher_ids, created_at
  FROM _current_timetable_changes;

  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END;
$$;

REVOKE ALL ON FUNCTION public.save_current_timetable_changes(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_current_timetable_changes(jsonb) TO authenticated, service_role;