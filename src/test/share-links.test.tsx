import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { eventShareUrl, clubShareUrl, volunteerShareUrl, feedbackShareUrl } from "@/lib/redirect";
import { ShareEventButton } from "@/components/ShareEventButton";

vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Public share links", () => {
  it.each([
    "http://localhost:8080",
    "http://localhost",
    "capacitor://localhost",
    "http://127.0.0.1:8080",
    "https://id-preview--example.lovable.app",
    "https://evenimentecncv.lovable.app",
    "https://evenimentecncv.online",
  ])("always uses the official public domain from %s", (origin) => {
    vi.stubGlobal("window", { location: { origin } });
    expect(feedbackShareUrl("form-id")).toBe("https://evenimentecncv.online/f/form-id");
    expect(eventShareUrl("event-id")).toBe("https://evenimentecncv.online/e/event-id");
    expect(clubShareUrl("club-id")).toBe("https://evenimentecncv.online/c/club-id");
    expect(volunteerShareUrl("project-id")).toBe("https://evenimentecncv.online/v/project-id");
  });

  it.each([
    ["feedback", "f"], ["event", "e"], ["club", "c"], ["volunteer", "v"],
  ] as const)("copies a public %s link", async (kind, path) => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<ShareEventButton eventId="item-id" kind={kind} />);
    fireEvent.click(screen.getByRole("button", { name: "Copiază link" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`https://evenimentecncv.online/${path}/item-id`));
  });

  it("offers the same public feedback link when clipboard access fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("Clipboard denied"));
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const prompt = vi.spyOn(window, "prompt").mockReturnValue(null);
    render(<ShareEventButton eventId="form-id" kind="feedback" />);
    fireEvent.click(screen.getByRole("button", { name: "Copiază link" }));
    await waitFor(() => expect(prompt).toHaveBeenCalledWith("Copiază linkul chestionarului:", "https://evenimentecncv.online/f/form-id"));
  });
});