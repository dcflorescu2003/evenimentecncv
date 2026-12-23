CREATE TABLE public.timetable_draft_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(),
 input_snapshot jsonb NOT NULL CHECK (jsonb_typeof(input_snapshot) = 'object'),
 result jsonb NOT NULL CHECK (jsonb_typeof(result) = 'object'),
 CONSTRAINT timetable_result_size CHECK (octet_length(input_snapshot::text) + octet_length(result::text) <= 5000000)
);
CREATE INDEX timetable_draft_results_draft_created_idx ON public.timetable_draft_results(draft_id, created_at DESC, id);
GRANT SELECT, INSERT, DELETE ON public.timetable_draft_results TO authenticated;
GRANT ALL ON public.timetable_draft_results TO service_role;
ALTER TABLE public.timetable_draft_results ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read generation results" ON public.timetable_draft_results FOR SELECT TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins save generation results" ON public.timetable_draft_results FOR INSERT TO authenticated WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins delete generation results" ON public.timetable_draft_results FOR DELETE TO authenticated USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));