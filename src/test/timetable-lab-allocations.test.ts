import { describe, it, expect } from "vitest";
import {
  buildSourceBundles, checkAllocations, hoursByClass, hoursByTeacher, previousGrade, proposeAllocations, sumHours,
  type AllocationRow, type LabClassRef, type SourceLesson,
} from "@/lib/timetable-lab-allocations";

const lesson = (class_id: string, day: number, period: number, subject: string, teacher_ids: string[]): SourceLesson =>
  ({ class_id, day, period, subject, teacher_ids });
const row = (over: Partial<AllocationRow>): AllocationRow => ({
  id: Math.random().toString(36), draft_class_id: "c", subject: "Matematică", weekly_hours: 1, is_group: false,
  link_id: null, draft_teacher_id: "t", teacher_state: "confirmed", origin: "timetable", ...over,
});

describe("laborator orar — încadrări citite din orar", () => {
  it("numărul de ore al unei discipline este de câte ori apare pe săptămână", () => {
    const bundles = buildSourceBundles([
      lesson("9a", 1, 1, "Mate", ["pop"]), lesson("9a", 2, 3, "Mate", ["pop"]), lesson("9a", 4, 2, "Mate", ["pop"]),
      lesson("9a", 1, 2, "Fiz", ["ion"]),
    ]);
    expect(bundles).toHaveLength(2);
    const mate = bundles.find((b) => b.parts[0].subject === "Matematică")!;
    expect(mate.hours).toBe(3);
    expect(mate.parts).toEqual([{ class_id: "9a", subject: "Matematică", teacher_id: "pop", is_group: false }]);
  });

  it("o oră cu doi profesori devine două grupe ținute în același timp", () => {
    const [b] = buildSourceBundles([
      lesson("9a", 1, 8, "Informatică", ["a", "b"]), lesson("9a", 1, 9, "Informatică", ["a", "b"]),
    ]);
    expect(b.hours).toBe(2);
    expect(b.parts.map((p) => [p.teacher_id, p.is_group])).toEqual([["a", true], ["b", true]]);
  });

  it("două clase care împart profesorul de germană în aceeași oră formează un cuplaj", () => {
    const bundles = buildSourceBundles([
      lesson("9a", 1, 5, "Limba germană", ["tena"]),
      lesson("9d", 1, 5, "Limba franceză / Limba germană", ["tatu", "tena"]),
      lesson("9b", 1, 5, "Istorie", ["alt"]),
    ]);
    expect(bundles).toHaveLength(2);
    const coupled = bundles.find((b) => b.parts.length > 1)!;
    expect(coupled.parts.map((p) => `${p.class_id}:${p.subject}:${p.teacher_id}`).sort())
      .toEqual(["9a:Limba germană:tena", "9d:Limba franceză:tatu", "9d:Limba germană:tena"]);
  });
});

describe("laborator orar — sugestii de profesori", () => {
  const classes: LabClassRef[] = [
    { class_id: "9a", grade: 9, section: "A" }, { class_id: "10a", grade: 10, section: "A" },
    { class_id: "12a", grade: 12, section: "A" }, { class_id: "5a", grade: 5, section: "A" }, { class_id: "8a", grade: 8, section: "A" },
  ];
  const bundles = buildSourceBundles([
    lesson("9a", 1, 1, "Matematică", ["m9"]), lesson("10a", 1, 1, "Matematică", ["m10"]), lesson("12a", 1, 1, "Matematică", ["m12"]),
    lesson("5a", 1, 1, "Matematică", ["m5"]), lesson("8a", 1, 1, "Matematică", ["m8"]),
    lesson("10a", 1, 2, "Chimie", ["c10"]),
  ]);
  const propose = (mode: "same" | "next") => proposeAllocations({ bundles, sourceClasses: classes, targetClasses: classes, mode });
  const find = (rows: ReturnType<typeof propose>, class_id: string, subject: string) => rows.find((r) => r.class_id === class_id && r.subject === subject)!;

  it("IX primește de la XII și V de la VIII; celelalte de la clasa de dedesubt", () => {
    expect([9, 5, 10, 6].map(previousGrade)).toEqual([12, 8, 9, 5]);
  });

  it("fără an nou, fiecare clasă își păstrează profesorii, ca încadrări confirmate", () => {
    const m = find(propose("same"), "10a", "Matematică");
    expect([m.teacher_id, m.teacher_state, m.origin]).toEqual(["m10", "confirmed", "timetable"]);
  });

  it("la an nou, profesorul lui IX A este sugerat la X A (continuitate)", () => {
    const m = find(propose("next"), "10a", "Matematică");
    expect([m.teacher_id, m.teacher_state, m.origin]).toEqual(["m9", "suggested", "continuity"]);
  });

  it("cine a terminat XII A este sugerat la IX A, iar cine a terminat VIII A la V A (ciclu nou)", () => {
    const rows = propose("next");
    expect([find(rows, "9a", "Matematică").teacher_id, find(rows, "9a", "Matematică").origin]).toEqual(["m12", "new_cycle"]);
    expect([find(rows, "5a", "Matematică").teacher_id, find(rows, "5a", "Matematică").origin]).toEqual(["m8", "new_cycle"]);
  });

  it("o disciplină pe care clasa de dedesubt nu o avea rămâne sugerată celui care a avut nivelul", () => {
    const c = find(propose("next"), "10a", "Chimie");
    expect([c.teacher_id, c.teacher_state, c.origin]).toEqual(["c10", "suggested", "same_level"]);
  });

  it("la grupe, cei doi profesori ai clasei de dedesubt urcă amândoi, fiecare la o grupă", () => {
    const cls: LabClassRef[] = [{ class_id: "9a", grade: 9, section: "A" }, { class_id: "10a", grade: 10, section: "A" }];
    const rows = proposeAllocations({
      bundles: buildSourceBundles([lesson("9a", 1, 1, "Informatică", ["x", "y"]), lesson("10a", 1, 1, "Informatică", ["p", "q"])]),
      sourceClasses: cls, targetClasses: cls, mode: "next",
    }).filter((r) => r.class_id === "10a");
    expect(rows.map((r) => r.teacher_id)).toEqual(["x", "y"]);
    expect(new Set(rows.map((r) => r.link_key)).size).toBe(1);
    expect(rows[0].link_key).not.toBeNull();
  });

  it("orarul anului dinainte: clasele au urcat, deci nivelul lor de atunci era cel de dedesubt", () => {
    // în orarul vechi, rândul „10a” era IX A și avea profesorul m9
    const now: LabClassRef[] = [{ class_id: "10a", grade: 10, section: "A" }, { class_id: "11a", grade: 11, section: "A" }];
    const rows = proposeAllocations({
      bundles: buildSourceBundles([lesson("10a", 1, 1, "Matematică", ["m9"]), lesson("11a", 1, 1, "Matematică", ["m10"])]),
      sourceClasses: now.map((c) => ({ ...c, grade: previousGrade(c.grade) })), targetClasses: now, mode: "next",
    });
    const m = rows.find((r) => r.class_id === "10a")!;
    expect([m.teacher_id, m.origin]).toEqual(["m9", "continuity"]);
  });
});

describe("laborator orar — ore și verificări la încadrări", () => {
  it("orele ținute în același timp se numără o singură dată", () => {
    expect(sumHours([{ weekly_hours: 3, link_id: "l" }, { weekly_hours: 3, link_id: "l" }, { weekly_hours: 2, link_id: null }])).toBe(5);
  });

  it("profesorul care ține două clase cuplate are orele numărate o dată, iar clasa pe grupe la fel", () => {
    const rows = [
      row({ draft_class_id: "9a", draft_teacher_id: "tena", link_id: "l", weekly_hours: 2 }),
      row({ draft_class_id: "9d", draft_teacher_id: "tena", link_id: "l", weekly_hours: 2 }),
      row({ draft_class_id: "9d", draft_teacher_id: "tatu", link_id: "l", weekly_hours: 2 }),
    ];
    expect(hoursByTeacher(rows).get("tena")).toBe(2);
    expect(hoursByClass(rows).get("9d")).toBe(2);
  });

  it("semnalează disciplinele fără profesor, sugestiile neconfirmate și posturile fără persoană", () => {
    const issues = checkAllocations(
      [
        row({ draft_class_id: "a", subject: "Fizică", draft_teacher_id: null }),
        row({ draft_class_id: "a", teacher_state: "suggested" }),
        row({ draft_class_id: "a", draft_teacher_id: "post", weekly_hours: 4 }),
      ],
      [{ id: "a", name: "IX A" }, { id: "b", name: "IX B" }],
      [{ id: "t", name: "Pop Ion", is_placeholder: false }, { id: "post", name: "Suplinitor Chimie", is_placeholder: true }],
    );
    expect(issues).toEqual([
      { level: "error", text: "IX A: fără profesor la Fizică." },
      { level: "error", text: "IX B: nu are nicio disciplină în încadrări." },
      { level: "warning", text: "1 sugestie de profesor așteaptă confirmarea." },
      { level: "warning", text: "Suplinitor Chimie: post fără persoană, cu 4 ore. Atribuie persoana când apare." },
    ]);
  });

  it("fără încadrări, spune doar că trebuie preluate", () => {
    expect(checkAllocations([], [{ id: "a", name: "IX A" }], [])).toEqual([
      { level: "warning", text: "Încadrările nu au fost preluate încă în această variantă." },
    ]);
  });
});
