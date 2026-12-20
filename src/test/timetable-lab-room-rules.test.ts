import { describe, it, expect } from "vitest";
import type { SetupRoom } from "@/lib/timetable-lab";
import { couplingCandidates, type AllocationRow } from "@/lib/timetable-lab-allocations";
import { checkRoomRules, describeRoomRule, proposeDefaultRoomRules, roomRuleFor, type RoomRule } from "@/lib/timetable-lab-room-rules";

const room = (name: string, over: Partial<SetupRoom> = {}): SetupRoom => ({
  id: name, name, room_type: "it_lab", capacity: 32, max_simultaneous_classes: 1, allows_floating: false, use_in_timetable: true, ...over,
});
const row = (over: Partial<AllocationRow>): AllocationRow => ({
  id: Math.random().toString(36), draft_class_id: "9a", subject: "Informatică", weekly_hours: 1, is_group: false,
  link_id: null, draft_teacher_id: "t", teacher_state: "confirmed", origin: "timetable", ...over,
});
const rooms = [
  room("Info"), room("AEL"), room("Info1"), room("Info2"), room("ECDL"),
  room("Sala 1", { room_type: "standard" }), room("Sala de sport", { room_type: "sport", capacity: null, max_simultaneous_classes: 2 }),
];
const withIds = (list: ReturnType<typeof proposeDefaultRoomRules>): RoomRule[] => list.map((r, i) => ({ ...r, id: `r${i}` }));
const classes = [{ id: "9a", name: "IX A", student_count: 30 }, { id: "10b", name: "X B", student_count: 30 }, { id: "9b", name: "IX B", student_count: 30 }];

describe("laborator orar — regulile obișnuite de săli", () => {
  const rules = withIds(proposeDefaultRoomRules(rooms, []));
  const find = (subject: string, kind: string) => rules.find((r) => r.subject === subject && r.lesson_kind === kind)!;

  it("TIC se ține doar în laboratoarele mari, Info și AEL", () => {
    const tic = find("TIC", "any");
    expect(tic.is_strict).toBe(true);
    expect(tic.room_ids).toEqual(["Info", "AEL"]);
    expect(tic.reserve_room_ids).toEqual([]);
  });

  it("laboratorul de informatică pe grupe: doar Info1 și Info2, cu AEL și Info ca rezervă", () => {
    const lab = find("Informatică", "group");
    expect(lab.is_strict).toBe(true);
    expect(lab.room_ids).toEqual(["Info1", "Info2"]);
    expect([...lab.reserve_room_ids].sort()).toEqual(["AEL", "Info"]);
  });

  it("teoria de informatică: de preferat în laboratoarele mari, dar poate fi și în sala clasei", () => {
    const theory = find("Informatică", "whole");
    expect(theory.is_strict).toBe(false);
    expect(theory.room_ids).toEqual(["Info", "AEL"]);
  });

  it("ECDL nu este propus ca sală de rezervă", () => {
    expect(rules.flatMap((r) => [...r.room_ids, ...r.reserve_room_ids])).not.toContain("ECDL");
  });

  it("educația fizică se ține doar în spațiile de sport", () => {
    expect(find("Educație fizică", "any").room_ids).toEqual(["Sala de sport"]);
  });

  it("nu propune din nou o regulă care există deja și nici una fără săli în variantă", () => {
    expect(proposeDefaultRoomRules(rooms, rules)).toEqual([]);
    const noLabs = proposeDefaultRoomRules(rooms.filter((r) => r.room_type !== "it_lab"), []);
    expect(noLabs.map((r) => r.subject)).toEqual(["Educație fizică"]);
  });

  it("ora pe grupe ia regula laboratorului, ora cu toată clasa ia regula teoriei", () => {
    expect(roomRuleFor(row({ is_group: true }), rules)?.lesson_kind).toBe("group");
    expect(roomRuleFor(row({ is_group: false }), rules)?.lesson_kind).toBe("whole");
    expect(roomRuleFor(row({ subject: "TIC", is_group: true }), rules)?.subject).toBe("TIC");
    expect(roomRuleFor(row({ subject: "Matematică" }), rules)).toBeNull();
  });

  it("descrierea spune dacă sala clasei este permisă", () => {
    const name = (id: string) => id;
    expect(describeRoomRule(find("Informatică", "group"), name)).toBe("doar în Info1, Info2 (rezervă: Info, AEL)");
    expect(describeRoomRule(find("Informatică", "whole"), name)).toBe("de preferat în Info, AEL; altfel în sala clasei");
  });
});

describe("laborator orar — verificarea regulilor de săli", () => {
  const rules = withIds(proposeDefaultRoomRules(rooms, []));

  it("fără reguli, orele de TIC și laboratoarele sunt semnalate ca problemă, teoria doar ca avertizare", () => {
    const issues = checkRoomRules([], rooms, [row({ subject: "TIC" }), row({ is_group: true }), row({})], classes);
    expect(issues.filter((i) => i.level === "error").map((i) => i.text.split(":")[0])).toEqual(["TIC", "Informatică (orele pe grupe)"]);
    expect(issues.filter((i) => i.level === "warning")).toHaveLength(1);
  });

  it("cu regulile obișnuite și două grupe în același timp nu rămâne nimic de lămurit", () => {
    const lab = [row({ is_group: true, link_id: "l" }), row({ is_group: true, link_id: "l" })];
    expect(checkRoomRules(rules, rooms, [...lab, row({ subject: "TIC" })], classes)).toEqual([]);
  });

  it("două clase de intensiv cu laborator în același timp încap datorită sălilor de rezervă, a treia nu", () => {
    const four = ["9a", "9a", "10b", "10b"].map((c) => row({ draft_class_id: c, is_group: true, link_id: "l" }));
    expect(checkRoomRules(rules, rooms, four, classes)).toEqual([]);
    const six = [...four, ...["9b", "9b"].map((c) => row({ draft_class_id: c, is_group: true, link_id: "l" }))];
    const issues = checkRoomRules(rules, rooms, six, classes);
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe("error");
    expect(issues[0].text).toContain("6 ore în același timp");
    expect(issues[0].text).toContain("cel mult 4");
  });

  it("la sport, plafonul sălii spune câte clase pot fi cuplate", () => {
    const sport = (c: string) => row({ draft_class_id: c, subject: "Educație fizică", link_id: "s" });
    expect(checkRoomRules(rules, rooms, [sport("9a"), sport("10b")], classes)).toEqual([]);
    expect(checkRoomRules(rules, rooms, [sport("9a"), sport("10b"), sport("9b")], classes)[0].level).toBe("error");
  });

  it("o regulă ale cărei săli au fost scoase din orar este o problemă", () => {
    const off = rooms.map((r) => (r.room_type === "sport" ? { ...r, use_in_timetable: false } : r));
    const issues = checkRoomRules(rules, off, [], classes);
    expect(issues).toHaveLength(1);
    expect(issues[0].text).toContain("Educație fizică");
  });

  it("avertizează când clasa întreagă nu încape în nicio sală obligatorie", () => {
    const big = [{ id: "9a", name: "IX A", student_count: 34 }];
    const issues = checkRoomRules(rules, rooms, [row({ subject: "TIC" })], big);
    expect(issues).toEqual([{ level: "warning", text: "IX A: 34 elevi la TIC, dar cea mai mare sală din regulă are 32 locuri." }]);
  });
});

describe("laborator orar — ce se poate cupla", () => {
  it("se pot cupla doar orele cu același număr de ore, altele decât cele deja cuplate cu ea", () => {
    const a = row({ id: "a", weekly_hours: 2, link_id: "l" });
    const partner = row({ id: "p", weekly_hours: 2, link_id: "l" });
    const same = row({ id: "s", weekly_hours: 2 });
    const other = row({ id: "o", weekly_hours: 3 });
    expect(couplingCandidates(a, [a, partner, same, other]).map((r) => r.id)).toEqual(["s"]);
  });
});
