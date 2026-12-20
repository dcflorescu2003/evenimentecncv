ALTER TABLE public.vr_materials ADD COLUMN is_cncv boolean NOT NULL DEFAULT false;
CREATE INDEX vr_materials_cncv_name_idx ON public.vr_materials (name, id) WHERE is_cncv;
COMMENT ON COLUMN public.vr_materials.is_cncv IS 'Resursă creată de Colegiul Național Cantemir-Vodă; disciplina se păstrează separat.';