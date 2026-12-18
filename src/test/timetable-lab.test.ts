import { describe, it, expect } from "vitest";
import { defaultCapacity, checkTeachers, daysLabel, suggestedTeachingDays, teacherDayPlan, type SetupTeacher, checkSetup, inferClassSetup, inferRoomType, roomsUsedInTimetable, seedRoom, type SetupClass, type SetupRoom, type TimetableLesson } from "@/lib/timetable-lab";

const lessons = (class_id: string, room: string | null, periods: number[]): TimetableLesson[] =>
  periods.map((period) => ({ class_id, period, room }));

describe("laborator orar — valori deduse din orarul existent", () => {
  it("clasele care încep de la ora a 4-a sunt în schimbul de după-amiază", () => {
    const out = inferClassSetup(["dim", "da"], [
      ...lessons("dim", "Sala 1", [1, 2, 3, 4, 5, 6]),
      ...lessons("da", "Sala 1", [4, 5, 6, 7, 8, 9]),
    ]);
    expect(out.find((c) => c.class_id === "dim")!.shift).toBe(1);
    expect(out.find((c) => c.class_id === "da")!.shift).toBe(2);
  });

  it("aceeași sală poate fi sală de bază pentru o clasă de dimineață și una de după-amiază", () => {
    const out = inferClassSetup(["dim", "da"], [
      ...lessons("dim", "Sala 7", [1, 2, 3, 4]),
      ...lessons("da", "Sala 7", [6, 7, 8, 9]),
    ]);
    expect(out.map((c) => c.base_room_name)).toEqual(["Sala 7", "Sala 7"]);
  });

  it("în același schimb, sala rămâne clasei care stă cele mai multe ore în ea", () => {
    const out = inferClassSetup(["a", "b"], [
      ...lessons("a", "Sala 11", [1, 2, 3]), ...lessons("a", "Sala 12", [4, 5]),
      ...lessons("b", "Sala 11", [1, 2, 3, 4, 5, 6]),
    ]);
    expect(out.find((c) => c.class_id === "b")!.base_room_name).toBe("Sala 11");
    expect(out.find((c) => c.class_id === "a")!.base_room_name).toBe("Sala 12");
  });

  it("o clasă plimbată prin multe săli este marcată fără sală proprie", () => {
    const moved = Array.from({ length: 10 }, (_, i) => lessons("f", `Sala ${i + 1}`, [1, 2, 3])).flat();
    const [c] = inferClassSetup(["f"], moved);
    expect(c.is_floating).toBe(true);
    expect(c.base_room_name).toBeNull();
  });

  it("orele pe grupe nu decid sala de bază", () => {
    const [c] = inferClassSetup(["c"], [
      ...lessons("c", "Info1 / Info2", [1, 2, 3, 4, 5, 6]),
      ...lessons("c", "Sala 10", [1, 2, 3, 4]),
    ]);
    expect(c.base_room_name).toBe("Sala 10");
  });

  it("o sală care nu există în variantă nu devine sală de bază; se alege următoarea", () => {
    const [c] = inferClassSetup(["a"], [
      ...lessons("a", "Sala veche", [1, 2, 3, 4, 5, 6]), ...lessons("a", "Sala 6", [1, 2, 3]),
    ], ["Sala 6"]);
    expect(c).toMatchObject({ base_room_name: "Sala 6", is_floating: false });
  });

  it("o clasă fără orar nu este marcată fără sală proprie", () => {
    expect(inferClassSetup(["x"], [])[0]).toEqual({ class_id: "x", shift: 1, is_floating: false, base_room_name: null });
  });

  it("recunoaște tipul sălii după nume", () => {
    expect(inferRoomType("Sala 12")).toBe("standard");
    expect(inferRoomType("Lab. fizică")).toBe("laboratory");
    expect(inferRoomType("Info2")).toBe("it_lab");
    expect(inferRoomType("Cabinet Psih")).toBe("small_group");
    expect(inferRoomType("Biblioteca")).toBe("small_group");
    expect(inferRoomType("Terenul de sport")).toBe("sport");
    expect(inferRoomType("Hol Cancelarie")).toBe("other");
  });

  it("sala de sport primește cel mult două clase, iar sălile mici pornesc cu 20 de locuri", () => {
    expect(seedRoom({ id: "s", name: "Sala de sport" }, true).max_simultaneous_classes).toBe(2);
    expect(seedRoom({ id: "c", name: "Cabinet Lb" }, true)).toMatchObject({ capacity: 20, allows_floating: false });
    expect(seedRoom({ id: "1", name: "Sala 1" }, true)).toMatchObject({ capacity: 32, allows_floating: true });
  });

  it("sălile care nu apar în orar sunt scoase implicit", () => {
    const used = roomsUsedInTimetable([{ class_id: "a", period: 1, room: "Info1 / Info2" }]);
    expect(used.has("info2")).toBe(true);
    expect(seedRoom({ id: "h", name: "Hol Amfiteatru" }, used.has("hol amfiteatru")).use_in_timetable).toBe(false);
  });
});

describe("laborator orar — verificări", () => {
  const room = (over: Partial<SetupRoom>): SetupRoom => ({
    id: "r1", name: "Sala 1", room_type: "standard", capacity: 30, max_simultaneous_classes: 1,
    allows_floating: true, use_in_timetable: true, ...over,
  });
  const cls = (over: Partial<SetupClass>): SetupClass => ({
    class_id: "c1", name: "IX A", shift: 1, is_floating: false, base_room_id: "r1", student_count: 28, ...over,
  });

  it("nu semnalează nimic când totul este completat", () => {
    expect(checkSetup([room({})], [cls({})])).toEqual([]);
  });
  it("semnalează clasa fără sală de bază care nu este marcată fără sală proprie", () => {
    expect(checkSetup([room({})], [cls({ base_room_id: null })])[0].level).toBe("error");
    expect(checkSetup([room({})], [cls({ base_room_id: null, is_floating: true })])).toEqual([]);
  });
  it("semnalează clasa cu mai mulți elevi decât locurile din sala de bază", () => {
    const issues = checkSetup([room({ capacity: 26 })], [cls({ student_count: 31 })]);
    expect(issues).toEqual([{ level: "warning", text: "IX A: 31 elevi, dar Sala 1 are 26 locuri." }]);
  });
  it("semnalează clasele fără sală proprie când nicio sală nu le poate primi", () => {
    const issues = checkSetup([room({ allows_floating: false })], [cls({ base_room_id: null, is_floating: true })]);
    expect(issues.some((i) => i.level === "error" && i.text.startsWith("Dimineață"))).toBe(true);
  });
  it("avertizează când lipsește numărul de locuri, mai puțin la sport", () => {
    const issues = checkSetup([room({ id: "a", name: "Cabinet Lb", capacity: null }), room({ id: "b", name: "Sala de sport", room_type: "sport", capacity: null })], []);
    expect(issues).toEqual([{ level: "warning", text: "Cabinet Lb: numărul de locuri nu este completat." }]);
  });
});

describe("laborator orar — zilele profesorilor", () => {
  const teacher = (p: Partial<SetupTeacher>): SetupTeacher => ({
    id: "t", name: "Popescu Ana", weekly_hours: 20, max_days: null, available_days: [1, 2, 3, 4, 5], first_period: null, last_period: null, ...p,
  });

  it("cine are 20 de ore sau mai mult este disponibil 5 zile", () => {
    expect(suggestedTeachingDays(20)).toEqual({ min: 5, max: 5 });
    expect(suggestedTeachingDays(30)).toEqual({ min: 5, max: 5 });
  });

  it("6 ore se grupează în 1–2 zile, 10 ore în 2–3 zile", () => {
    expect(suggestedTeachingDays(6)).toEqual({ min: 1, max: 2 });
    expect(suggestedTeachingDays(10)).toEqual({ min: 2, max: 3 });
    expect(daysLabel(suggestedTeachingDays(6))).toBe("1–2 zile");
  });

  it("fără ore nu se propune nicio zi", () => {
    expect(suggestedTeachingDays(0)).toEqual({ min: 0, max: 0 });
  });

  it("alegerea făcută de mână și zilele bifate limitează regula automată", () => {
    expect(teacherDayPlan(teacher({ weekly_hours: 10, max_days: 2 }))).toEqual({ min: 2, max: 2 });
    expect(teacherDayPlan(teacher({ weekly_hours: 10, available_days: [2] }))).toEqual({ min: 1, max: 1 });
    expect(daysLabel(teacherDayPlan(teacher({ weekly_hours: 10, available_days: [2] })))).toBe("1 zi");
  });

  it("semnalează orele care nu încap în zilele și intervalul alese", () => {
    const issues = checkTeachers([teacher({ weekly_hours: 10, available_days: [1], first_period: 1, last_period: 6 })]);
    expect(issues).toEqual([{ level: "error", text: "Popescu Ana: 10 ore nu încap în 1 zi cu cel mult 6 ore pe zi." }]);
  });

  it("avertizează la peste 7 ore pe zi și la profesori fără ore, dar nu la un program obișnuit", () => {
    expect(checkTeachers([teacher({ weekly_hours: 10, max_days: 1 })])[0].level).toBe("warning");
    expect(checkTeachers([teacher({ weekly_hours: 0 })])[0].text).toContain("nu are ore");
    expect(checkTeachers([teacher({ weekly_hours: 30 }), teacher({ weekly_hours: 6 })])).toEqual([]);
  });

  it("avertizează când varianta nu are încă profesori", () => {
    expect(checkTeachers([])).toHaveLength(1);
  });
});

describe("laborator orar — locuri de pornire în săli", () => {
  it("săli numerotate, Amfiteatru, laboratoare, Info și AEL au 32 de locuri", () => {
    for (const [name, type] of [["Sala 3", "standard"], ["Amfiteatru", "standard"], ["Lab. fizică", "laboratory"], ["Info1", "it_lab"], ["AEL", "it_lab"]] as const) {
      expect(defaultCapacity(name, type)).toBe(32);
    }
  });
  it("Sala 12 are 28 de locuri", () => {
    expect(seedRoom({ id: "12", name: "Sala 12" }, true).capacity).toBe(28);
  });
  it("celelalte spații pornesc cu 20 de locuri, iar la sport nu se completează", () => {
    expect(defaultCapacity("Bibliotecă", "small_group")).toBe(20);
    expect(defaultCapacity("ECDL", "it_lab")).toBe(20);
    expect(defaultCapacity("Sala de sport", "sport")).toBeNull();
  });
});
