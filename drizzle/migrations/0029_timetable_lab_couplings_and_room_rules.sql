CREATE TABLE public.timetable_draft_room_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL REFERENCES public.timetable_drafts(id) ON DELETE CASCADE,
  subject text NOT NULL CHECK (length(btrim(subject)) > 0),
  -- which lessons of the subject the rule covers: all, whole-class only, or group lessons only
  lesson_kind text NOT NULL DEFAULT 'any'
    CONSTRAINT timetable_draft_room_rules_kind_valid CHECK (lesson_kind IN ('any', 'whole', 'group')),
  -- true: only in the listed rooms; false: preferably there, otherwise the class's own room
  is_strict boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT timetable_draft_room_rules_draft_id_id_key UNIQUE (draft_id, id)
);
CREATE UNIQUE INDEX timetable_draft_room_rules_subject_key
  ON public.timetable_draft_room_rules (draft_id, lower(btrim(subject)), lesson_kind);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_draft_room_rules TO authenticated;
GRANT ALL ON public.timetable_draft_room_rules TO service_role;
ALTER TABLE public.timetable_draft_room_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage timetable draft room rules" ON public.timetable_draft_room_rules FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TRIGGER timetable_draft_room_rules_set_updated_at BEFORE UPDATE ON public.timetable_draft_room_rules
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER timetable_draft_room_rules_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_room_rules
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();

CREATE TABLE public.timetable_draft_room_rule_rooms (
  rule_id uuid NOT NULL,
  draft_id uuid NOT NULL,
  draft_room_id uuid NOT NULL,
  -- reserve rooms are used only when the main ones are taken
  is_reserve boolean NOT NULL DEFAULT false,
  PRIMARY KEY (rule_id, draft_room_id),
  CONSTRAINT timetable_draft_room_rule_rooms_rule_fk
    FOREIGN KEY (draft_id, rule_id) REFERENCES public.timetable_draft_room_rules (draft_id, id) ON DELETE CASCADE,
  CONSTRAINT timetable_draft_room_rule_rooms_room_fk
    FOREIGN KEY (draft_id, draft_room_id) REFERENCES public.timetable_draft_rooms (draft_id, id) ON DELETE CASCADE
);
CREATE INDEX timetable_draft_room_rule_rooms_rule_idx ON public.timetable_draft_room_rule_rooms (draft_id, rule_id);
CREATE INDEX timetable_draft_room_rule_rooms_room_idx ON public.timetable_draft_room_rule_rooms (draft_id, draft_room_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_draft_room_rule_rooms TO authenticated;
GRANT ALL ON public.timetable_draft_room_rule_rooms TO service_role;
ALTER TABLE public.timetable_draft_room_rule_rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage timetable draft room rule rooms" ON public.timetable_draft_room_rule_rooms FOR ALL TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE TRIGGER timetable_draft_room_rule_rooms_touch_draft AFTER INSERT OR UPDATE OR DELETE ON public.timetable_draft_room_rule_rooms
  FOR EACH ROW EXECUTE FUNCTION public.touch_timetable_draft();

-- Saves a room rule and its rooms in one transaction (new rule when p_rule_id is null).
-- Runs as the caller, so the admin-only policies decide who may use it.
CREATE OR REPLACE FUNCTION public.save_timetable_draft_room_rule(
  p_draft_id uuid, p_rule_id uuid, p_subject text, p_lesson_kind text, p_is_strict boolean,
  p_room_ids uuid[], p_reserve_room_ids uuid[])
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  v_rule uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.timetable_drafts WHERE id = p_draft_id) THEN
    RAISE EXCEPTION 'timetable_draft_not_found';
  END IF;
  IF COALESCE(cardinality(p_room_ids), 0) = 0 THEN
    RAISE EXCEPTION 'timetable_draft_room_rule_no_rooms';
  END IF;

  IF p_rule_id IS NULL THEN
    INSERT INTO public.timetable_draft_room_rules (draft_id, subject, lesson_kind, is_strict)
    VALUES (p_draft_id, btrim(p_subject), COALESCE(p_lesson_kind, 'any'), COALESCE(p_is_strict, true))
    RETURNING id INTO v_rule;
  ELSE
    UPDATE public.timetable_draft_room_rules
    SET subject = btrim(p_subject), lesson_kind = COALESCE(p_lesson_kind, 'any'), is_strict = COALESCE(p_is_strict, true)
    WHERE id = p_rule_id AND draft_id = p_draft_id
    RETURNING id INTO v_rule;
    IF v_rule IS NULL THEN
      RAISE EXCEPTION 'timetable_draft_room_rule_not_found';
    END IF;
    DELETE FROM public.timetable_draft_room_rule_rooms WHERE rule_id = v_rule;
  END IF;

  INSERT INTO public.timetable_draft_room_rule_rooms (rule_id, draft_id, draft_room_id, is_reserve)
  SELECT v_rule, p_draft_id, r.id, false
  FROM (SELECT DISTINCT x AS id FROM unnest(p_room_ids) AS x) r;

  -- a room chosen both as main and as reserve stays a main room
  INSERT INTO public.timetable_draft_room_rule_rooms (rule_id, draft_id, draft_room_id, is_reserve)
  SELECT v_rule, p_draft_id, r.id, true
  FROM (SELECT DISTINCT x AS id FROM unnest(COALESCE(p_reserve_room_ids, '{}'::uuid[])) AS x) r
  WHERE NOT (r.id = ANY (p_room_ids));

  RETURN v_rule;
END;
$$;
REVOKE ALL ON FUNCTION public.save_timetable_draft_room_rule(uuid, uuid, text, text, boolean, uuid[], uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_timetable_draft_room_rule(uuid, uuid, text, text, boolean, uuid[], uuid[]) TO authenticated, service_role;

-- Couples allocations so they are held at the same time. Lessons already coupled to the chosen ones join too.
-- All must have the same weekly hours; when a class appears more than once, its lessons become group lessons.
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

  -- lock the whole draft's allocations in a stable order, so two couplings cannot interleave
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
      is_group = a.is_group OR (
        SELECT count(*) FROM public.timetable_draft_allocations o
        WHERE o.id = ANY (v_all) AND o.draft_class_id = a.draft_class_id) > 1
  WHERE a.id = ANY (v_all);

  RETURN v_link;
END;
$$;
REVOKE ALL ON FUNCTION public.link_timetable_draft_allocations(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.link_timetable_draft_allocations(uuid, uuid[]) TO authenticated, service_role;