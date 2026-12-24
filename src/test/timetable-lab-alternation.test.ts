import { describe, expect, it } from "vitest";
import { generateTimetable, validateGeneration, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { alternationProblem, alternationWeeks, proposeAllocations, sumHours, type AllocationRow, type SourceBundle } from "@/lib/timetable-lab-allocations";

// Alternanța A/B: săptămâna aceasta profesorul e la o clasă, săptămâna următoare la cealaltă.
const row = (id: string, classId: string, subject: string, teacher: string, patch: Partial<AllocationRow> = {}): AllocationRow => ({
  id, draft_class_id: classId, subject, weekly_hours: 1, is_group: false, link_id: "ab", draft_teacher_id: teacher,
  teacher_state: "confirmed", origin: "manual", alternating: true, ...patch,
});
const pair = () => [
  row("am", "a", "Educație muzicală", "muz"), row("ap", "a", "Educație plastică", "des"),
  row("bm", "b", "Educație muzicală", "muz"), row("bp", "b", "Educație plastică", "des"),
];
const room = (id: string) => ({ id, name: `Sala ${id}`, room_type: "standard" as const, capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true });
const klass = (id: string, base: string) => ({ id, class_id: `live-${id}`, name: `IX ${id.toUpperCase()}`, shift: 1, is_floating: false, base_room_id: base, student_count: 30 });
const teacher = (id: string) => ({ id, name: id, weekly_hours: 1, max_days: null, available_days: [1, 2, 3, 4, 5], first_period: 1, last_period: 12 });
const input = (allocations: AllocationRow[], classes = [klass("a", "1"), klass("b", "2")]): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 }, rooms: [room("1"), room("2")], classes,
  teachers: [teacher("muz"), teacher("des")], allocations, roomRules: [],
});

describe("Alternanța săptămânală A/B", () => {
  it("perechea de clase ocupă un singur interval, iar profesorii se schimbă între clase", () => {
    const i = input(pair()), r = generateTimetable(i, undefined, 300);
    expect(r.issues).toEqual([]);
    expect(r.placed).toBe(1);
    expect(new Set(r.entries.map((e) => `${e.day}|${e.period}`)).size).toBe(1);
    const roomOf = (id: string) => r.entries.find((e) => e.allocation_id === id)!.room_id;
    expect(roomOf("am")).toBe(roomOf("bm"));
    expect(roomOf("am")).not.toBe(roomOf("ap"));
    const weeks = alternationWeeks(i.allocations, (id) => (id === "a" ? 0 : 1));
    expect(Object.fromEntries(weeks)).toEqual({ am: "A", bp: "A", ap: "B", bm: "B" });
    expect(sumHours(i.allocations.filter((a) => a.draft_class_id === "a"))).toBe(1);
    expect(sumHours(i.allocations.filter((a) => a.draft_teacher_id === "muz"))).toBe(1);
  });

  it("o singură clasă care alternează are nevoie de o singură sală", () => {
    const i = input(pair().slice(0, 2), [klass("a", "1")]);
    i.rooms = [room("1")];
    const r = generateTimetable(i, undefined, 300);
    expect(r.issues).toEqual([]);
    expect(r.complete).toBe(true);
    expect(r.entries.map((e) => e.room_id)).toEqual(["1", "1"]);
    expect(validateGeneration(i, r.entries, true)).toEqual([]);
  });

  it("refuză alternanțele incomplete sau cu profesori amestecați", () => {
    expect(alternationProblem(pair())).toBeNull();
    expect(alternationProblem(pair().slice(0, 3))).not.toBeNull();
    const mixed = pair();
    mixed[2].draft_teacher_id = "altul";
    expect(alternationProblem(mixed)).not.toBeNull();
    expect(generateTimetable(input(pair().slice(0, 3)), undefined, 100).issues.join(" ")).toContain("alternanța A/B nu este completă");
  });

  it("preluarea din orar marchează Muzică/Plastică drept alternanță, nu grupele de limbi", () => {
    const bundle = (s1: string, s2: string): SourceBundle => ({ hours: 1, parts: ["a", "b"].flatMap((c) => [
      { class_id: c, subject: s1, teacher_id: "muz", is_group: true }, { class_id: c, subject: s2, teacher_id: "des", is_group: true },
    ]) });
    const classes = [{ class_id: "a", grade: 9, section: "A" }, { class_id: "b", grade: 9, section: "B" }];
    const propose = (s1: string, s2: string) => proposeAllocations({ bundles: [bundle(s1, s2)], sourceClasses: classes, targetClasses: classes, mode: "same" });
    expect(propose("Educație muzicală", "Educație plastică").every((r) => r.alternating && !r.is_group)).toBe(true);
    expect(propose("Limba franceză", "Limba germană").some((r) => r.alternating)).toBe(false);
  });
});
