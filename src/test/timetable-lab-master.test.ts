import { describe, expect, it } from "vitest";
import { validateGeneration, gapsFor, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { reduceTeacherGaps } from "@/lib/timetable-lab-gaps";
import { classGapList, previewMasterDrop, previewMasterRoomDrop } from "@/lib/timetable-lab-workshop";
import { resolveIntent } from "@/lib/timetable-lab-assistant-request";

const teacher = (id: string, patch = {}) => ({ id, name: `Profesor ${id}`, weekly_hours: 2, max_days: null, available_days: [1], first_period: 1, last_period: 7, ...patch });
const klass = (id: string, name: string) => ({ id, class_id: id, name, shift: 1, is_floating: false, base_room_id: `r-${id}`, student_count: 30 });
const room = (id: string) => ({ id, name: id, room_type: "standard" as const, capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true });
const row = (id: string, draft_class_id: string, draft_teacher_id: string, subject: string, weekly_hours = 1) => ({ id, draft_class_id, subject, weekly_hours, is_group: false, link_id: null, draft_teacher_id, teacher_state: "confirmed" as const, origin: "manual" as const });
const entry = (allocation_id: string, period: number, room_id = "r-c", occurrence = 0): GeneratedEntry => ({ allocation_id, occurrence, day: 1, period, room_id });
const input = (patch: Partial<GeneratorInput> = {}): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [], rooms: [room("r-c"), room("r-d")],
  classes: [klass("c", "IX A")], teachers: [teacher("t"), teacher("u")],
  allocations: [row("mat", "c", "t", "Matematică", 2), row("rom", "c", "u", "Limba română")], ...patch,
});
const proposal = (i: GeneratorInput, entries: GeneratedEntry[]): GenerationResult => ({ version: 1, entries, total: entries.length, placed: entries.length, complete: true, unplaced: [], issues: [], teacherGaps: gapsFor(i, entries, "teacher"), classGaps: 0, elapsedMs: 0 });
const split = () => [entry("mat", 1), entry("rom", 2), entry("mat", 3, "r-c", 1)];

describe("Reducerea ferestrelor profesorilor", () => {
  it("elimină fereastra fără ferestre la clasă și fără suprapuneri", () => {
    const i = input(), base = proposal(i, split());
    expect(base.teacherGaps).toBe(1);
    const out = reduceTeacherGaps(i, base, { budgetMs: 2000, maxSteps: 3000 });
    expect([out.before, out.after]).toEqual([1, 0]);
    expect(validateGeneration(i, out.result!.entries, true)).toEqual([]);
    expect(classGapList(i, out.result!.entries)).toEqual([]);
    expect(out.teachers).toEqual([{ id: "t", name: "Profesor t", before: 1, after: 0 }]);
  });
  it("nu oferă nimic când disponibilitatea nu permite o variantă mai bună", () => {
    const i = input({ teachers: [teacher("t", { last_period: 3 }), teacher("u", { first_period: 2, last_period: 2 })] });
    expect(reduceTeacherGaps(i, proposal(i, split()), { budgetMs: 500, maxSteps: 2000 }).result).toBeNull();
  });
  it("cererea fără profesor înseamnă toți profesorii, cu prioritățile numite", () => {
    const intent = { status: "ok", message: "Reduc ferestrele.", goal: "reduce_gaps", priority: ["[P2]"],
      select: { teacher: null, class: null, subject: null, room: null, day: null, period_from: null, period_to: null },
      target: { days: [], avoid_days: [], period_from: null, period_to: null, room: null } };
    const out = resolveIntent(intent, input());
    expect(out.status).toBe("ok");
    expect(out.request?.priority).toEqual(["u"]);
    expect(resolveIntent({ ...intent, priority: ["[P9]"] }, input()).status).toBe("invalid");
    expect(resolveIntent({ ...intent, goal: "move" }, input()).status).toBe("clarify");
  });
});

describe("Mutări în vederea Master", () => {
  it("schimbă între ele două ore ale aceleiași clase", () => {
    const i = input(), base = proposal(i, split());
    const out = previewMasterDrop(i, base, base.entries[1], "c", 1, 3);
    expect(out.issues).toEqual([]);
    expect(out.swapped).toBe(true);
    expect(out.result.entries.map(e => [e.allocation_id, e.period])).toEqual([["mat", 1], ["rom", 3], ["mat", 2]]);
    expect(out.result.teacherGaps).toBe(0);
  });
  it("spune care profesor este ocupat și în ce clasă", () => {
    const i = input({ classes: [klass("c", "IX A"), klass("d", "IX B")], allocations: [row("mat", "c", "t", "Matematică"), row("fiz", "d", "t", "Fizică"), row("rom", "c", "u", "Limba română")] });
    const base = proposal(i, [entry("mat", 1), entry("fiz", 2, "r-d"), entry("rom", 3)]);
    const out = previewMasterDrop(i, base, base.entries[0], "c", 1, 2);
    expect(out.issues).toEqual([]);
    expect(out.warnings).toContain("Profesor t are deja oră luni, ora 2 (la IX B).");
    expect(out.result.entries[0].period).toBe(2);
    const repaired = previewMasterDrop(i, out.result, out.result.entries[0], "c", 1, 1);
    expect(repaired.warnings).toEqual([]);
    expect(repaired.result.entries).toEqual(base.entries);
  });
  it("permite depășirea disponibilității și a schimbului cu avertismente", () => {
    const i = input(), base = proposal(i, split());
    const out = previewMasterDrop(i, base, base.entries[0], "c", 2, 8);
    expect(out.issues).toEqual([]);
    expect(out.warnings!.length).toBeGreaterThan(0);
    expect(out.result.entries[0]).toMatchObject({ day: 2, period: 8 });
  });
  it("păstrează sala ocupată când nu există alternativă și permite repararea", () => {
    const i = input({ rooms: [room("r-c")], classes: [klass("c", "IX A"), klass("d", "IX B")],
      allocations: [row("mat", "c", "t", "Matematică"), row("fiz", "d", "u", "Fizică")] });
    const base = proposal(i, [entry("mat", 1), entry("fiz", 2)]);
    const out = previewMasterDrop(i, base, base.entries[0], "c", 1, 2);
    expect(out.issues).toEqual([]);
    expect(out.warnings).toContain("Nu există o sală potrivită liberă luni, ora 2. Sala actuală a fost păstrată.");
    expect(out.result.entries[0]).toMatchObject({ period: 2, room_id: "r-c" });
  });
  it("nu mută ora pe rândul altei clase", () => {
    const i = input(), base = proposal(i, split());
    expect(previewMasterDrop(i, base, base.entries[0], "altă-clasă", 1, 4).issues).toEqual(["Trage ora pe rândul clasei ei."]);
  });
});


describe("Master pe săli", () => {
  it("schimbă doar sala fără să schimbe ziua sau ora", () => {
    const i = input(), base = proposal(i, split());
    const out = previewMasterRoomDrop(i, base, base.entries[0], "r-d", 1, 1);
    expect(out.issues).toEqual([]);
    expect(out.result.entries[0]).toEqual({ ...base.entries[0], room_id: "r-d" });
    expect(out.result.entries.slice(1)).toEqual(base.entries.slice(1));
    expect(base.entries[0].room_id).toBe("r-c");
  });
  it("permite o sală ocupată cu avertismente, fără să mute ocupantul", () => {
    const i = input({ classes: [klass("c", "IX A"), klass("d", "IX B")],
      allocations: [row("mat", "c", "t", "Matematică"), row("fiz", "d", "u", "Fizică")] });
    const base = proposal(i, [entry("mat", 1), entry("fiz", 1, "r-d")]);
    const out = previewMasterRoomDrop(i, base, base.entries[0], "r-d", 1, 1);
    expect(out.issues).toEqual([]);
    expect(out.warnings.length).toBeGreaterThan(0);
    expect(out.result.entries[1]).toEqual(base.entries[1]);
    expect(out.result.entries[0].room_id).toBe("r-d");
  });
  it("mută cuplajul în timp dar schimbă sala doar pentru activitatea selectată", () => {
    const a = { ...row("mat", "c", "t", "Informatică"), link_id: "link", is_group: true };
    const b = { ...row("fiz", "c", "u", "Informatică"), link_id: "link", is_group: true };
    const i = input({ allocations: [a, b], rooms: [room("r-c"), room("r-d"), room("r-e")] });
    const base = proposal(i, [entry("mat", 1), entry("fiz", 1, "r-d")]);
    const out = previewMasterRoomDrop(i, base, base.entries[0], "r-e", 2, 3);
    expect(out.issues).toEqual([]);
    expect(out.result.entries.map(e => [e.day, e.period, e.room_id])).toEqual([[2, 3, "r-e"], [2, 3, "r-d"]]);
  });
  it("nu acceptă o sală care nu există", () => {
    const i = input(), base = proposal(i, split());
    expect(previewMasterRoomDrop(i, base, base.entries[0], "absent", 1, 1).issues.length).toBe(1);
  });
});
