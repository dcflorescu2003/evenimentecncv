import { describe, expect, it } from "vitest";
import {
  buildCurrentTimetableModel,
  currentTimetableUpdates,
  currentTimetableWarnings,
  previewCurrentMasterDrop,
  previewCurrentMasterRoomDrop,
  type CurrentScheduleEntry,
  type CurrentTimetableClass,
} from "@/lib/current-timetable-master";

const classes: CurrentTimetableClass[] = [
  { id: "c1", display_name: "IX A", academic_year: "2026-2027", grade_number: 9, section: "A" },
  { id: "c2", display_name: "IX B", academic_year: "2026-2027", grade_number: 9, section: "B" },
];
const rooms = [{ id: "r1", name: "Sala 1" }, { id: "r2", name: "Sala 2" }];
const teacherNames = new Map([["t1", "Popescu Ion"], ["t2", "Ionescu Ana"]]);

function entry(id: string, class_id: string, period: number, patch: Partial<CurrentScheduleEntry> = {}): CurrentScheduleEntry {
  return {
    id,
    schedule_id: `schedule-${class_id}`,
    class_id,
    day_of_week: 1,
    period,
    subject: "Matematică",
    teacher_name: "Popescu Ion",
    room: "Sala 1",
    teacher_ids: ["t1"],
    ...patch,
  };
}

function model(entries: CurrentScheduleEntry[]) {
  return buildCurrentTimetableModel({ classes, entries, rooms, teacherNames });
}

describe("Master pentru orarul curent", () => {
  it("schimbă două ore ale aceleiași clase și păstrează profesorii la salvare", () => {
    const m = model([entry("e1", "c1", 1), entry("e2", "c1", 2, { subject: "Fizică", teacher_name: "Ionescu Ana", teacher_ids: ["t2"], room: "Sala 2" })]);
    const moved = previewCurrentMasterDrop(m.input, m.result, m.result.entries[0], "c1", 1, 2);
    expect(moved.swapped).toBe(true);
    expect(moved.issues).toEqual([]);
    expect(moved.result.entries.map(e => [e.allocation_id, e.period])).toEqual([["e1:0", 2], ["e2:0", 1]]);
    const updates = currentTimetableUpdates(m, moved.result);
    expect(updates).toHaveLength(2);
    expect(updates.find(u => u.id === "e1")).toMatchObject({ day_of_week: 1, period: 2, teacher_ids: ["t1"], teacher_name: "Popescu Ion" });
    expect(updates.find(u => u.id === "e2")).toMatchObject({ day_of_week: 1, period: 1, teacher_ids: ["t2"], teacher_name: "Ionescu Ana" });
  });

  it("refuză tragerea unei ore pe rândul altei clase", () => {
    const m = model([entry("e1", "c1", 1)]);
    const moved = previewCurrentMasterDrop(m.input, m.result, m.result.entries[0], "c2", 1, 2);
    expect(moved.issues).toEqual(["Trage ora pe rândul clasei ei."]);
    expect(moved.result).toBe(m.result);
  });

  it("mută întregul rând pe altă oră, dar schimbă sala doar pentru segmentul ales", () => {
    const m = model([entry("e1", "c1", 1, {
      subject: "Informatică / TIC",
      teacher_name: "Popescu Ion / Ionescu Ana",
      teacher_ids: ["t1", "t2"],
      room: "Sala 1 / Sala 1",
    })]);
    const moved = previewCurrentMasterRoomDrop(m.input, m.result, m.result.entries[0], "r2", 2, 4);
    expect(moved.issues).toEqual([]);
    expect(moved.result.entries.map(e => [e.day, e.period, e.room_id])).toEqual([[2, 4, "r2"], [2, 4, "r1"]]);
    const updates = currentTimetableUpdates(m, moved.result);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      id: "e1",
      day_of_week: 2,
      period: 4,
      room: "Sala 2 / Sala 1",
      subject: "Informatică / TIC",
      teacher_name: "Popescu Ion / Ionescu Ana",
      teacher_ids: ["t1", "t2"],
    });
  });

  it("nu produce scrieri când orarul nu s-a schimbat", () => {
    const m = model([entry("e1", "c1", 1)]);
    expect(currentTimetableUpdates(m, m.result)).toEqual([]);
  });

  it("semnalează profesorul ocupat fără să blocheze repararea manuală", () => {
    const m = model([
      entry("e1", "c1", 1),
      entry("e2", "c2", 1, { subject: "Fizică", room: "Sala 2" }),
    ]);
    const warnings = currentTimetableWarnings(m.input, m.result.entries);
    expect(warnings).toContain("Popescu Ion are ore suprapuse luni, ora 1.");
    const moved = previewCurrentMasterDrop(m.input, m.result, m.result.entries[0], "c1", 1, 2);
    expect(moved.issues).toEqual([]);
    expect(moved.warnings).not.toContain("Popescu Ion are ore suprapuse luni, ora 1.");
  });
});
