import { describe, expect, it } from "vitest";
import { generateTimetable, validateGeneration, type GenerationResult, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { previewMove } from "@/lib/timetable-lab-workshop";
import { MAX_SELECTED, MAX_VARIANTS, proposeChanges, type ChangeRequest } from "@/lib/timetable-lab-assistant";
import { assistantCatalogue, maskTeachers, resolveIntent, unmask } from "@/lib/timetable-lab-assistant-request";

const room = (id: string) => ({ id, name: `Sala ${id}`, room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true });
const teacher = (id: string, name: string, weekly_hours: number) => ({ id, name, weekly_hours, max_days: null, available_days: [1, 2, 3, 4, 5], first_period: 1, last_period: 12 });
const row = (id: string, draft_class_id: string, subject: string, draft_teacher_id: string, weekly_hours: number, link_id: string | null = null) =>
  ({ id, draft_class_id, subject, weekly_hours, is_group: !!link_id, link_id, draft_teacher_id, teacher_state: "confirmed", origin: "manual" });
const school = (math = 4): GeneratorInput => ({ options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: ["r1", "r2", "r3"].map(room),
  classes: [{ id: "c1", class_id: "c1", name: "IX A", shift: 1, is_floating: false, base_room_id: "r1", student_count: 30 }, { id: "c2", class_id: "c2", name: "IX B", shift: 1, is_floating: false, base_room_id: "r2", student_count: 30 }],
  teachers: [teacher("t1", "Popescu Ion", math * 2), teacher("t2", "Popescu Maria", 2), teacher("t3", "Țurcanu Ștefan", 5)],
  allocations: [row("a1", "c1", "Matematică", "t1", math), row("a2", "c2", "Matematică", "t1", math), row("a3", "c1", "Franceză", "t2", 2, "l"), row("a4", "c1", "Germană", "t3", 2, "l"), row("a5", "c2", "Istorie", "t3", 3)] } as GeneratorInput);
/** O clasă cu orarul plin: orice mutare cere un schimb cu altă oră. */
const full = (): GeneratorInput => ({ options: { morningEnd: 2, afternoonStart: 4 }, roomRules: [], rooms: [room("r1")],
  classes: [{ id: "c1", class_id: "c1", name: "IX A", shift: 1, is_floating: false, base_room_id: "r1", student_count: 30 }],
  teachers: [teacher("t1", "Popescu Ion", 5), teacher("t2", "Ionescu Dan", 5)],
  allocations: [row("a1", "c1", "Matematică", "t1", 5), row("a2", "c1", "Istorie", "t2", 5)] } as GeneratorInput);
const ask = (select: Partial<ChangeRequest["select"]>, target: Partial<ChangeRequest["target"]> = {}, goal: ChangeRequest["goal"] = "move"): ChangeRequest => ({ goal,
  select: { teacherId: null, classId: null, subject: null, roomId: null, day: null, periodFrom: null, periodTo: null, ...select },
  target: { days: [], avoidDays: [], periodFrom: null, periodTo: null, roomId: null, ...target } });
const generated = (input: GeneratorInput) => { const r = generateTimetable(input); expect(r.complete).toBe(true); return r; };
const where = (r: GenerationResult, id: string) => r.entries.filter(e => e.allocation_id === id).map(e => `${e.occurrence}:${e.day}:${e.period}`).sort();

describe("Asistent orar — variante calculate", () => {
  it("propune cel mult patru variante valide și mută cuplajul împreună, fără să schimbe propunerea inițială", () => {
    const input = school(), base = generated(input), before = JSON.stringify(base);
    const out = proposeChanges(input, base, ask({ classId: "c1", subject: "Franceză" }));
    expect(out.message).toBeNull(); expect(out.selected).toBe(2);
    expect(out.variants.length).toBeGreaterThan(0); expect(out.variants.length).toBeLessThanOrEqual(MAX_VARIANTS);
    for (const v of out.variants) {
      expect(validateGeneration(input, v.result.entries, true)).toEqual([]);
      expect(where(v.result, "a3")).toEqual(where(v.result, "a4"));
      expect(where(v.result, "a3").some(x => where(base, "a3").includes(x))).toBe(false);
      expect(v.result.entries).toHaveLength(base.entries.length);
      expect(v.moves.every(m => m.requested ? m.allocation_ids.length === 2 : true)).toBe(true);
    }
    expect(JSON.stringify(base)).toBe(before);
  });
  it("eliberează ziua cerută pentru un profesor", () => {
    const input = school(), base = generated(input), day = base.entries.find(e => e.allocation_id === "a1")!.day;
    const out = proposeChanges(input, base, ask({ teacherId: "t1", day }, { avoidDays: [day] }));
    expect(out.variants.length).toBeGreaterThan(0);
    for (const v of out.variants) {
      expect(v.result.entries.some(e => ["a1", "a2"].includes(e.allocation_id) && e.day === day)).toBe(false);
      expect(validateGeneration(input, v.result.entries, true)).toEqual([]);
    }
  });
  it("respectă intervalul orar cerut", () => {
    const input = school(), base = generated(input);
    const out = proposeChanges(input, base, ask({ classId: "c2", subject: "Istorie" }, { periodFrom: 6, periodTo: 7 }));
    expect(out.variants.length).toBeGreaterThan(0);
    for (const v of out.variants) expect(v.result.entries.filter(e => e.allocation_id === "a5").every(e => e.period >= 6 && e.period <= 7)).toBe(true);
  });
  it("mută ora în sala cerută doar dacă regulile permit sala", () => {
    const input = school(), base = generated(input);
    input.roomRules = [{ id: "rule", subject: "Istorie", lesson_kind: "any", is_strict: false, room_ids: ["r3"], reserve_room_ids: [] }] as GeneratorInput["roomRules"];
    const first = base.entries.find(e => e.allocation_id === "a5")!;
    const out = proposeChanges(input, base, ask({ classId: "c2", subject: "Istorie", day: first.day, periodFrom: first.period, periodTo: first.period }, { roomId: "r3" }));
    expect(out.variants.length).toBeGreaterThan(0);
    expect(out.variants[0].result.entries.find(e => e.allocation_id === "a5" && e.occurrence === first.occurrence)!.room_id).toBe("r3");
    expect(proposeChanges(school(), base, ask({ classId: "c2", subject: "Istorie" }, { roomId: "r3" })).variants).toEqual([]);
  });
  it("face schimb cu ora care blochează când clasa nu are loc liber", () => {
    const input = full(), base = generated(input), e = base.entries.find(x => x.allocation_id === "a1")!;
    const out = proposeChanges(input, base, ask({ classId: "c1", subject: "Matematică", day: e.day, periodFrom: e.period, periodTo: e.period }));
    expect(out.variants.length).toBeGreaterThan(0);
    for (const v of out.variants) {
      expect(v.moves).toHaveLength(2); expect(v.moves.map(m => m.requested)).toEqual([true, false]);
      expect(validateGeneration(input, v.result.entries, true)).toEqual([]);
    }
  });
  it("nu trimite ora mutată din cale în ziua pe care cererea o eliberează", () => {
    const input = full(), base = generated(input), e = base.entries.find(x => x.allocation_id === "a1")!;
    const out = proposeChanges(input, base, ask({ classId: "c1", day: e.day }, { avoidDays: [e.day] }));
    // clasa are orarul plin: eliberarea unei zile este imposibilă și nu se acceptă suprapuneri
    expect(out.variants).toEqual([]); expect(out.message).toContain("Nu am găsit nicio variantă");
  });
  it("reduce ferestrele profesorului cerut", () => {
    const input = school();
    input.teachers = [teacher("t3", "Țurcanu Ștefan", 2)];
    input.allocations = [row("a1", "c1", "Istorie", "t3", 1), row("a5", "c2", "Istorie", "t3", 1)] as GeneratorInput["allocations"];
    // A known adjacent pair, independent of where the improving generator places lessons.
    const base: GenerationResult = { version: 1, entries: [
      { allocation_id: "a1", occurrence: 0, day: 1, period: 1, room_id: "r1" },
      { allocation_id: "a5", occurrence: 0, day: 1, period: 2, room_id: "r2" },
    ], total: 2, placed: 2, complete: true, unplaced: [], issues: [], teacherGaps: 0, classGaps: 0, elapsedMs: 0 };
    const e = base.entries[1];
    const gapped = previewMove(input, base, e, e.day, 7, {});
    expect(gapped.issues).toEqual([]); expect(gapped.result.teacherGaps).toBeGreaterThan(base.teacherGaps);
    const out = proposeChanges(input, gapped.result, ask({ teacherId: "t3" }, {}, "reduce_gaps"));
    expect(out.variants.length).toBeGreaterThan(0);
    expect(out.variants[0].result.teacherGaps).toBeLessThan(gapped.result.teacherGaps);
    for (const v of out.variants) expect(validateGeneration(input, v.result.entries, true)).toEqual([]);
  });
  it("cere profesorul sau clasa pentru reducerea ferestrelor și spune când nu există ferestre", () => {
    const input = full(), base = generated(input);
    expect(proposeChanges(input, base, ask({ subject: "Istorie" }, {}, "reduce_gaps")).message).toContain("pentru ce profesor");
    expect(proposeChanges(input, base, ask({ classId: "c1" }, {}, "reduce_gaps")).message).toContain("Nu există ferestre");
  });
  it(`cere restrângerea peste ${MAX_SELECTED} ore`, () => {
    const input = school(7), base = generated(input);
    const out = proposeChanges(input, base, ask({ teacherId: "t1" }));
    expect(out.variants).toEqual([]); expect(out.selected).toBe(14); expect(out.message).toContain("Restrânge");
  });
  it("explică cererile fără ore potrivite, deja respectate sau pe o propunere cu probleme", () => {
    const input = school(), base = generated(input), day = base.entries.find(e => e.allocation_id === "a1")!.day;
    expect(proposeChanges(input, base, ask({ classId: "c2", subject: "Franceză" })).message).toContain("Nu am găsit ore");
    expect(proposeChanges(input, base, ask({ teacherId: "t1", day }, { days: [day] })).message).toContain("respectă deja");
    const broken = { ...base, entries: base.entries.map(e => ({ ...e, day: 1, period: 1 })) };
    expect(proposeChanges(input, broken, ask({ classId: "c1" })).message).toContain("Recalculează");
  });
});

describe("Asistent orar — cererea trimisă la AI", () => {
  const input = school();
  it("înlocuiește numele profesorilor cu coduri, indiferent de ordine, majuscule sau diacritice", () => {
    expect(maskTeachers("Mută ora lui Popescu Ion de luni", input)).toEqual({ text: "Mută ora lui [P1] de luni", ambiguous: [] });
    expect(maskTeachers("maria popescu fără ore vinerea", input).text).toBe("[P2] fără ore vinerea");
    expect(maskTeachers("Redu ferestrele pentru Turcanu Stefan.", input).text).toBe("Redu ferestrele pentru [P3].");
    expect(maskTeachers("Orele lui Țurcanu să fie dimineața", input).text).toBe("Orele lui [P3] să fie dimineața");
    expect(maskTeachers("Mută Franceza de la IX A marți", input)).toEqual({ text: "Mută Franceza de la IX A marți", ambiguous: [] });
  });
  it("oprește cererea când numele se potrivește mai multor profesori", () => {
    expect(maskTeachers("Popescu să nu aibă ore vinerea", input).ambiguous).toEqual(["Popescu"]);
  });
  it("nu pune numele profesorilor în datele trimise", () => {
    const sent = JSON.stringify(assistantCatalogue(input));
    for (const t of input.teachers) for (const part of t.name.split(" ")) expect(sent).not.toContain(part);
    expect(assistantCatalogue(input).teachers[2]).toEqual({ code: "[P3]", subjects: ["Germană", "Istorie"] });
    expect(unmask("[P3] predă la [C1] în [S2]; [P9] rămâne.", input)).toBe("Țurcanu Ștefan predă la IX A în Sala r2; [P9] rămâne.");
  });
  const intent = (over: Record<string, unknown> = {}, select: Record<string, unknown> = {}, target: Record<string, unknown> = {}) => ({ status: "ok", message: "Mut orele [P1] de la [C1].", goal: "move",
    select: { teacher: "[P1]", class: "[C1]", subject: "matematică", room: null, day: 1, period_from: null, period_to: null, ...select },
    target: { days: [2, 4], avoid_days: [], period_from: null, period_to: 5, room: "[S3]", ...target }, ...over });
  it("transformă intenția în identificatorii propunerii", () => {
    expect(resolveIntent(intent(), input)).toEqual({ status: "ok", message: "Mut orele Popescu Ion de la IX A.", request: { goal: "move",
      select: { teacherId: "t1", classId: "c1", subject: "Matematică", roomId: null, day: 1, periodFrom: null, periodTo: null },
      target: { days: [2, 4], avoidDays: [], periodFrom: null, periodTo: 5, roomId: "r3" } } });
  });
  it("respinge coduri, discipline, zile sau forme necunoscute și nu calculează nimic pentru ele", () => {
    for (const bad of [intent({}, { teacher: "[P9]" }), intent({}, { class: "[P1]" }), intent({}, { subject: "Astronomie" }), intent({}, { day: 6 }), intent({}, {}, { room: "[S8]" }), intent({ goal: "delete" }), { status: "ok" }, null])
      expect(resolveIntent(bad, input).status).toBe("invalid");
    expect(resolveIntent(intent({}, { teacher: null, class: null, subject: null }), input).status).toBe("clarify");
    expect(resolveIntent(intent({ status: "unsupported", message: "Pentru [P2] nu pot schimba încadrarea." }), input)).toEqual({ status: "unsupported", message: "Pentru Popescu Maria nu pot schimba încadrarea." });
  });
});
