CREATE OR REPLACE FUNCTION public.staff_visible_student_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ur.user_id
  FROM public.user_roles ur
  WHERE ur.role = 'student'::public.app_role
    AND EXISTS (
      SELECT 1 FROM public.user_roles me
      WHERE me.user_id = auth.uid()
        AND me.role IN (
          'teacher'::public.app_role,
          'homeroom_teacher'::public.app_role,
          'manager'::public.app_role,
          'admin'::public.app_role
        )
    )
$$;

REVOKE ALL ON FUNCTION public.staff_visible_student_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_visible_student_ids() TO authenticated, service_role;

CREATE POLICY "Staff read all student profiles"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (id IN (SELECT public.staff_visible_student_ids()));

CREATE POLICY "Staff read all student class assignments"
  ON public.student_class_assignments
  FOR SELECT
  TO authenticated
  USING (student_id IN (SELECT public.staff_visible_student_ids()));