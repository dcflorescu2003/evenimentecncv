import { bundlesFor, gapsFor, validateGeneration, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { activityKeyOf } from "./timetable-lab-allocations";

export function coupledEntries(input: GeneratorInput, entries: GeneratedEntry[], selected: GeneratedEntry): GeneratedEntry[] {
  const row = input.allocations.find(a => a.id === selected.allocation_id);
  if (!row) return [];
  const ids = new Set(input.allocations.filter(a => row.link_id ? a.link_id === row.link_id : a.id === row.id).map(a => a.id));
  return entries.filter(e => e.occurrence === selected.occurrence && ids.has(e.allocation_id));
}

export function activityKey(input: GeneratorInput, entry: GeneratedEntry): string {
  const a = input.allocations.find(a => a.id === entry.allocation_id)!;
  return activityKeyOf(a, a.link_id ? input.allocations.filter(o => o.link_id === a.link_id) : [a]);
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

const DAY_LOWER = ["luni", "marți", "miercuri", "joi", "vineri"];

/** Room-row drop changes the selected activity's room, not the other activities in its coupling.
 * A time change moves the whole coupling; occupied/unsuitable rooms remain manual warnings. */
export function previewMasterRoomDrop(input: GeneratorInput, result: GenerationResult, selected: GeneratedEntry, roomId: string, day: number, period: number) {
  const fail = (issues: string[]) => ({ result, issues, warnings: [] as string[], unchanged: false });
  if (!input.rooms.some(r => r.id === roomId && r.use_in_timetable)) return fail(["Sala selectată nu este folosită în orar."]);
  const coupled = coupledEntries(input, result.entries, selected);
  if (!coupled.length) return fail(["Ora selectată nu mai există în rezultat."]);
  if (selected.day === day && selected.period === period && selected.room_id === roomId) return { ...fail([]), unchanged: true };
  const next = previewMove(input, result, selected, day, period, { [activityKey(input, selected)]: roomId });
  return { result: next.result, issues: [], warnings: next.issues, unchanged: false };
}

/**
 * Drop on a class row of the master view: move there, or swap with the lesson that class already has.
 * Manual scheduling violations are warnings, so the user can repair them with later moves.
 * Prefer a free room; if none exists, keep the current room with a warning.
 */
export function previewMasterDrop(input: GeneratorInput, result: GenerationResult, selected: GeneratedEntry, classId: string, day: number, period: number) {
  const fail = (...issues: string[]) => ({ result, issues, warnings: [] as string[], swapped: false, roomsChanged: false, unchanged: false });
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const moving = coupledEntries(input, result.entries, selected);
  if (!moving.length) return fail("Ora selectată nu mai există în rezultat.");
  if (!moving.some(e => byId.get(e.allocation_id)!.draft_class_id === classId)) return fail("Trage ora pe rândul clasei ei.");
  const keyOf = (e: GeneratedEntry) => `${e.allocation_id}|${e.occurrence}`;
  const movingKeys = new Set(moving.map(keyOf));
  const occupant = result.entries.find(e => e.day === day && e.period === period && !movingKeys.has(keyOf(e)) && byId.get(e.allocation_id)!.draft_class_id === classId);
  const other = occupant ? coupledEntries(input, result.entries, occupant) : [];
  const same = (selected.day === day && selected.period === period)
    || (!!other.length && other.map(e => e.allocation_id).sort().join() === moving.map(e => e.allocation_id).sort().join());
  if (same) return { ...fail(), unchanged: true };
  const targets = [{ group: moving, day, period }, ...(other.length ? [{ group: other, day: selected.day, period: selected.period }] : [])];
  const moved = new Set(targets.flatMap(t => t.group.map(keyOf)));
  const rest = result.entries.filter(e => !moved.has(keyOf(e)));

  // Readable conflicts first: who is already busy at the new hour.
  const bundles = bundlesFor(input);
  const conflicts = new Set<string>();
  for (const t of targets) {
    const bundle = bundles.find(b => b.rows.some(r => r.id === t.group[0].allocation_id))!;
    const where = `${DAY_LOWER[t.day - 1]}, ora ${t.period}`;
    if (!bundle.slots.includes((t.day - 1) * 12 + t.period - 1)) conflicts.add(`Ora de la ${nameOf(input.classes, bundle.classes[0])} nu poate fi ${where} (schimbul clasei sau disponibilitatea profesorului).`);
    for (const e of rest) {
      if (e.day !== t.day || e.period !== t.period) continue;
      const a = byId.get(e.allocation_id)!;
      if (bundle.teachers.includes(a.draft_teacher_id!)) conflicts.add(`${nameOf(input.teachers, a.draft_teacher_id)} are deja oră ${where} (la ${nameOf(input.classes, a.draft_class_id)}).`);
      else if (bundle.classes.includes(a.draft_class_id)) conflicts.add(`${nameOf(input.classes, a.draft_class_id)} are deja ${a.subject} ${where}.`);
    }
  }

  const roomById = new Map(input.rooms.map(r => [r.id, r]));
  const load = new Map<string, number>(), counted = new Set<string>();
  const add = (slot: string, room: string, weight: number) => load.set(`${room}|${slot}`, (load.get(`${room}|${slot}`) ?? 0) + weight);
  const activityOf = new Map(bundles.flatMap(b => b.activities.flatMap(a => a.rows.map(r => [r.id, a] as const))));
  for (const e of rest) {
    const activity = activityOf.get(e.allocation_id)!, k = `${activity.rows[0].id}|${e.occurrence}`;
    if (counted.has(k)) continue; counted.add(k);
    add(`${e.day}|${e.period}`, e.room_id, roomById.get(e.room_id)?.room_type === "sport" ? activity.weight : 1);
  }
  const changes = new Map<string, { day: number; period: number; room_id: string }>();
  let roomsChanged = false;
  for (const t of targets) {
    const slot = `${t.day}|${t.period}`;
    const bundle = bundles.find(b => b.rows.some(r => r.id === t.group[0].allocation_id))!;
    for (const activity of bundle.activities) {
      const entries = t.group.filter(e => activity.rows.some(r => r.id === e.allocation_id));
      const weight = (id: string) => roomById.get(id)!.room_type === "sport" ? activity.weight : 1;
      const limit = (id: string) => { const r = roomById.get(id)!; return r.room_type === "sport" ? r.max_simultaneous_classes : 1; };
      const free = (id: string) => (load.get(`${id}|${slot}`) ?? 0) + weight(id) <= limit(id);
      const current = entries[0].room_id;
      const room = free(current) ? current : [...activity.rooms].sort((x, y) => (activity.costs.get(x) ?? 0) - (activity.costs.get(y) ?? 0)).find(free);
      if (!room) conflicts.add(`Nu există o sală potrivită liberă ${DAY_LOWER[t.day - 1]}, ora ${t.period}. Sala actuală a fost păstrată.`);
      const chosen = room ?? current;
      if (chosen !== current) roomsChanged = true;
      add(slot, chosen, weight(chosen));
      for (const e of entries) changes.set(keyOf(e), { day: t.day, period: t.period, room_id: chosen });
    }
  }
  const entries = result.entries.map(e => ({ ...e, ...changes.get(keyOf(e)) }));
  const warnings = [...new Set([...conflicts, ...validateGeneration(input, entries, result.complete)])];
  return { result: { ...result, entries, teacherGaps: gapsFor(input, entries, "teacher"), classGaps: gapsFor(input, entries, "class") },
    issues: [], warnings, swapped: !!other.length, roomsChanged, unchanged: false };
}
const nameOf = (list: { id: string; name: string }[], id: string | null) => list.find(x => x.id === id)?.name ?? "—";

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
