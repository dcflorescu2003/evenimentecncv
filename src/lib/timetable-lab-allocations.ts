// Laborator orar: încadrările unei variante (ce disciplină, câte ore, la ce clasă, cu ce profesor).
// Se pornește de la orarul existent; pentru un an nou, profesorii sunt propuși ca sugestii.
import { applySubjectAlias } from "@/lib/schedule-aliases";
import type { SetupIssue } from "@/lib/timetable-lab";

export type AllocationOrigin = "manual" | "timetable" | "continuity" | "new_cycle" | "same_level";
export type TeacherState = "confirmed" | "suggested";

export const ORIGIN_LABELS: Record<AllocationOrigin, string> = {
  manual: "Stabilit de mână",
  timetable: "Din orar",
  continuity: "Continuitate",
  new_cycle: "Ciclu nou",
  same_level: "A avut acest nivel",
};

export interface SourceLesson { class_id: string; day: number; period: number; subject: string; teacher_ids: string[] }
export interface SourcePart { class_id: string; subject: string; teacher_id: string | null; is_group: boolean }
/** Ore ținute în același timp: o singură parte = oră obișnuită, mai multe = grupe sau clase cuplate. */
export interface SourceBundle { parts: SourcePart[]; hours: number }

const SEP = "/";
const norm = (s: string) => s.trim().toLowerCase();
const classKey = (grade: number, section: string | null) => `${grade}|${(section ?? "").trim().toUpperCase()}`;

/** Clasa din care vin profesorii la început de an: IX preia de la XII, V de la VIII, restul de la clasa de dedesubt. */
export function previousGrade(grade: number): number {
  if (grade === 9) return 12;
  if (grade === 5) return 8;
  return grade - 1;
}

function partsOf(l: SourceLesson): SourcePart[] {
  const subjects = l.subject.split(SEP).map((s) => applySubjectAlias(s.trim())).filter(Boolean);
  const teachers = l.teacher_ids;
  if (teachers.length <= 1) {
    // un singur profesor (sau niciunul): disciplina rămâne întreagă, chiar dacă numele ei conține „/”
    return [{ class_id: l.class_id, subject: applySubjectAlias(l.subject.trim()), teacher_id: teachers[0] ?? null, is_group: false }];
  }
  return teachers.map((teacher_id, i) => ({
    class_id: l.class_id,
    subject: subjects.length === teachers.length ? subjects[i] : subjects.join(" / "),
    teacher_id, is_group: true,
  }));
}

/**
 * Citește orarul ca listă de încadrări: orele care se țin în același timp (grupe ale aceleiași clase
 * sau clase care împart un profesor) formează un cuplaj, iar numărul de ore este de câte ori apare pe săptămână.
 */
export function buildSourceBundles(lessons: SourceLesson[]): SourceBundle[] {
  const slots = new Map<string, SourcePart[][]>();
  for (const l of lessons) {
    if (!l.subject.trim()) continue;
    const k = `${l.day}|${l.period}`;
    if (!slots.has(k)) slots.set(k, []);
    slots.get(k)!.push(partsOf(l));
  }

  const bundles = new Map<string, SourceBundle>();
  for (const entries of slots.values()) {
    // orele din același interval se leagă dacă au un profesor comun
    const group = entries.map((_, i) => i);
    const find = (i: number): number => (group[i] === i ? i : (group[i] = find(group[i])));
    const byTeacher = new Map<string, number>();
    entries.forEach((parts, i) => {
      for (const p of parts) {
        if (!p.teacher_id) continue;
        const seen = byTeacher.get(p.teacher_id);
        if (seen === undefined) byTeacher.set(p.teacher_id, i);
        else group[find(i)] = find(seen);
      }
    });
    const merged = new Map<number, SourcePart[]>();
    entries.forEach((parts, i) => {
      const root = find(i);
      merged.set(root, [...(merged.get(root) ?? []), ...parts]);
    });
    for (const parts of merged.values()) {
      const sorted = [...parts].sort((a, b) => a.class_id.localeCompare(b.class_id));
      const signature = sorted.map((p) => `${p.class_id}|${norm(p.subject)}|${p.teacher_id ?? ""}|${p.is_group}`).sort().join("§");
      const cur = bundles.get(signature);
      if (cur) cur.hours += 1;
      else bundles.set(signature, { parts: sorted, hours: 1 });
    }
  }
  return [...bundles.values()];
}

export interface LabClassRef { class_id: string; grade: number; section: string | null }
export interface ProposedAllocation {
  class_id: string; subject: string; weekly_hours: number; is_group: boolean;
  link_key: string | null; teacher_id: string | null; teacher_state: TeacherState; origin: AllocationOrigin;
}
/** same = profesorii rămân la aceleași clase ca în orar; next = an școlar nou, profesorii urcă odată cu clasele lor. */
export type ProposalMode = "same" | "next";

/** Profesorii unei clase la o disciplină, de la cel cu cele mai multe ore. */
function rankTeachers(bundles: SourceBundle[]): Map<string, (string | null)[]> {
  const hours = new Map<string, Map<string | null, number>>();
  for (const b of bundles) for (const p of b.parts) {
    const k = `${p.class_id}|${norm(p.subject)}`;
    if (!hours.has(k)) hours.set(k, new Map());
    const m = hours.get(k)!;
    m.set(p.teacher_id, (m.get(p.teacher_id) ?? 0) + b.hours);
  }
  const out = new Map<string, (string | null)[]>();
  // sortarea este stabilă: la ore egale rămâne ordinea din orar
  for (const [k, m] of hours) out.set(k, [...m.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t));
  return out;
}

/**
 * Propune încadrările unei variante pornind de la orarul sursă.
 * Disciplinele și orele unei clase sunt cele ale clasei cu același nume din orarul sursă.
 * La an nou, profesorul vine de la clasa de dedesubt (continuitate) sau, pentru IX și V,
 * de la XII și VIII (ciclu nou); dacă acolo disciplina nu exista, rămâne ca sugestie cel care a avut nivelul.
 */
export function proposeAllocations(input: {
  bundles: SourceBundle[];
  /** clasele din orarul sursă, cu nivelul pe care îl aveau în anul acelui orar */
  sourceClasses: LabClassRef[];
  targetClasses: LabClassRef[];
  mode: ProposalMode;
}): ProposedAllocation[] {
  const { bundles, sourceClasses, targetClasses, mode } = input;
  const sourceById = new Map(sourceClasses.map((c) => [c.class_id, c]));
  const sourceByKey = new Map(sourceClasses.map((c) => [classKey(c.grade, c.section), c.class_id]));
  const targetByKey = new Map(targetClasses.map((c) => [classKey(c.grade, c.section), c]));
  const ranked = rankTeachers(bundles);
  const out: ProposedAllocation[] = [];

  bundles.forEach((bundle, index) => {
    const mapped = bundle.parts.flatMap((part) => {
      const src = sourceById.get(part.class_id);
      const target = src ? targetByKey.get(classKey(src.grade, src.section)) : undefined;
      return target ? [{ part, target }] : [];
    });
    const link_key = mapped.length > 1 ? `c${index}` : null;
    for (const { part, target } of mapped) {
      let teacher_id = part.teacher_id;
      let origin: AllocationOrigin = "timetable";
      let teacher_state: TeacherState = "confirmed";
      if (mode === "next") {
        const subject = norm(part.subject);
        const rank = (ranked.get(`${part.class_id}|${subject}`) ?? []).indexOf(part.teacher_id);
        const predecessor = sourceByKey.get(classKey(previousGrade(target.grade), target.section));
        const fromPredecessor = predecessor ? ranked.get(`${predecessor}|${subject}`)?.[rank] ?? null : null;
        if (fromPredecessor) {
          teacher_id = fromPredecessor;
          origin = target.grade === 9 || target.grade === 5 ? "new_cycle" : "continuity";
          teacher_state = "suggested";
        } else if (part.teacher_id) {
          origin = "same_level";
          teacher_state = "suggested";
        }
      }
      out.push({
        class_id: target.class_id, subject: part.subject, weekly_hours: bundle.hours, is_group: part.is_group,
        link_key, teacher_id, teacher_state, origin,
      });
    }
  });
  return out;
}

export interface AllocationRow {
  id: string; draft_class_id: string; subject: string; weekly_hours: number; is_group: boolean;
  link_id: string | null; draft_teacher_id: string | null; teacher_state: TeacherState; origin: AllocationOrigin;
}

/** Orele pe săptămână ale unui set de încadrări; orele ținute în același timp se numără o singură dată. */
export function sumHours(rows: Pick<AllocationRow, "weekly_hours" | "link_id">[]): number {
  let total = 0;
  const linked = new Map<string, number>();
  for (const r of rows) {
    if (r.link_id) linked.set(r.link_id, Math.max(linked.get(r.link_id) ?? 0, r.weekly_hours));
    else total += r.weekly_hours;
  }
  for (const h of linked.values()) total += h;
  return total;
}

/** Cu ce poate fi cuplată o oră: orele cuplate se țin în același timp, deci au același număr de ore pe săptămână. */
export function couplingCandidates(row: AllocationRow, rows: AllocationRow[]): AllocationRow[] {
  return rows.filter((r) => r.id !== row.id && r.weekly_hours === row.weekly_hours && !(row.link_id && r.link_id === row.link_id));
}

function hoursBy(rows: AllocationRow[], pick: (r: AllocationRow) => string | null): Map<string, number> {
  const groups = new Map<string, AllocationRow[]>();
  for (const r of rows) {
    const k = pick(r);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return new Map([...groups].map(([k, list]) => [k, sumHours(list)]));
}
export const hoursByTeacher = (rows: AllocationRow[]) => hoursBy(rows, (r) => r.draft_teacher_id);
export const hoursByClass = (rows: AllocationRow[]) => hoursBy(rows, (r) => r.draft_class_id);

/** Ce mai are de făcut cel care face orarul la încadrări. */
export function checkAllocations(
  rows: AllocationRow[],
  classes: { id: string; name: string }[],
  teachers: { id: string; name: string; is_placeholder: boolean }[],
): SetupIssue[] {
  if (!rows.length) return [{ level: "warning", text: "Încadrările nu au fost preluate încă în această variantă." }];
  const issues: SetupIssue[] = [];
  let suggested = 0;
  for (const c of classes) {
    const own = rows.filter((r) => r.draft_class_id === c.id);
    if (!own.length) {
      issues.push({ level: "error", text: `${c.name}: nu are nicio disciplină în încadrări.` });
      continue;
    }
    const missing = [...new Set(own.filter((r) => !r.draft_teacher_id).map((r) => r.subject))];
    if (missing.length) {
      issues.push({ level: "error", text: `${c.name}: fără profesor la ${missing.join(", ")}.` });
    }
    suggested += own.filter((r) => r.draft_teacher_id && r.teacher_state === "suggested").length;
  }
  if (suggested) {
    issues.push({ level: "warning", text: `${suggested} ${suggested === 1 ? "sugestie de profesor așteaptă" : "sugestii de profesori așteaptă"} confirmarea.` });
  }
  const hours = hoursByTeacher(rows);
  for (const t of teachers) {
    if (t.is_placeholder && (hours.get(t.id) ?? 0) > 0) {
      issues.push({ level: "warning", text: `${t.name}: post fără persoană, cu ${hours.get(t.id)} ore. Atribuie persoana când apare.` });
    }
  }
  return issues;
}
