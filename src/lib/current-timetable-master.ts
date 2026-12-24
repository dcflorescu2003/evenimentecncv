import { norm, splitEntry } from "./timetable-import";
import { defaultCapacity, inferRoomType, type SetupClass, type SetupRoom, type SetupTeacher } from "./timetable-lab";
import type { AllocationRow } from "./timetable-lab-allocations";
import { gapsFor, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { coupledEntries } from "./timetable-lab-workshop";

const SEP = " / ";
const DAYS = ["luni", "marți", "miercuri", "joi", "vineri"];

export interface CurrentTimetableClass {
  id: string;
  display_name: string;
  academic_year: string;
  grade_number: number;
  section: string | null;
}

export interface CurrentTimetableRoom { id: string; name: string }

export interface CurrentScheduleEntry {
  id: string;
  schedule_id: string;
  class_id: string;
  day_of_week: number;
  period: number;
  subject: string;
  teacher_name: string | null;
  room: string | null;
  teacher_ids: string[];
}

export interface CurrentScheduleUpdate {
  id: string;
  schedule_id: string;
  day_of_week: number;
  period: number;
  subject: string;
  teacher_name: string | null;
  room: string | null;
  teacher_ids: string[];
}

export interface CurrentTimetableModel {
  input: GeneratorInput;
  result: GenerationResult;
  originals: CurrentScheduleEntry[];
  segmentsByEntry: Map<string, { allocationId: string; index: number }[]>;
}

const keyOf = (e: GeneratedEntry) => `${e.allocation_id}|${e.occurrence}`;
const allocationId = (entryId: string, index: number) => `${entryId}:${index}`;

function setupRoom(room: CurrentTimetableRoom): SetupRoom {
  const room_type = inferRoomType(room.name);
  return {
    id: room.id,
    name: room.name,
    room_type,
    capacity: defaultCapacity(room.name, room_type),
    max_simultaneous_classes: room_type === "sport" ? 2 : 1,
    allows_floating: true,
    use_in_timetable: true,
  };
}

/** Converts real schedule rows to the same compact model used by the laboratory Master grid. */
export function buildCurrentTimetableModel({
  classes,
  entries,
  rooms: knownRooms,
  teacherNames,
}: {
  classes: CurrentTimetableClass[];
  entries: CurrentScheduleEntry[];
  rooms: CurrentTimetableRoom[];
  teacherNames: Map<string, string>;
}): CurrentTimetableModel {
  const rooms = knownRooms.map(setupRoom);
  const roomByName = new Map(rooms.map(r => [norm(r.name), r]));
  const ensureRoom = (name: string): string => {
    const trimmed = name.trim();
    if (!trimmed) return "";
    const existing = roomByName.get(norm(trimmed));
    if (existing) return existing.id;
    const id = `current-room:${norm(trimmed)}`;
    const room = setupRoom({ id, name: trimmed });
    rooms.push(room);
    roomByName.set(norm(trimmed), room);
    return id;
  };

  const classRows = classes.map(c => ({
    id: c.id,
    class_id: c.id,
    name: c.display_name,
    // Current editing is manual: future-shift restrictions must not block a real timetable.
    shift: 1,
    is_floating: true,
    base_room_id: null,
    student_count: null,
  }));
  const teachers = new Map<string, SetupTeacher>();
  const allocations: AllocationRow[] = [];
  const generated: GeneratedEntry[] = [];
  const segmentsByEntry = new Map<string, { allocationId: string; index: number }[]>();

  for (const entry of entries) {
    const parts = splitEntry(entry);
    const count = Math.max(parts.length, entry.teacher_ids.length, 1);
    const segments: { allocationId: string; index: number }[] = [];
    for (let index = 0; index < count; index++) {
      const part = parts[index] ?? parts[0] ?? {
        subject: entry.subject,
        room: entry.room ?? "",
        teacher: entry.teacher_name ?? "",
      };
      const actualTeacherId = entry.teacher_ids[index]
        ?? (entry.teacher_ids.length === 1 ? entry.teacher_ids[0] : null);
      const storedName = part.teacher.trim();
      const teacherId = actualTeacherId
        ?? (storedName ? `name:${norm(storedName)}` : `blank:${entry.id}:${index}`);
      const name = (actualTeacherId && teacherNames.get(actualTeacherId)) || storedName || "Profesor necompletat";
      if (!teachers.has(teacherId)) teachers.set(teacherId, {
        id: teacherId,
        name,
        weekly_hours: 0,
        max_days: 5,
        available_days: [1, 2, 3, 4, 5],
        first_period: 1,
        last_period: 12,
      });
      const id = allocationId(entry.id, index);
      const subject = part.subject.trim() || entry.subject;
      const roomId = ensureRoom(part.room);
      allocations.push({
        id,
        draft_class_id: entry.class_id,
        subject,
        weekly_hours: 1,
        is_group: count > 1,
        // Segments of one real row stay together when the whole lesson is moved.
        link_id: count > 1 ? entry.id : null,
        draft_teacher_id: teacherId,
        teacher_state: "confirmed",
        origin: "timetable",
      });
      generated.push({ allocation_id: id, occurrence: 0, day: entry.day_of_week, period: entry.period, room_id: roomId });
      segments.push({ allocationId: id, index });
    }
    segmentsByEntry.set(entry.id, segments);
  }

  const input: GeneratorInput = {
    rooms,
    classes: classRows,
    teachers: [...teachers.values()].sort((a, b) => a.name.localeCompare(b.name, "ro")),
    allocations,
    roomRules: [],
    options: { morningEnd: 12, afternoonStart: 4 },
  };
  const result: GenerationResult = {
    version: 1,
    entries: generated,
    total: generated.length,
    placed: generated.length,
    complete: true,
    unplaced: [],
    issues: [],
    teacherGaps: gapsFor(input, generated, "teacher"),
    classGaps: gapsFor(input, generated, "class"),
    elapsedMs: 0,
  };
  return { input, result, originals: entries, segmentsByEntry };
}

/** Conflicts are warnings in the current editor: the user may repair them with later moves. */
export function currentTimetableWarnings(input: GeneratorInput, entries: GeneratedEntry[]): string[] {
  const allocations = new Map(input.allocations.map(a => [a.id, a]));
  const teachers = new Map(input.teachers.map(t => [t.id, t.name]));
  const classes = new Map(input.classes.map(c => [c.id, c.name]));
  const rooms = new Map(input.rooms.map(r => [r.id, r.name]));
  const slots = new Map<string, GeneratedEntry[]>();
  for (const e of entries) {
    const key = `${e.day}|${e.period}`;
    slots.set(key, [...(slots.get(key) ?? []), e]);
  }
  const warnings = new Set<string>();
  for (const list of slots.values()) {
    const first = list[0];
    const where = `${DAYS[first.day - 1]}, ora ${first.period}`;
    const groupOf = (e: GeneratedEntry) => {
      const a = allocations.get(e.allocation_id);
      return a?.link_id ?? a?.id ?? e.allocation_id;
    };
    const teacherSeen = new Map<string, Set<string>>();
    const classSeen = new Map<string, Set<string>>();
    const roomSeen = new Map<string, Set<string>>();
    for (const e of list) {
      const a = allocations.get(e.allocation_id);
      if (!a) continue;
      const group = groupOf(e);
      if (a.draft_teacher_id) {
        const groups = teacherSeen.get(a.draft_teacher_id) ?? new Set<string>();
        groups.add(group);
        teacherSeen.set(a.draft_teacher_id, groups);
        if (groups.size > 1) warnings.add(`${teachers.get(a.draft_teacher_id) ?? "Un profesor"} are ore suprapuse ${where}.`);
      }
      const classGroups = classSeen.get(a.draft_class_id) ?? new Set<string>();
      classGroups.add(group);
      classSeen.set(a.draft_class_id, classGroups);
      if (classGroups.size > 1) warnings.add(`${classes.get(a.draft_class_id) ?? "O clasă"} are ore suprapuse ${where}.`);
      if (e.room_id) {
        const roomGroups = roomSeen.get(e.room_id) ?? new Set<string>();
        roomGroups.add(group);
        roomSeen.set(e.room_id, roomGroups);
        if (roomGroups.size > 1) warnings.add(`${rooms.get(e.room_id) ?? "O sală"} este ocupată de mai multe ore ${where}.`);
      }
    }
  }
  return [...warnings].sort((a, b) => a.localeCompare(b, "ro"));
}

export interface CurrentDropResult {
  result: GenerationResult;
  issues: string[];
  warnings: string[];
  swapped: boolean;
  unchanged: boolean;
}

function changedResult(input: GeneratorInput, result: GenerationResult, entries: GeneratedEntry[]): GenerationResult {
  return {
    ...result,
    entries,
    teacherGaps: gapsFor(input, entries, "teacher"),
    classGaps: gapsFor(input, entries, "class"),
  };
}

/** Move or swap a whole real schedule row on the class Master. */
export function previewCurrentMasterDrop(
  input: GeneratorInput,
  result: GenerationResult,
  selected: GeneratedEntry,
  classId: string,
  day: number,
  period: number,
): CurrentDropResult {
  const fail = (issues: string[] = []): CurrentDropResult => ({ result, issues, warnings: [], swapped: false, unchanged: false });
  const allocations = new Map(input.allocations.map(a => [a.id, a]));
  const moving = coupledEntries(input, result.entries, selected);
  if (!moving.length) return fail(["Ora selectată nu mai există."]);
  if (!moving.some(e => allocations.get(e.allocation_id)?.draft_class_id === classId)) {
    return { ...fail(["Trage ora pe rândul clasei ei."]), unchanged: false };
  }
  if (selected.day === day && selected.period === period) return { ...fail(), unchanged: true };
  const movingKeys = new Set(moving.map(keyOf));
  const occupant = result.entries.find(e => e.day === day && e.period === period
    && !movingKeys.has(keyOf(e)) && allocations.get(e.allocation_id)?.draft_class_id === classId);
  const other = occupant ? coupledEntries(input, result.entries, occupant) : [];
  const changes = new Map<string, { day: number; period: number }>();
  for (const e of moving) changes.set(keyOf(e), { day, period });
  for (const e of other) changes.set(keyOf(e), { day: selected.day, period: selected.period });
  const entries = result.entries.map(e => ({ ...e, ...changes.get(keyOf(e)) }));
  return {
    result: changedResult(input, result, entries),
    issues: [],
    warnings: currentTimetableWarnings(input, entries),
    swapped: other.length > 0,
    unchanged: false,
  };
}

/** Room Master changes the selected segment's room; a time change moves its whole real row. */
export function previewCurrentMasterRoomDrop(
  input: GeneratorInput,
  result: GenerationResult,
  selected: GeneratedEntry,
  roomId: string,
  day: number,
  period: number,
): CurrentDropResult {
  const fail = (issues: string[] = []): CurrentDropResult => ({ result, issues, warnings: [], swapped: false, unchanged: false });
  if (!input.rooms.some(r => r.id === roomId && r.use_in_timetable)) return fail(["Sala selectată nu este disponibilă."]);
  const moving = coupledEntries(input, result.entries, selected);
  if (!moving.length) return fail(["Ora selectată nu mai există."]);
  if (selected.day === day && selected.period === period && selected.room_id === roomId) return { ...fail(), unchanged: true };
  const changes = new Map<string, { day: number; period: number; room_id?: string }>();
  for (const e of moving) changes.set(keyOf(e), { day, period, ...(e.allocation_id === selected.allocation_id ? { room_id: roomId } : {}) });
  const entries = result.entries.map(e => ({ ...e, ...changes.get(keyOf(e)) }));
  return {
    result: changedResult(input, result, entries),
    issues: [],
    warnings: currentTimetableWarnings(input, entries),
    swapped: false,
    unchanged: false,
  };
}

/** Only changed rows are written, and teacher_ids/teacher_name are always preserved. */
export function currentTimetableUpdates(model: CurrentTimetableModel, next: GenerationResult): CurrentScheduleUpdate[] {
  const byAllocation = new Map(next.entries.map(e => [e.allocation_id, e]));
  const roomNames = new Map(model.input.rooms.map(r => [r.id, r.name]));
  return model.originals.flatMap(original => {
    const segments = model.segmentsByEntry.get(original.id) ?? [];
    const first = segments.length ? byAllocation.get(segments[0].allocationId) : null;
    if (!first) return [];
    const parts = splitEntry(original);
    const roomParts = segments.map(segment => {
      const entry = byAllocation.get(segment.allocationId);
      return entry ? roomNames.get(entry.room_id) ?? "" : parts[segment.index]?.room ?? "";
    });
    const room = roomParts.every(r => !r) ? "" : roomParts.length === 1 ? roomParts[0] : roomParts.join(SEP);
    if (first.day === original.day_of_week && first.period === original.period && room === (original.room ?? "")) return [];
    return [{
      id: original.id,
      schedule_id: original.schedule_id,
      day_of_week: first.day,
      period: first.period,
      subject: original.subject,
      teacher_name: original.teacher_name,
      room: room || null,
      teacher_ids: original.teacher_ids,
    }];
  });
}
