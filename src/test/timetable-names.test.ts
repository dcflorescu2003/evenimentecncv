import { describe, it, expect } from "vitest";
import { liveTeacherName, storedNameToTeacherId } from "@/lib/timetable-names";

const rows = [
  { teacher_name: "Denes Clarra", teacher_ids: ["dc"] },
  { teacher_name: "Diaconu Anca / Denes Clarra", teacher_ids: ["da", "dc"] },
  { teacher_name: "Tatu Simona / XY", teacher_ids: ["ts"] },
  { teacher_name: "FC", teacher_ids: [] },
];
const profiles = new Map([["dc", "Deneș Clara"], ["da", "Diaconu Anca"]]);

describe("numele profesorilor din orar", () => {
  it("folosește numele curent din cont, nu textul salvat la import", () => {
    const m = storedNameToTeacherId(rows);
    expect(liveTeacherName("Denes Clarra", m, profiles)).toBe("Deneș Clara");
  });
  it("leagă și profesorii care apar doar la ore pe grupe", () => {
    expect(storedNameToTeacherId(rows).get("Diaconu Anca")).toBe("da");
  });
  it("păstrează textul din orar când profesorul nu are cont legat", () => {
    const m = storedNameToTeacherId(rows);
    expect(liveTeacherName("FC", m, profiles)).toBe("FC");
    expect(liveTeacherName("XY", m, profiles)).toBe("XY");
    expect(liveTeacherName("Tatu Simona", m, profiles)).toBe("Tatu Simona");
  });
  it("nu leagă un nume care apare la doi profesori diferiți", () => {
    const m = storedNameToTeacherId([{ teacher_name: "Pop Ana", teacher_ids: ["a"] }, { teacher_name: "Pop Ana", teacher_ids: ["b"] }]);
    expect(m.has("Pop Ana")).toBe(false);
  });
});
