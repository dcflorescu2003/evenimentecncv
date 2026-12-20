import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { VrMaterialPicker, type VrMaterial } from "@/components/smartlab/VrMaterialPicker";

const mocks = vi.hoisted(() => ({ from: vi.fn(), eq: vi.fn(), range: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const materials: VrMaterial[] = [
  { id: "pc", name: "Asamblează un calculator", subject: "TIC", is_cncv: true, media_type: null, size_label: null, preview_url: null },
  { id: "monument", name: "Tropaeum Traiani", subject: "Istorie", is_cncv: true, media_type: null, size_label: null, preview_url: null },
  { id: "other", name: "Roma", subject: "Istorie", is_cncv: false, media_type: null, size_label: null, preview_url: null },
];

function openPicker(fail = false, cap = 60) {
  mocks.from.mockImplementation(() => {
    let rows = [...materials];
    let start = 0, end = 59;
    const q = {
      select: () => q, order: () => q,
      range: (a: number, b: number) => { start = a; end = b; mocks.range(a, b); return q; },
      eq: (column: keyof VrMaterial, value: unknown) => {
        mocks.eq(column, value); rows = rows.filter((row) => row[column] === value); return q;
      },
      ilike: (_column: string, value: string) => { rows = rows.filter((row) => row.name.includes(value.slice(1, -1))); return q; },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({
        data: fail ? null : rows.slice(start, Math.min(end + 1, start + cap)),
        count: rows.length, error: fail ? new Error("load failed") : null,
      }).then(resolve),
    };
    return q;
  });
  function Picker() {
    const [selected, setSelected] = useState<VrMaterial[]>([]);
    return <VrMaterialPicker selected={selected} onChange={setSelected} />;
  }
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter><Picker /></MemoryRouter>
  </QueryClientProvider>);
}

describe("materiale Smart Lab CNCV", () => {
  it("CNCV include ambele discipline și exclude resursele externe", async () => {
    openPicker();
    fireEvent.click(screen.getByRole("button", { name: "CNCV" }));
    await screen.findByRole("button", { name: "CNCV Tropaeum Traiani Istorie" });
    expect(screen.getByRole("button", { name: "CNCV Asamblează un calculator TIC" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Roma Istorie" })).not.toBeInTheDocument();
    expect(mocks.eq).toHaveBeenCalledWith("is_cncv", true);
  });
  it("filtrează separat TIC și Istorie, păstrând selecția la schimbarea categoriei", async () => {
    openPicker();
    fireEvent.click(screen.getByRole("button", { name: "TIC" }));
    fireEvent.click(await screen.findByRole("button", { name: "CNCV Asamblează un calculator TIC" }));
    fireEvent.click(screen.getByRole("button", { name: "Istorie" }));
    await screen.findByRole("button", { name: "CNCV Tropaeum Traiani Istorie" });
    expect(screen.queryByRole("button", { name: "CNCV Asamblează un calculator TIC" })).not.toBeInTheDocument();
    expect(screen.getByText("Asamblează un calculator ×")).toBeInTheDocument();
    expect(mocks.eq).toHaveBeenCalledWith("subject", "TIC");
    expect(mocks.eq).toHaveBeenCalledWith("subject", "Istorie");
  });
  it("continuă citirea când serverul întoarce mai puține rânduri decât pagina cerută", async () => {
    openPicker(false, 1);
    await screen.findByRole("button", { name: "Roma Istorie" });
    await waitFor(() => expect(mocks.range).toHaveBeenCalledWith(2, 59));
    expect(screen.getByRole("button", { name: "CNCV Asamblează un calculator TIC" })).toBeInTheDocument();
  });
  it("arată eroarea de încărcare în loc să afirme că nu există materiale", async () => {
    openPicker(true);
    await screen.findByRole("alert");
    expect(screen.queryByText("Niciun material găsit.")).not.toBeInTheDocument();
  });
});
