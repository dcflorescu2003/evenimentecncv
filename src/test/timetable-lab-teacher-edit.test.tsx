import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AllocationsTab from "@/components/timetable-lab/AllocationsTab";
const m = vi.hoisted(() => ({ update: vi.fn(), in: vi.fn(), remove: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => table === "class_schedules" ? { select: async () => ({ data: [], error: null }) } : { update: m.update, delete: m.remove } } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const row = { id: "a", draft_class_id: "c", subject: "Franceză", weekly_hours: 2, is_group: false, link_id: "coupling", draft_teacher_id: "t", teacher_state: "confirmed" as const, origin: "manual" as const };
function open() {
  m.update.mockReturnValue({ in: m.in }); m.in.mockResolvedValue({ error: null });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  qc.setQueryData(["draft"], { allocations: [row] });
  render(<MemoryRouter initialEntries={["/?vedere=profesori"]}><QueryClientProvider client={qc}><AllocationsTab draftId="d" draftYear="2026-2027" queryKey={["draft"]} classes={[{ id: "c", class_id: "live", name: "IX A", grade: 9, section: "A" }]} teachers={[{ id: "t", name: "Profesor Test", weekly_hours: 2, max_days: null, available_days: [1,2,3,4,5], first_period: 1, last_period: 12 }]} allocations={[row]} rooms={[]} roomRules={[]} onChanged={vi.fn()} onError={vi.fn()} /></QueryClientProvider></MemoryRouter>);
  return qc;
}
describe("Încadrări editabile pe profesori", () => {
  it("scoate clasa doar de la profesor, păstrând disciplina, orele și cuplajul", async () => {
    const qc = open(); fireEvent.click(screen.getByRole("button", { name: "Scoate IX A · Franceză de la profesor" }));
    await waitFor(() => expect(m.in).toHaveBeenCalledWith("id", ["a"]));
    expect(m.update).toHaveBeenCalledWith({ draft_teacher_id: null, teacher_state: "confirmed", origin: "manual" });
    expect(m.remove).not.toHaveBeenCalled();
    expect(qc.getQueryData<{ allocations: typeof row[] }>(["draft"])?.allocations[0]).toEqual({ ...row, draft_teacher_id: null });
  });
  it("actualizează numărul de ore pentru întregul cuplaj din vederea profesorului", async () => {
    open(); const hours = screen.getByLabelText("Ore pe săptămână"); fireEvent.blur(hours, { target: { value: "3" } });
    await waitFor(() => expect(m.update).toHaveBeenCalledWith({ weekly_hours: 3 })); expect(m.in).toHaveBeenCalledWith("id", ["a"]);
  });
  it("nu atribuie nimic înainte de alegerea unei discipline disponibile", () => {
    open(); fireEvent.click(screen.getByRole("button", { name: "Adaugă clasă la Profesor Test" }));
    expect(screen.getByRole("button", { name: "Atribuie disciplina" })).toBeDisabled(); expect(m.update).not.toHaveBeenCalled();
  });
});
