import { describe, expect, it } from "vitest";
import { generateTimetable, validateGeneration, type GeneratorInput, type GeneratedEntry, type GenerationResult } from "@/lib/timetable-lab-generator";
import { classGapList, newClassGaps, previewMove } from "@/lib/timetable-lab-workshop";
import { proposeChanges, type ChangeRequest } from "@/lib/timetable-lab-assistant";

const teacher = (id: string, patch = {}) => ({ id, name: id, weekly_hours: 1, max_days: null, available_days: [1], first_period: 1, last_period: 7, ...patch });
const row = (id: string, draft_teacher_id: string, subject: string) => ({ id, draft_class_id: "c", subject, weekly_hours: 1, is_group: false, link_id: null, draft_teacher_id, teacher_state: "confirmed" as const, origin: "manual" as const });
const fixture = (teachers: ReturnType<typeof teacher>[]): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: [{ id: "r", name: "Sala 1", room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true }],
  classes: [{ id: "c", class_id: "live", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }],
  teachers, allocations: teachers.map((t, i) => row(`a${i}`, t.id, `Disciplina ${i}`)),
});
const entry = (allocation_id: string, period: number): GeneratedEntry => ({ allocation_id, occurrence: 0, day: 1, period, room_id: "r" });

describe("Clasele nu au voie să aibă ferestre", () => {
  it("generarea lipește ora liberă de ora cu interval fix", () => {
    const i = fixture([teacher("t", { first_period: 5, last_period: 5 }), teacher("u"), teacher("v")]);
    const r = generateTimetable(i);
    expect(r.complete).toBe(true);
    expect(r.classGaps).toBe(0);
    expect(classGapList(i, r.entries)).toEqual([]);
  });
  it("ora care ar crea o fereastră rămâne neașezată, chiar dacă propunerea e parțială", () => {
    const i = fixture([teacher("t", { first_period: 1, last_period: 1 }), teacher("u", { first_period: 3, last_period: 3 })]);
    const r = generateTimetable(i);
    expect(r.issues).toEqual([]);
    expect(r.complete).toBe(false);
    expect(r.placed).toBe(1);
    expect(r.unplaced).toHaveLength(1);
    expect(r.classGaps).toBe(0);
  });
  it("la mutarea manuală fereastra este permisă, dar semnalată", () => {
    const i = fixture([teacher("t"), teacher("u")]);
    const entries = [entry("a0", 1), entry("a1", 2)];
    const base = { version: 1, entries, total: 2, placed: 2, complete: true, unplaced: [], issues: [], teacherGaps: 0, classGaps: 0, elapsedMs: 0 } as GenerationResult;
    const moved = previewMove(i, base, entries[1], 1, 4, {});
    expect(moved.issues).toEqual([]);
    expect(validateGeneration(i, moved.result.entries, true)).toEqual([]);
    expect(newClassGaps(i, entries, moved.result.entries)).toEqual([{ classId: "c", name: "IX A", day: 1, periods: [2, 3] }]);
  });
  it("asistentul nu propune variante care deschid o fereastră la clasă", () => {
    const i = fixture([teacher("t"), teacher("u")]);
    const entries = [entry("a0", 1), entry("a1", 2)];
    const base = { version: 1, entries, total: 2, placed: 2, complete: true, unplaced: [], issues: [], teacherGaps: 0, classGaps: 0, elapsedMs: 0 } as GenerationResult;
    const ask = (periodFrom: number, periodTo: number): ChangeRequest => ({ goal: "move",
      select: { teacherId: "t", classId: null, subject: null, roomId: null, day: null, periodFrom: null, periodTo: null },
      target: { days: [], avoidDays: [], periodFrom, periodTo, roomId: null } });
    // Ora 1 mutată la ora 4 ar lăsa ora 3 liberă.
    expect(proposeChanges(i, base, ask(4, 5)).variants).toEqual([]);
    const next = proposeChanges(i, base, ask(3, 3));
    expect(next.variants.length).toBeGreaterThan(0);
    for (const v of next.variants) expect(classGapList(i, v.result.entries)).toEqual([]);
  });
});
