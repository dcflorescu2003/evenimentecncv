CREATE TABLE public.timetable_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  academic_year text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'archived')),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.timetable_draft_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
  source_room_id uuid REFERENCES public.vr_rooms(id) ON DELETE SET NULL,
  name text NOT NULL CHECK (length(btrim(name)) > 0),
  room_type text NOT NULL DEFAULT 'standard'
    CHECK (room_type IN ('standard', 'small_group', 'laboratory', 'it_lab', 'sport', 'other')),
  capacity integer CHECK (capacity IS NULL OR capacity BETWEEN 1 AND 500),
  max_simultaneous_classes integer NOT NULL DEFAULT 1 CHECK (max_simultaneous_classes BETWEEN 1 AND 4),
  allows_floating boolean NOT NULL DEFAULT false,
  use_in_timetable boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draft_id, id)
);
CREATE UNIQUE INDEX timetable_draft_rooms_name_key ON public.timetable_draft_rooms (draft_id, lower(btrim(name)));
CREATE INDEX timetable_draft_rooms_source_room_idx ON public.timetable_draft_rooms (source_room_id);

CREATE TABLE public.timetable_draft_classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  shift smallint NOT NULL DEFAULT 1 CHECK (shift IN (1, 2)),
  is_floating boolean NOT NULL DEFAULT false,
  base_room_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draft_id, class_id),
  CONSTRAINT timetable_draft_classes_base_room_fk
    FOREIGN KEY (draft_id, base_room_id) REFERENCES public.timetable_draft_rooms (draft_id, id)
    ON DELETE SET NULL (base_room_id),
  CONSTRAINT timetable_draft_classes_floating_no_room CHECK (NOT is_floating OR base_room_id IS NULL)
);
CREATE UNIQUE INDEX timetable_draft_classes_room_shift_key
  ON public.timetable_draft_classes (draft_id, base_room_id, shift) WHERE base_room_id IS NOT NULL;
CREATE INDEX timetable_draft_classes_class_idx ON public.timetable_draft_classes (class_id);
CREATE INDEX timetable_draft_classes_base_room_idx ON public.timetable_draft_classes (base_room_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_drafts, public.timetable_draft_rooms, public.timetable_draft_classes TO authenticated;
GRANT ALL ON public.timetable_drafts, public.timetable_draft_rooms, public.timetable_draft_classes TO service_role;

ALTER TABLE public.timetable_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable_draft_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable_draft_classes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage timetable drafts" ON public.timetable_drafts FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins manage timetable draft rooms" ON public.timetable_draft_rooms FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
CREATE POLICY "Admins manage timetable draft classes" ON public.timetable_draft_classes FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TRIGGER timetable_drafts_set_updated_at BEFORE UPDATE ON public.timetable_drafts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER timetable_draft_rooms_set_updated_at BEFORE UPDATE ON public.timetable_draft_rooms
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER timetable_draft_classes_set_updated_at BEFORE UPDATE ON public.timetable_draft_classes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Creates a draft with its rooms and class setup in one transaction.
-- Runs as the caller, so the admin-only policies above decide who may use it.
CREATE OR REPLACE FUNCTION public.create_timetable_draft(
  p_name text, p_academic_year text, p_rooms jsonb, p_classes jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_draft uuid;
BEGIN
  INSERT INTO public.timetable_drafts (name, academic_year, created_by)
  VALUES (btrim(p_name), p_academic_year, auth.uid())
  RETURNING id INTO v_draft;

  INSERT INTO public.timetable_draft_rooms
    (draft_id, source_room_id, name, room_type, capacity, max_simultaneous_classes, allows_floating, use_in_timetable)
  SELECT v_draft, r.source_room_id, btrim(r.name), r.room_type, r.capacity,
         COALESCE(r.max_simultaneous_classes, 1), COALESCE(r.allows_floating, false), COALESCE(r.use_in_timetable, true)
  FROM jsonb_to_recordset(COALESCE(p_rooms, '[]'::jsonb)) AS r(
    source_room_id uuid, name text, room_type text, capacity integer,
    max_simultaneous_classes integer, allows_floating boolean, use_in_timetable boolean);

  INSERT INTO public.timetable_draft_classes (draft_id, class_id, shift, is_floating, base_room_id)
  SELECT v_draft, c.class_id, COALESCE(c.shift, 1), COALESCE(c.is_floating, false), dr.id
  FROM jsonb_to_recordset(COALESCE(p_classes, '[]'::jsonb)) AS c(
    class_id uuid, shift smallint, is_floating boolean, base_room_name text)
  LEFT JOIN public.timetable_draft_rooms dr
    ON dr.draft_id = v_draft AND lower(btrim(dr.name)) = lower(btrim(c.base_room_name));

  RETURN v_draft;
END;
$$;
REVOKE ALL ON FUNCTION public.create_timetable_draft(text, text, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_timetable_draft(text, text, jsonb, jsonb) TO authenticated, service_role;

-- Active students per class, counted in SQL under the caller's own access rules.
CREATE OR REPLACE FUNCTION public.get_class_student_counts(p_academic_year text)
RETURNS TABLE (class_id uuid, student_count integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT a.class_id, count(*)::integer
  FROM public.student_class_assignments a
  JOIN public.profiles p ON p.id = a.student_id AND p.is_active
  WHERE a.academic_year = p_academic_year
  GROUP BY a.class_id;
$$;
REVOKE ALL ON FUNCTION public.get_class_student_counts(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_student_counts(text) TO authenticated, service_role;