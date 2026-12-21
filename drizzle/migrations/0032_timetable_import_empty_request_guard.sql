CREATE OR REPLACE FUNCTION public.import_timetable_draft_allocations(p_draft_id uuid, p_rows jsonb, p_replace boolean DEFAULT false)
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE v_count integer; v_row jsonb;
BEGIN
  p_replace := COALESCE(p_replace, false);
  PERFORM 1 FROM public.timetable_drafts WHERE id = p_draft_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Varianta nu există sau nu ai acces.'; END IF;
  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Importul trebuie să conțină între 1 și 1000 de încadrări.';
  END IF;
  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF NOT EXISTS (SELECT 1 FROM public.timetable_draft_classes WHERE draft_id=p_draft_id AND id=(v_row->>'draft_class_id')::uuid)
      OR length(btrim(COALESCE(v_row->>'subject',''))) NOT BETWEEN 1 AND 200
      OR COALESCE((v_row->>'weekly_hours')::numeric,0) NOT BETWEEN 1 AND 20
      OR (v_row->>'weekly_hours')::numeric <> trunc((v_row->>'weekly_hours')::numeric) THEN
      RAISE EXCEPTION 'Clasă, disciplină sau număr de ore invalid.';
    END IF;
    IF v_row->>'draft_teacher_id' IS NOT NULL AND NOT EXISTS
      (SELECT 1 FROM public.timetable_draft_teachers WHERE draft_id=p_draft_id AND id=(v_row->>'draft_teacher_id')::uuid) THEN
      RAISE EXCEPTION 'Profesorul nu aparține variantei.';
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(link_key text,weekly_hours integer)
    WHERE nullif(btrim(link_key),'') IS NOT NULL GROUP BY btrim(link_key) HAVING count(*)<2 OR count(DISTINCT weekly_hours)>1) THEN
    RAISE EXCEPTION 'Un cuplaj trebuie să aibă cel puțin două rânduri cu același număr de ore.';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(draft_class_id uuid,subject text,draft_teacher_id uuid,is_group boolean)
    GROUP BY draft_class_id,lower(btrim(subject)),draft_teacher_id,COALESCE(is_group,false) HAVING count(*)>1) THEN
    RAISE EXCEPTION 'Importul conține încadrări duplicate.';
  END IF;
  IF NOT p_replace AND EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(draft_class_id uuid,subject text,draft_teacher_id uuid,is_group boolean)
    JOIN public.timetable_draft_allocations a ON a.draft_id=p_draft_id AND a.draft_class_id=r.draft_class_id
    AND lower(btrim(a.subject))=lower(btrim(r.subject)) AND a.draft_teacher_id IS NOT DISTINCT FROM r.draft_teacher_id
    AND a.is_group=COALESCE(r.is_group,false)) THEN
    RAISE EXCEPTION 'Unele încadrări există deja. Elimină duplicatele sau alege înlocuirea.';
  END IF;
  IF p_replace THEN DELETE FROM public.timetable_draft_allocations WHERE draft_id=p_draft_id; END IF;
  WITH rows AS MATERIALIZED (
    SELECT *,nullif(btrim(link_key),'') AS lk FROM jsonb_to_recordset(p_rows)
    AS r(draft_class_id uuid,subject text,weekly_hours integer,draft_teacher_id uuid,is_group boolean,link_key text)
  ), links AS MATERIALIZED (SELECT lk,gen_random_uuid() id FROM rows WHERE lk IS NOT NULL GROUP BY lk)
  INSERT INTO public.timetable_draft_allocations(draft_id,draft_class_id,subject,weekly_hours,draft_teacher_id,is_group,link_id,origin,teacher_state)
  SELECT p_draft_id,r.draft_class_id,btrim(r.subject),r.weekly_hours,r.draft_teacher_id,
    COALESCE(r.is_group,false) OR (r.lk IS NOT NULL AND (SELECT count(*) FROM rows o WHERE o.lk=r.lk AND o.draft_class_id=r.draft_class_id)>1),
    l.id,'manual','confirmed' FROM rows r LEFT JOIN links l ON l.lk=r.lk;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  RETURN v_count;
END; $$;
REVOKE ALL ON FUNCTION public.import_timetable_draft_allocations(uuid,jsonb,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.import_timetable_draft_allocations(uuid,jsonb,boolean) TO authenticated;
