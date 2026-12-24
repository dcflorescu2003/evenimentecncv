import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import GeneratorTab from "@/components/timetable-lab/GeneratorTab";
import type { GeneratorInput, GenerationResult } from "@/lib/timetable-lab-generator";

const mock = vi.hoisted(() => ({ stored: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const chain = { select: () => chain, eq: () => chain, order: () => chain, range: () => chain,
    maybeSingle: async () => ({ data: mock.stored, error: null }) };
  return chain;
} } }));
afterEach(cleanup);
const input: GeneratorInput = {
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: [{ id: "r", name: "Sala 1", room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true }],
  classes: [{ id: "c", class_id: "c", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }],
  teachers: [{ id: "t", name: "Profesor Test", weekly_hours: 2, max_days: null, available_days: [1], first_period: 1, last_period: 7 }],
  allocations: ["Matematică", "Fizică"].map((subject, n) => ({ id: `a${n}`, draft_class_id: "c", draft_teacher_id: "t", subject, weekly_hours: 1, is_group: false, link_id: null, teacher_state: "confirmed", origin: "manual" })),
};
const result: GenerationResult = { version: 1, complete: true, total: 2, placed: 2, unplaced: [], issues: [], teacherGaps: 0, classGaps: 0, elapsedMs: 0,
  entries: input.allocations.map(a => ({ allocation_id: a.id, occurrence: 0, day: 1, period: 1, room_id: "r" })) };
describe("Master cu reguli încălcate temporar", () => {
  it("păstrează atelierul deschis și fiecare oră suprapusă accesibilă pentru reparare", async () => {
    mock.stored = { input_snapshot: input, result };
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={["/?atelier_view=master"]}><GeneratorTab draftId="test" input={input} /></MemoryRouter>
    </QueryClientProvider>);
    expect(await screen.findByTestId("timetable-master")).toBeInTheDocument();
    const slot = screen.getByTestId("master-slot-c-1-1");
    expect(within(slot).getAllByRole("button")).toHaveLength(2);
    fireEvent.click(within(slot).getByRole("button", { name: /Mută Fizică/ }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Aplică mutarea" })).toBeEnabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Aplică mutarea" }));
    expect(screen.getByTestId("timetable-master")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvează rezultatul în laborator" })).toBeEnabled();
    expect(screen.getByRole("status", { name: "Reguli de reparat" })).toBeInTheDocument();
  });
});