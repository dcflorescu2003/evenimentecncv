import { describe, expect, it } from "vitest";
import { applySubjectAlias } from "@/lib/schedule-aliases";

describe("denumirea TIC", () => {
  it("înlocuiește Ti cu TIC indiferent de majuscule", () => {
    for (const name of ["Ti", "TI", "ti", "TIC"]) {
      expect(applySubjectAlias(name)).toBe("TIC");
    }
  });
  it("păstrează restul denumirilor compuse", () => {
    expect(applySubjectAlias("Ti Inf")).toBe("TIC Inf");
    expect(applySubjectAlias("Ti / Informatică")).toBe("TIC / Informatică");
    expect(applySubjectAlias("Et/TI")).toBe("Etică / TIC");
  });
  it("nu schimbă fragmente din alte discipline", () => {
    expect(applySubjectAlias("Informatică")).toBe("Informatică");
    expect(applySubjectAlias("Matematică")).toBe("Matematică");
    expect(applySubjectAlias("Științe socio umane")).toBe("Științe socio umane");
  });
});