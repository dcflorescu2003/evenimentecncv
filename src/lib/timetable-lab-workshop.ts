import { gapsFor, validateGeneration, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { applySubjectAlias } from "./schedule-aliases";

export function coupledEntries(input: GeneratorInput, entries: GeneratedEntry[], selected: GeneratedEntry): GeneratedEntry[] {
  const row = input.allocations.find(a => a.id === selected.allocation_id);
  if (!row) return [];
  const ids = new Set(input.allocations.filter(a => row.link_id ? a.link_id === row.link_id : a.id === row.id).map(a => a.id));
  return entries.filter(e => e.occurrence === selected.occurrence && ids.has(e.allocation_id));
}

export function activityKey(input: GeneratorInput, entry: GeneratedEntry): string {
  const a = input.allocations.find(a => a.id === entry.allocation_id)!;
  return `${a.draft_teacher_id}|${applySubjectAlias(a.subject.trim()).toLocaleLowerCase("ro")}`;
}

/** Pure preview. Replays every constraint against the whole timetable, not just the moved lesson. */
export function previewMove(input: GeneratorInput, result: GenerationResult, selected: GeneratedEntry, day: number, period: number, rooms: Record<string, string>) {
  const coupled = coupledEntries(input, result.entries, selected);
  if (!coupled.length) return { result, issues: ["Ora selectată nu mai există în rezultat."] };
  const keys = new Set(coupled.map(e => `${e.allocation_id}|${e.occurrence}`));
  const entries = result.entries.map(e => keys.has(`${e.allocation_id}|${e.occurrence}`)
    ? { ...e, day, period, room_id: rooms[activityKey(input, e)] ?? e.room_id } : e);
  const issues = validateGeneration(input, entries, result.complete);
  return { issues, result: { ...result, entries, teacherGaps: gapsFor(input, entries, "teacher"), classGaps: gapsFor(input, entries, "class") } };
}

export interface ClassGap { classId: string; name: string; day: number; periods: number[] }
/** Free hours between two lessons of a class. Forbidden when generating; only a warning after a manual move. */
export function classGapList(input: GeneratorInput, entries: GeneratedEntry[]): ClassGap[] {
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const busy = new Map<string, Set<number>>();
  for (const e of entries) {
    const a = byId.get(e.allocation_id); if (!a) continue;
    const k = `${a.draft_class_id}|${e.day}`;
    if (!busy.has(k)) busy.set(k, new Set());
    busy.get(k)!.add(e.period);
  }
  return input.classes.flatMap(c => [1, 2, 3, 4, 5].flatMap(day => {
    const used = busy.get(`${c.id}|${day}`); if (!used) return [];
    const first = Math.min(...used), last = Math.max(...used);
    const periods = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter(p => !used.has(p));
    return periods.length ? [{ classId: c.id, name: c.name, day, periods }] : [];
  }));
}
const DAY_NAMES = ["luni", "marți", "miercuri", "joi", "vineri"];
export const classGapText = (g: ClassGap) => `${g.name}, ${DAY_NAMES[g.day - 1]}: ${g.periods.length === 1 ? `ora ${g.periods[0]} liberă` : `orele ${g.periods.join(", ")} libere`}`;
/** Gaps of `after` that the previous timetable did not have. */
export function newClassGaps(input: GeneratorInput, before: GeneratedEntry[], after: GeneratedEntry[]): ClassGap[] {
  const old = new Set(classGapList(input, before).flatMap(g => g.periods.map(p => `${g.classId}|${g.day}|${p}`)));
  return classGapList(input, after).flatMap(g => {
    const periods = g.periods.filter(p => !old.has(`${g.classId}|${g.day}|${p}`));
    return periods.length ? [{ ...g, periods }] : [];
  });
}
