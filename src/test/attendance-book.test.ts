import { describe, it, expect } from "vitest";
import { buildDayRows, monthWorkdays } from "@/lib/attendance-book";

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
});
