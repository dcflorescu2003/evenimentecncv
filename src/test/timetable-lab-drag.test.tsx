import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import WorkshopView from "@/components/timetable-lab/WorkshopView";
import { generateTimetable, type GeneratorInput } from "@/lib/timetable-lab-generator";
const m = vi.hoisted(() => ({ end: null as any, error: vi.fn() }));
vi.mock("sonner", () => ({ toast: { error: m.error, success: vi.fn() } }));
vi.mock("@/components/timetable-lab/AssistantPanel", () => ({ default: () => null }));
vi.mock("@dnd-kit/core", () => ({ DndContext: ({ children, onDragEnd }: any) => { m.end = onDragEnd; return children; }, DragOverlay: () => null, PointerSensor: {}, MouseSensor: {}, TouchSensor: {}, useSensor: () => ({}), useSensors: () => [], pointerWithin: () => null, useDraggable: () => ({ attributes: {}, listeners: {}, setNodeRef: () => {}, isDragging: false }), useDroppable: () => ({ setNodeRef: () => {}, isOver: false }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const input = (): GeneratorInput => ({ options: { morningEnd: 7, afternoonStart: 4 }, rooms: ["r", "s"].map(id => ({ id, name: id, room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true })), classes: [{ id: "c", class_id: "c", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }], teachers: ["t", "u"].map(id => ({ id, name: id, weekly_hours: 1, max_days: null, available_days: [1,2,3,4,5], first_period: 1, last_period: 12 })), allocations: ["a", "b"].map((id,i) => ({ id, draft_class_id: "c", subject: "Franceză", weekly_hours: 1, is_group: true, link_id: "l", draft_teacher_id: i ? "u" : "t", teacher_state: "confirmed", origin: "manual" })), roomRules: [] });
function open(view: string, disabled = false) { const i = input(), r = generateTimetable(i), change = vi.fn(); render(<MemoryRouter initialEntries={[`/?atelier_view=${view}`]}><WorkshopView draftId="d" input={i} result={r} disabled={disabled} onChange={change} /></MemoryRouter>); return { r, change }; }
describe("Tragere în toate vizualizările propunerii", () => {
  it.each(["clasa", "profesor", "sala"])("mută întregul cuplaj în vederea %s", view => { const { r, change } = open(view); act(() => m.end({ active: { data: { current: { entry: r.entries[0] } } }, over: { data: { current: { day: 5, period: 7 } } } })); expect(change).toHaveBeenCalledOnce(); expect(change.mock.calls[0][0].entries.map((e: any) => [e.day,e.period])).toEqual([[5,7],[5,7]]); });
  it("refuză o mutare după limita de dimineață, fără să schimbe rezultatul", () => { const { r, change } = open("clasa"); act(() => m.end({ active: { data: { current: { entry: r.entries[0] } } }, over: { data: { current: { day: 5, period: 8 } } } })); expect(change).not.toHaveBeenCalled(); expect(m.error).toHaveBeenCalled(); });
  it("nu permite mutarea unui rezultat invalidat", () => { const { r, change } = open("sala", true); act(() => m.end({ active: { data: { current: { entry: r.entries[0] } } }, over: { data: { current: { day: 5, period: 7 } } } })); expect(change).not.toHaveBeenCalled(); });
});
