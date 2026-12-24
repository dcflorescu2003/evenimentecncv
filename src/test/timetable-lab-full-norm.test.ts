import { describe, expect, it } from "vitest";
import { fullNormDailyRule, teacherDailyLoads } from "@/lib/timetable-lab-quality";
import { generateTimetable, validateGeneration, type GeneratorInput, type GeneratedEntry } from "@/lib/timetable-lab-generator";
import { compactSchedule } from "@/lib/timetable-lab-compact";
import { bundlesFor, gapsFor } from "@/lib/timetable-lab-generator";

const fixture = (hours = 20): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: [{ id: "r", name: "Sala 1", room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true }],
  classes: [{ id: "c", class_id: "live", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }],
  teachers: [{ id: "t", name: "Profesor", weekly_hours: hours, max_days: null, available_days: [1,2,3,4,5], first_period: 1, last_period: 12 }],
  allocations: [{ id: "a", draft_class_id: "c", subject: "Matematică", weekly_hours: 20, draft_teacher_id: "t", is_group: false, link_id: null, teacher_state: "confirmed", origin: "manual" },
    ...(hours > 20 ? [{ id: "b", draft_class_id: "c", subject: "Fizică", weekly_hours: hours - 20, draft_teacher_id: "t", is_group: false, link_id: null, teacher_state: "confirmed" as const, origin: "manual" as const }] : [])],
});
const entries = (counts: number[]): GeneratedEntry[] => {
  let index = 0;
  return counts.flatMap((hours, d) => Array.from({ length: hours }, (_, p) => {
    const n = index++;
    return { allocation_id: n < 20 ? "a" : "b", occurrence: n < 20 ? n : n - 20, day: d + 1, period: p + 1, room_id: "r" };
  }));
};

describe("Norma întreagă: 5 zile, minimum 2 și maximum 6 ore/zi", () => {
  it("se aplică între 20 și 30 de ore inclusiv, nu sub 20", () => {
    for (const h of [20, 21, 25, 30]) expect(fullNormDailyRule(fixture(h).teachers[0])).toBe(true);
    expect(fullNormDailyRule(fixture(19).teachers[0])).toBe(false);
  });
  it("păstrează prioritatea regulii proprii de zile", () => {
    const t = fixture().teachers[0];
    expect(fullNormDailyRule({ ...t, max_days: 4 })).toBe(false);
    expect(fullNormDailyRule({ ...t, available_days: [1,2,4,5] })).toBe(false);
  });
  it("verificarea independentă refuză ziua liberă la rezultat complet", () => {
    expect(validateGeneration(fixture(), entries([6,6,4,4,0]), true)).toContain("Profesor: trebuie să predea în toate cele 5 zile, minimum 2 ore pe zi.");
  });
  it("verificarea independentă refuză o singură oră într-o zi", () => {
    expect(validateGeneration(fixture(), entries([6,5,4,4,1]), true)).toContain("Profesor: trebuie să predea în toate cele 5 zile, minimum 2 ore pe zi.");
  });
  it("nu permite peste 6 ore nici într-o propunere parțială", () => {
    expect(validateGeneration(fixture(), entries([7,4,3,3,3]))).toContain("Profesor: maximum 6 ore într-o zi pentru norma întreagă.");
  });
  it("acceptă 6 ore la nevoie, cu minimum 2 în fiecare zi", () => {
    expect(validateGeneration(fixture(), entries([6,6,4,2,2]), true)).toEqual([]);
    expect(validateGeneration(fixture(30), entries([6,6,6,6,6]), true)).toEqual([]);
  });
  it("orele duplicate din cuplaj se numără o singură dată", () => {
    const i = fixture();
    i.allocations.push({ ...i.allocations[0], id: "coupled" });
    const es = entries([4,4,4,4,4]);
    expect(teacherDailyLoads(i, [...es, ...es.map(e => ({ ...e, allocation_id: "coupled" }))])[0].hours).toEqual([4,4,4,4,4]);
  });
  it("generatorul respectă cele 5 zile și 2–6 ore, fără ferestre la clasă", () => {
    const i = fixture(), r = generateTimetable(i, undefined, 500);
    expect(r.complete).toBe(true);
    expect(teacherDailyLoads(i, r.entries)[0].hours.every(h => h >= 2 && h <= 6)).toBe(true);
    expect(r.classGaps).toBe(0);
    expect(validateGeneration(i, r.entries, true)).toEqual([]);
  });
  it("trecerea a doua reduce ferestrele fără să deschidă ferestre la clase", () => {
    const i = fixture(); i.teachers[0].weekly_hours = 2; i.allocations[0].weekly_hours = 2;
    i.classes.push({ ...i.classes[0], id: "d", base_room_id: "s" });
    i.rooms.push({ ...i.rooms[0], id: "s" });
    i.allocations[0].weekly_hours = 1;
    i.allocations.push({ ...i.allocations[0], id: "b", draft_class_id: "d", subject: "Fizică" });
    const bs = bundlesFor(i);
    const lessons = bs.map((b, index) => ({ b, slot: index * 2, rooms: [index ? "s" : "r"] }));
    let phase = false;
    compactSchedule(i, bs, lessons, 100, () => { phase = true; });
    const es = lessons.map(l => ({ allocation_id: l.b.rows[0].id, occurrence: 0, day: Math.floor(l.slot! / 12) + 1, period: l.slot! % 12 + 1, room_id: l.rooms[0] }));
    expect(phase).toBe(true);
    expect(gapsFor(i, es, "teacher")).toBe(0);
    expect(gapsFor(i, es, "class")).toBe(0);
    expect(validateGeneration(i, es, true)).toEqual([]);
  });
});
