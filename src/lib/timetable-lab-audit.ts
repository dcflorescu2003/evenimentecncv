import { checkSetup, type SetupClass, type SetupRoom, type SetupTeacher } from "./timetable-lab";
import { activityKeyOf, alternationProblem, checkAllocations, hoursByClass, hoursByTeacher, type AllocationRow } from "./timetable-lab-allocations";
import { generalPreferredRooms, roomRuleFor, type RoomRule } from "./timetable-lab-room-rules";
import { applySubjectAlias } from "./schedule-aliases";
import { fullNormDailyRule } from "./timetable-lab-quality";

export type AuditTab = "sali" | "clase" | "profesori" | "incadrari" | "reguli";
export interface AuditIssue { id: string; level: "error" | "warning"; text: string; action: string; tab: AuditTab }
export interface AuditInput { rooms: SetupRoom[]; classes: (SetupClass & { id: string })[]; teachers: SetupTeacher[]; allocations: AllocationRow[]; roomRules: RoomRule[] }
export interface AuditLoad { name: string; hours: number; capacity: number; tab: AuditTab }
const norm = (s: string) => applySubjectAlias(s.trim()).toLocaleLowerCase("ro");
const week = Array.from({ length: 60 }, (_, i) => ({ day: Math.floor(i / 12) + 1, period: i % 12 + 1 }));

/** Conservative bounds: no unconfigured morning end time is invented. Afternoon starts at period 4, as in the existing class setup. */
function classAllows(c: SetupClass | undefined, p: number) { return !!c && (c.shift !== 2 || p >= 4); }
function teacherAllows(t: SetupTeacher | undefined, day: number, period: number) {
  return !!t && t.available_days.includes(day) && period >= (t.first_period ?? 1) && period <= (t.last_period ?? 12);
}
/** Maximum bipartite matching. Each room slot hosts one distinct teaching activity, except explicitly multi-class rooms (sport). */
export function canAssignRooms(candidates: string[][], rooms: SetupRoom[]): boolean {
  const slots = rooms.flatMap(r => Array.from({ length: r.max_simultaneous_classes }, (_, i) => `${r.id}|${i}`));
  const owner = new Map<string, number>();
  const visit = (i: number, seen: Set<string>): boolean => {
    for (const slot of slots) {
      const roomId = slot.slice(0, slot.lastIndexOf("|"));
      if (!candidates[i].includes(roomId) || seen.has(slot)) continue;
      seen.add(slot);
      if (!owner.has(slot) || visit(owner.get(slot)!, seen)) { owner.set(slot, i); return true; }
    }
    return false;
  };
  return candidates.every((_, i) => visit(i, new Set()));
}

export function auditTimetable(input: AuditInput) {
  const { rooms, classes, teachers, allocations, roomRules } = input;
  const issues: AuditIssue[] = [], loads: AuditLoad[] = [];
  const add = (level: AuditIssue["level"], text: string, action: string, tab: AuditTab) => {
    if (!issues.some(i => i.text === text)) issues.push({ id: `audit-${issues.length}`, level, text, action, tab });
  };
  for (const i of checkSetup(rooms, classes)) add(i.level, i.text, "Verifică sala de bază, locurile și clasele fără sală proprie.", "clase");
  for (const i of checkAllocations(allocations, classes, teachers.map(t => ({ ...t, is_placeholder: !!t.is_placeholder }))))
    add(i.level, i.text, "Completează încadrările sau confirmă profesorii; posturile pot rămâne fără titular.", "incadrari");
  if (!allocations.length) add("error", "Nu există încadrări de analizat.", "Importă sau preia încadrările înainte de generare.", "incadrari");
  const byClass = new Map(classes.map(c => [c.id, c]));
  const byTeacher = new Map(teachers.map(t => [t.id, t]));
  const teacherHours = hoursByTeacher(allocations), classHours = hoursByClass(allocations);
  const usable = rooms.filter(r => r.use_in_timetable);
  for (const c of classes) {
    const hours = classHours.get(c.id) ?? 0;
    const capacity = week.filter(s => classAllows(c, s.period)).length;
    loads.push({ name: c.name, hours, capacity, tab: "clase" });
    if (hours > capacity) add("error", `${c.name}: ${hours} ore depășesc cele ${capacity} intervale săptămânale disponibile.`, "Verifică schimbul și totalul orelor; cuplajele se numără o singură dată.", "incadrari");
  }
  for (const t of teachers) {
    const hours = teacherHours.get(t.id) ?? 0;
    const days = new Set(t.available_days).size;
    const hardDays = Math.min(days, t.max_days ?? days);
    const perDay = Math.min(fullNormDailyRule(t) ? 6 : 12, Math.max(0, (t.last_period ?? 12) - (t.first_period ?? 1) + 1));
    const capacity = hardDays * perDay;
    loads.push({ name: t.name, hours, capacity, tab: "profesori" });
    if (hours > capacity) add("error", `${t.name}: ${hours} ore nu încap în ${hardDays} zile × ${perDay} intervale.`, "Bifează mai multe zile, extinde intervalul sau revizuiește încadrările.", "profesori");
    else if (hours > hardDays * 7) add("warning", `${t.name}: gruparea orelor ar cere peste 7 ore într-o zi.`, "Ia în calcul mai multe zile; este o preferință, nu o interdicție.", "profesori");
  }
  const bundles = new Map<string, AllocationRow[]>();
  for (const a of allocations) bundles.set(a.link_id ? `link:${a.link_id}` : `row:${a.id}`, [...(bundles.get(a.link_id ? `link:${a.link_id}` : `row:${a.id}`) ?? []), a]);
  const demands: { candidates: string[]; hours: number; slots: number[] }[] = [];
  const teacherSlots = new Map<string, Set<number>>();
  let unknownGroup = false;
  for (const rows of bundles.values()) {
    const names = [...new Set(rows.map(a => byClass.get(a.draft_class_id)?.name ?? "Clasă lipsă"))].join(", ");
    if (rows[0].link_id && rows.length < 2) add("error", `${names}: cuplaj fără partener.`, "Adaugă partenerul sau scoate încadrarea din cuplaj.", "incadrari");
    if (new Set(rows.map(a => a.weekly_hours)).size > 1) add("error", `${names}: cuplajul are numere diferite de ore.`, "Egalizează orele cuplate.", "incadrari");
    const alternating = rows.some(a => a.alternating && a.link_id);
    const problem = alternating ? alternationProblem(rows) ?? (rows.some(a => !a.alternating) ? "Doar o parte din ore sunt marcate ca alternanță." : null) : null;
    if (problem) add("error", `${names}: alternanța A/B nu este completă. ${problem}`, "Corectează orele din alternanță sau desfă cuplajul și leagă-le din nou.", "incadrari");
    for (const a of rows) {
      if (!byClass.has(a.draft_class_id) || !a.draft_teacher_id || !byTeacher.has(a.draft_teacher_id))
        add("error", `${names}: ${a.subject} nu are clasă sau profesor valid în variantă.`, "Alege clasa și profesorul din această variantă.", "incadrari");
      if (!a.subject.trim() || norm(a.subject) === "opțional de definit") add("error", `${names}: opțional sau disciplină fără denumire definită.`, "Completează denumirea reală a disciplinei.", "incadrari");
    }
    const slots = week.flatMap((s, index) => rows.every(a => classAllows(byClass.get(a.draft_class_id), s.period) && teacherAllows(byTeacher.get(a.draft_teacher_id ?? ""), s.day, s.period)) ? [index] : []);
    const hours = Math.max(...rows.map(a => a.weekly_hours));
    for (const id of new Set(rows.map(a => a.draft_teacher_id).filter(Boolean))) {
      const available = teacherSlots.get(id!) ?? new Set<number>();
      slots.forEach(slot => available.add(slot));
      teacherSlots.set(id!, available);
    }
    if (rows.every(a => byClass.has(a.draft_class_id) && byTeacher.has(a.draft_teacher_id ?? "")) && slots.length < hours)
      add("error", `${names}: ${hours} ore cuplate au doar ${slots.length} intervale comune pentru profesori și clase.`, "Verifică zilele și intervalele profesorilor sau cuplajul.", "profesori");
    // A teacher teaching the same subject to coupled classes is one physical activity, not two rooms.
    const activities = new Map<string, AllocationRow[]>();
    for (const a of rows) {
      const k = activityKeyOf(a, rows);
      activities.set(k, [...(activities.get(k) ?? []), a]);
    }
    // The same teacher cannot hold two different subjects at the same time.
    const subjectsByTeacher = new Map<string, Set<string>>();
    for (const a of rows) if (a.draft_teacher_id) subjectsByTeacher.set(a.draft_teacher_id, new Set([...(subjectsByTeacher.get(a.draft_teacher_id) ?? []), a.subject.trim()]));
    // O singură clasă care alternează poate avea același profesor la ambele discipline.
    const oneClassAlternation = alternating && new Set(rows.map(a => a.draft_class_id)).size === 1;
    for (const [id, subjects] of subjectsByTeacher) if (!oneClassAlternation && new Set([...subjects].map(norm)).size > 1)
      add("error", `${names}: ${byTeacher.get(id)?.name ?? "un profesor"} are în același cuplaj discipline diferite (${[...subjects].join(", ")}).`, "Scoate una dintre încadrări din cuplaj sau alege alt profesor.", "incadrari");
    const candidates: string[][] = [];
    for (const activity of activities.values()) {
      let allowed: string[] | null = null;
      for (const a of activity) {
        const c = byClass.get(a.draft_class_id), rule = roomRuleFor(a, roomRules);
        const mandatory = norm(a.subject) === "tic" || (norm(a.subject) === "informatică" && a.is_group) || norm(a.subject) === "educație fizică";
        if (mandatory && !rule?.is_strict) add("error", `${names}: ${a.subject}${a.is_group ? " (laborator)" : ""} nu are regulă obligatorie de săli.`, "Configurează o regulă strictă în laboratoarele sau spațiile permise.", "reguli");
        const preferred = rule ? [...rule.room_ids, ...rule.reserve_room_ids] : generalPreferredRooms(a, usable, c?.student_count ?? null).map(r => r.id);
        // Ordinary groups have no room assignment in allocations yet. Do not
        // falsely force two language groups into the same base room.
        const fallback = a.is_group || a.alternating ? usable.filter(r => r.room_type !== "sport").map(r => r.id)
          : c?.is_floating ? usable.filter(r => r.allows_floating).map(r => r.id)
          : c?.base_room_id ? [c.base_room_id] : [];
        const possible = rule?.is_strict ? preferred : [...preferred, ...fallback];
        const ids = [...new Set(possible)].filter(id => usable.some(r => r.id === id));
        // Counts and group sizes may be provisional: keep capacity shortages as warnings, never invent half-class sizes.
        if (a.is_group) unknownGroup = true;
        if (!a.is_group && c?.student_count && ids.length && !ids.some(id => {
          const r = usable.find(r => r.id === id)!; return r.room_type === "sport" || r.capacity == null || r.capacity >= c.student_count!;
        })) add("warning", `${c.name}: nicio sală permisă la ${a.subject} nu are ${c.student_count} locuri.`, "Verifică efectivul real și capacitățile sălilor.", "sali");
        // A shared language group gathers pupils from several classes in one room.
        // Their fallback base rooms are alternatives, not simultaneous requirements.
        allowed = allowed === null ? ids : rule?.is_strict ? allowed.filter(id => ids.includes(id)) : [...new Set([...allowed, ...ids])];
      }
      const ids = allowed ?? [];
      candidates.push(ids);
      if (!ids.length) add("error", `${names}: ${activity[0].subject} nu are nicio sală compatibilă folosită în orar.`, "Activează o sală permisă sau corectează regula/sala de bază.", "reguli");
      demands.push({ candidates: ids, hours, slots });
    }
    if (candidates.every(c => c.length) && !canAssignRooms(candidates, usable))
      add("error", `${names}: sălile compatibile nu pot primi simultan toate orele din cuplaj.`, "Adaugă săli de rezervă permise sau modifică acest cuplaj.", "reguli");
  }
  for (const t of teachers) {
    const slots = teacherSlots.get(t.id) ?? new Set<number>();
    const perDay = [1, 2, 3, 4, 5].map(day => [...slots].filter(slot => week[slot].day === day).length).sort((a,b) => b-a);
    const capacity = perDay.slice(0, t.max_days ?? 5).reduce((a,b) => a + Math.min(b, fullNormDailyRule(t) ? 6 : 12), 0);
    if (fullNormDailyRule(t) && perDay.some(n => n < 2)) add("error", `${t.name}: nu există minimum 2 intervale compatibile în fiecare din cele 5 zile.`, "Verifică disponibilitatea profesorului și partenerii de cuplaj.", "profesori");
    const hours = teacherHours.get(t.id) ?? 0;
    if (hours > capacity) add("error", `${t.name}: ${hours} ore au doar ${capacity} intervale compatibile cu clasele și cuplajele sale.`, "Verifică schimburile, disponibilitatea și partenerii de cuplaj.", "profesori");
    const load = loads.find(l => l.tab === "profesori" && l.name === t.name);
    if (load) load.capacity = Math.min(load.capacity, capacity);
  }
  // Necessary capacity bounds for all rooms, each candidate pool, and each shift. Pools include reserve rooms.
  const pools = new Map<string, string[]>();
  const pool = (ids: string[]) => { const sorted = [...new Set(ids)].sort(); if (sorted.length) pools.set(sorted.join("|"), sorted); };
  pool(usable.map(r => r.id)); demands.forEach(d => pool(d.candidates));
  for (const ids of pools.values()) {
    for (const shift of [0, 2]) {
      const window = week.flatMap((s, i) => !shift || s.period >= 4 ? [i] : []);
      const selected = demands.filter(d => d.candidates.length && d.candidates.every(id => ids.includes(id)) && d.slots.length && d.slots.every(s => window.includes(s)));
      if (!selected.length) continue;
      const slots = new Set(selected.flatMap(d => d.slots));
      const capacity = ids.reduce((n, id) => n + (usable.find(r => r.id === id)?.max_simultaneous_classes ?? 0) * slots.size, 0);
      const hours = selected.reduce((n, d) => n + d.hours, 0);
      const name = ids.map(id => usable.find(r => r.id === id)?.name).join(", ");
      const label = `${name}${shift === 2 ? " · intervale de după-amiază" : ""}`;
      loads.push({ name: label, hours, capacity, tab: "reguli" });
      if (hours > capacity) add("error", `${label}: cererea de ${hours} ore-sală depășește capacitatea de cel mult ${capacity}.`, "Extinde sălile permise, disponibilitatea sau revizuiește încadrările. Sunt incluse și sălile de rezervă.", "reguli");
      else if (hours >= capacity * 0.85) add("warning", `${label}: ${hours} din cel mult ${capacity} ore-sală sunt necesare.`, "Rezervă puțin spațiu de manevră; acest calcul nu dovedește că orele se pot așeza.", "reguli");
    }
  }
  if (unknownGroup) add("warning", "Numărul elevilor din fiecare grupă nu este definit; capacitatea grupelor nu poate fi verificată exact.", "Confirmă efectivele grupelor înainte de a valida orarul final.", "incadrari");
  const errors = issues.filter(i => i.level === "error").length;
  return { issues, loads, errors, warnings: issues.length - errors, allocationCount: allocations.length };
}
