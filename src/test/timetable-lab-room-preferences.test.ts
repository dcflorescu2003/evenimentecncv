import { describe, expect, it } from "vitest";
import { generalRoomPreference } from "@/lib/timetable-lab-room-rules";
import { bundlesFor, generateTimetable, validateGeneration, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { variantMetrics } from "@/lib/timetable-lab-deep";

const input = (subject = "Dirigenție", group = false): GeneratorInput => ({
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: ["Sala 1", "Mansarda", "Biblioteca"].map((name, i) => ({ id: String(i), name, room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true })),
  classes: [{ id: "c", class_id: "c", name: "IX A", shift: 1, is_floating: false, base_room_id: "0", student_count: 30 }],
  teachers: [{ id: "t", name: "Profesor", weekly_hours: 1, max_days: null, available_days: [1], first_period: 1, last_period: 1 }],
  allocations: [{ id: "a", draft_class_id: "c", draft_teacher_id: "t", subject, weekly_hours: 1, is_group: group, link_id: null, teacher_state: "confirmed", origin: "manual" }],
});
const score = (subject: string, room: string, is_group = false) => generalRoomPreference({ subject, is_group }, { name: room });

describe("Preferințe generale de săli", () => {
  it("Mansarda: dirigenție înainte de socio umane, apoi germană, inclusiv abrevierile", () => {
    expect(score("Dirig", "Mansardă")).toBeLessThan(score("St.s-u", "Mansardă"));
    expect(score("St.s-u", "Mansardă")).toBeLessThan(score("Lg", "Mansardă"));
    expect(score("Lg", "Mansardă")).toBeLessThan(score("Matematică", "Mansardă"));
  });
  it("Biblioteca preferă grupe de limbi străine, apoi dirigenție, nu clasa întreagă sau grupe de română", () => {
    for (const subject of ["Le", "Lf", "Lg", "Limba spaniolă"]) expect(score(subject, "Biblioteca", true)).toBeLessThan(score("Dirigenție", "Biblioteca"));
    expect(score("Limba franceză", "Biblioteca")).toBe(0);
    expect(score("Limba română", "Biblioteca", true)).toBe(0);
  });
  it.each(["Dirigenție", "Științe socio umane", "Limba germană"])("generează %s în Mansarda fără regulă adăugată manual", subject => {
    const i = input(subject), result = generateTimetable(i, undefined, 60);
    expect(result.complete).toBe(true);
    expect(result.entries.map(e => e.room_id)).toEqual(["1"]);
    expect(validateGeneration(i, result.entries, true)).toEqual([]);
  });
  it("generează grupa de franceză în Biblioteca", () => {
    expect(generateTimetable(input("Limba franceză", true), undefined, 60).entries.map(e => e.room_id)).toEqual(["2"]);
  });
  it("dacă orele sunt simultane, Mansarda revine dirigenției înaintea socio-umanelor și germanei", () => {
    const i = input("Limba germană");
    for (const [id, subject] of [["b", "Științe socio umane"], ["d", "Dirigenție"]]) {
      i.rooms.push({ ...i.rooms[0], id, name: `Sala ${id}` });
      i.classes.push({ ...i.classes[0], id, class_id: id, name: id, base_room_id: id });
      i.teachers.push({ ...i.teachers[0], id, name: id });
      i.allocations.push({ ...i.allocations[0], id, subject, draft_class_id: id, draft_teacher_id: id });
    }
    const result = generateTimetable(i, undefined, 100);
    expect(result.complete).toBe(true);
    expect(result.entries.find(e => e.allocation_id === "d")?.room_id).toBe("1");
    expect(validateGeneration(i, result.entries, true)).toEqual([]);
  });
  it("preferințele nu sunt obligatorii; permite sala clasei și folosește Biblioteca dacă Mansarda e scoasă din orar", () => {
    const i = input();
    expect(validateGeneration(i, [{ allocation_id: "a", occurrence: 0, day: 1, period: 1, room_id: "0" }], true)).toEqual([]);
    i.rooms[1].use_in_timetable = false;
    expect(generateTimetable(i, undefined, 60).entries.map(e => e.room_id)).toEqual(["2"]);
  });
  it("nu trimite o clasă întreagă în spații prea mici, dar nu inventează efectivul grupelor", () => {
    const i = input(); i.rooms[1].capacity = 20; i.rooms[2].capacity = 20;
    expect(bundlesFor(i)[0].activities[0].rooms).toEqual(["0"]);
    i.allocations[0].is_group = true;
    expect(bundlesFor(i)[0].activities[0].costs.get("1")).toBeLessThan(0);
  });
  it("regula explicită are prioritate inclusiv când este doar preferință", () => {
    const i = input();
    i.roomRules = [{ id: "r", subject: "Dirigenție", lesson_kind: "any", is_strict: false, room_ids: ["0"], reserve_room_ids: [] }];
    expect(bundlesFor(i)[0].activities[0].rooms).toEqual(["0"]);
  });
  it("alegerea aprofundată ține cont de sala preferată între variante altfel egale", () => {
    const i = input(), result = generateTimetable(i, undefined, 60);
    const fallback = { ...result, entries: result.entries.map(e => ({ ...e, room_id: "0" })) };
    expect(variantMetrics(i, result).cost).toBeLessThan(variantMetrics(i, fallback).cost);
  });
});