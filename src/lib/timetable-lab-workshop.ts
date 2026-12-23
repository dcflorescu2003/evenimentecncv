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
  return `${a.draft_teacher_id}|${applySubjectAlias(a.subject.trim()).toLocaleLowerCase("ro")}|${a.is_group}`;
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
