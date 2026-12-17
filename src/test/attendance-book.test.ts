import { describe, it, expect } from "vitest";
import { bookDutyNames, buildBookTableRows, buildDayRows, monthWorkdays } from "@/lib/attendance-book";
import type { DutyAssignment } from "@/lib/duty-schedule";

const parts = [
  { day: 1, period: 1, subject: "Matematica", teacher: "Roiu Corina", className: "12A" },
  { day: 1, period: 1, subject: "Limba romana", teacher: "Serban Victoria", className: "12B" },
  { day: 1, period: 1, subject: "Limba germana", teacher: "Tena Otilia", className: "11B" },
  { day: 1, period: 1, subject: "Limba germana", teacher: "Tena Otilia", className: "11A" },
  { day: 2, period: 1, subject: "Fizica", teacher: "Alt Profesor", className: "9A" },
];

describe("condica de prezență", () => {
  it("ordonează implicit pe discipline, ca în model", () => {
    expect(buildDayRows(parts, 1, "subject").map((r) => r.subject)).toEqual(["Limba romana", "Limba germana", "Matematica"]);
  });
  it("poate ordona alfabetic după profesor", () => {
    expect(buildDayRows(parts, 1, "teacher").map((r) => r.teacher)).toEqual(["Roiu Corina", "Serban Victoria", "Tena Otilia"]);
  });
  it("unește grupele aceluiași profesor într-un rând", () => {
    expect(buildDayRows(parts, 1, "subject").find((r) => r.teacher === "Tena Otilia")?.className).toBe("11A/11B");
  });
  it("lista lunii are doar zile luni–vineri", () => {
    const days = monthWorkdays(2026, 11);
    expect(days[0]).toBe("2026-11-02");
    expect(days).toHaveLength(21);
  });
  it("pune semnătura directorului sub fiecare schimb și rânduri libere în jurul blocului dimineții", () => {
    const lessons = [5, 6, 6, 7, 12].map((period) => ({ period, className: "IX A", subject: "TIC", teacher: "Profesor" }));
    const rows = buildBookTableRows(lessons, ["Dimineață 1", "Dimineață 2", "Prânz 1", "Prânz 2"]);
    expect(rows.map((r) => r[0] || r[3] || r[2])).toEqual([
      "5", "6", "6", "", "Dimineață 1", "Dimineață 2", "Director,", "", "7", "12", "Prânz 1", "Prânz 2", "Director,",
    ]);
    expect(rows.filter((r) => r[2] === "Director,")).toHaveLength(2);
  });
  it("lasă patru rânduri individuale goale când completarea automată este oprită", () => {
    const rows = buildBookTableRows([]);
    expect(rows.filter((r) => r[2] === "Profesor de serviciu,").map((r) => r[3])).toEqual(["", "", "", ""]);
    expect(rows.at(-1)?.[2]).toBe("Director,");
  });
  it("păstrează pozițiile lipsă și același profesor în ambele schimburi", () => {
    const assignments: DutyAssignment[] = [
      { week_slot: "A", weekday: 1, shift: "afternoon", position: 2, teacher_id: "second" },
      { week_slot: "A", weekday: 1, shift: "morning", position: 1, teacher_id: "same" },
      { week_slot: "A", weekday: 1, shift: "afternoon", position: 1, teacher_id: "same" },
      { week_slot: "B", weekday: 1, shift: "morning", position: 1, teacher_id: "other" },
    ];
    const names = new Map([["same", "Profesor comun"], ["second", "Profesor prânz"], ["other", "Profesor B"]]);
    expect(bookDutyNames("2026-11-09", "2026-11-09", assignments, names)).toEqual(["Profesor comun", "", "Profesor comun", "Profesor prânz"]);
    expect(bookDutyNames("2026-11-16", "2026-11-09", assignments, names)).toEqual(["Profesor B", "", "", ""]);
  });
  it("include semnăturile dimineții chiar dacă nu există lecții la ora 6", () => {
    const rows = buildBookTableRows([5, 7].map((period) => ({ period, className: "IX A", subject: "TIC", teacher: "Profesor" })));
    expect(rows.map((r) => r[0] || r[2])).toEqual(["5", "", "Profesor de serviciu,", "Profesor de serviciu,", "Director,", "", "7", "Profesor de serviciu,", "Profesor de serviciu,", "Director,"]);
  });
});
