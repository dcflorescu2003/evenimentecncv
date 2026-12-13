CREATE OR REPLACE FUNCTION public.get_timetable_teacher_names()
RETURNS TABLE (id uuid, first_name text, last_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.id, p.first_name, p.last_name
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND p.id IN (SELECT DISTINCT unnest(e.teacher_ids) FROM public.schedule_entries e);
$$;
REVOKE ALL ON FUNCTION public.get_timetable_teacher_names() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_timetable_teacher_names() TO authenticated;
GRANT ALL ON FUNCTION public.get_timetable_teacher_names() TO service_role;