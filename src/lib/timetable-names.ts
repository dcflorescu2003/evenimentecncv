import { supabase } from "@/integrations/supabase/client";

const SEP = " / ";

/**
 * Numele salvat în orar → id-ul profesorului, dedus din orele unde fiecare nume are un id.
 * Un nume legat de mai mulți profesori este ambiguu și rămâne nelegat.
 */
export function storedNameToTeacherId(rows: { teacher_name: string | null; teacher_ids: string[] }[]): Map<string, string> {
  const out = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const r of rows) {
    const names = [...new Set((r.teacher_name ?? "").split(SEP).map((n) => n.trim()).filter(Boolean))];
    if (!names.length || names.length !== r.teacher_ids.length) continue;
    names.forEach((n, i) => {
      const prev = out.get(n);
      if (prev && prev !== r.teacher_ids[i]) ambiguous.add(n);
      else out.set(n, r.teacher_ids[i]);
    });
  }
  for (const n of ambiguous) out.delete(n);
  return out;
}

/** Numele curent din cont pentru un nume salvat în orar; fără legătură rămâne textul din orar. */
export function liveTeacherName(stored: string, nameToId: Map<string, string>, profileNames: Map<string, string>): string {
  const id = nameToId.get(stored.trim());
  return (id && profileNames.get(id)) || stored;
}

/** Numele actuale (Nume Prenume) ale profesorilor din orar, pe id; gol dacă citirea eșuează. */
export async function fetchTimetableTeacherNames(): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc("get_timetable_teacher_names");
  const out = new Map<string, string>();
  if (error || !data) return out;
  for (const p of data) out.set(p.id, `${p.last_name} ${p.first_name}`.trim());
  return out;
}
