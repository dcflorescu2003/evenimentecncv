CREATE OR REPLACE FUNCTION public.touch_timetable_draft()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  UPDATE public.timetable_drafts SET updated_at = now()
  WHERE id = COALESCE(NEW.draft_id, OLD.draft_id);
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.touch_timetable_draft() FROM PUBLIC, anon;

CREATE TRIGGER timetable_draft_rooms_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_rooms
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();
CREATE TRIGGER timetable_draft_classes_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_classes
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();