ALTER POLICY "CSE reads only own feedback forms" ON public.feedback_forms
USING (
  NOT (SELECT public.has_role((SELECT auth.uid()), 'cse'::public.app_role))
  OR (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  OR created_by = (SELECT auth.uid())
);
COMMENT ON POLICY "CSE reads only own feedback forms" ON public.feedback_forms IS
'Compare the current row owner directly: INSERT RETURNING must not query a new row through a stable creator lookup. CSE remains limited to its own forms; admin and non-CSE access is unchanged.';