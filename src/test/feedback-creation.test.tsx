import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import FeedbackEditorPage from "@/pages/feedback/FeedbackEditorPage";

const mocks = vi.hoisted(() => ({ insert: vi.fn(), questions: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "cse-account" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    const query = {
      select: () => query, eq: () => query, order: () => query, limit: () => query,
      maybeSingle: async () => ({ data: null, error: null }),
      single: async () => ({ data: { id: "created-form" }, error: null }),
      insert: (payload: unknown) => {
        if (table === "feedback_forms") { mocks.insert(payload); return query; }
        mocks.questions(payload);
        return Promise.resolve({ error: null });
      },
    };
    return query;
  },
} }));
vi.mock("@/components/clubs/ClassEligibilityPicker", () => ({ ClassEligibilityPicker: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Crearea feedbackului CSE pentru toți elevii", () => {
  it.each([
    ["Salvează draft", "draft"],
    ["Publică", "active"],
  ])("%s păstrează creatorul autentificat și nu restrânge clasele", async (button, status) => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><FeedbackEditorPage mode="cse" /></MemoryRouter>
    </QueryClientProvider>);
    fireEvent.change(screen.getAllByRole("textbox")[0], { target: { value: "Opinia elevilor" } });
    fireEvent.change(screen.getByPlaceholderText("Scrie întrebarea…"), { target: { value: "Cum a fost activitatea?" } });
    fireEvent.click(screen.getByRole("button", { name: button }));
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      created_by: "cse-account", is_cse: true, audience: "students", type: "general",
      eligible_classes: null, eligible_grades: null, status,
    })));
    await waitFor(() => expect(mocks.questions).toHaveBeenCalledWith([
      expect.objectContaining({ form_id: "created-form", text: "Cum a fost activitatea?" }),
    ]));
  });
});