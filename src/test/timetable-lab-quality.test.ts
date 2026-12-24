import { describe, expect, it } from "vitest";
import { dailySubjectPenalty, subjectDistribution } from "@/lib/timetable-lab-quality";
import { generateTimetable, generatorSnapshot, validateGeneration, type GeneratorInput } from "@/lib/timetable-lab-generator";

const fixture = (hours: number): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 },
  rooms: [{ id: "r", name: "Sala 1", room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true }],
  classes: [{ id: "c", class_id: "live", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }],
  teachers: [{ id: "t", name: "Profesor", weekly_hours: hours, max_days: null, available_days: [1, 2, 3, 4, 5], first_period: 1, last_period: 7 }],
  allocations: [{ id: "a", draft_class_id: "c", subject: "Matematică", weekly_hours: hours, is_group: false, link_id: null, draft_teacher_id: "t", teacher_state: "confirmed", origin: "manual" }],
  roomRules: [],
});

describe("Calitatea distribuției — preferințele confirmate", () => {
  it("1–3 ore preferă zile diferite", () => {
    expect(dailySubjectPenalty(3, [1, 2]).excess).toBe(1);
    const i = fixture(3), r = generateTimetable(i);
    expect(new Set(r.entries.map(e => e.day)).size).toBe(3);
  });
  it.each([4, 5, 6, 7])("la %i ore/săptămână două ore pe zi nu sunt depășiri", weekly => {
    expect(dailySubjectPenalty(weekly, [2, 3])).toEqual({ excess: 0, fallback: 0, separated: 0, penalty: 0 });
  });
  it("la 6 ore a treia este depășire, la exact 7 este acceptată la nevoie", () => {
    expect(dailySubjectPenalty(6, [1, 2, 3]).excess).toBe(1);
    expect(dailySubjectPenalty(7, [1, 2, 3])).toEqual({ excess: 0, fallback: 1, separated: 0, penalty: 4 });
    expect(dailySubjectPenalty(7, [1, 2, 3, 4]).excess).toBe(1);
  });
  it("preferă perechile consecutive fără să interzică perechile separate", () => {
    expect(dailySubjectPenalty(4, [1, 3]).separated).toBe(1);
    expect(dailySubjectPenalty(4, [1, 2]).penalty).toBeLessThan(dailySubjectPenalty(4, [1, 3]).penalty);
    const i = fixture(4), r = generateTimetable(i);
    expect(subjectDistribution(i, r.entries).excess).toBe(0);
    expect(subjectDistribution(i, r.entries).separated).toBe(0);
    expect(r.teacherGaps + r.classGaps).toBe(0);
  });
  it("preferințele nu blochează o disciplină limitată la o zi", () => {
    const i = fixture(4); i.teachers[0].available_days = [1]; i.teachers[0].max_days = 1;
    const r = generateTimetable(i);
    expect(r.complete).toBe(true);
    expect(subjectDistribution(i, r.entries).excess).toBe(2);
    expect(validateGeneration(i, r.entries, true)).toEqual([]);
  });
  it("cuplajele duplicate nu dublează norma sau abaterile", () => {
    const i = fixture(4);
    i.allocations[0].link_id = "l";
    i.allocations.push({ ...i.allocations[0], id: "b", is_group: true });
    const entries = ["a", "b"].flatMap(allocation_id => [1, 2].map((period, occurrence) => ({ allocation_id, occurrence, day: 1, period, room_id: "r" })));
    expect(subjectDistribution(i, entries)).toEqual({ excess: 0, fallback: 0, separated: 0, penalty: 0 });
    const before = generatorSnapshot(i), r = generateTimetable(i);
    expect(validateGeneration(i, r.entries, true)).toEqual([]);
    expect(generatorSnapshot(i)).toBe(before);
  });
  it("teoria și laboratorul aceleiași discipline împart norma săptămânală", () => {
    const i = fixture(1);
    i.allocations.push({ ...i.allocations[0], id: "b", weekly_hours: 3, is_group: true });
    expect(subjectDistribution(i, [
      { allocation_id: "a", occurrence: 0, day: 1, period: 1, room_id: "r" },
      { allocation_id: "b", occurrence: 0, day: 1, period: 2, room_id: "r" },
    ]).excess).toBe(0);
  });
});