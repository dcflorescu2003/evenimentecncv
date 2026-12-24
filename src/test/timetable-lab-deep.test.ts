import { describe, expect, it } from "vitest";
import { compareVariants, startDeepGeneration, variantMetrics, type DeepWorker, type VariantRequest } from "@/lib/timetable-lab-deep";
import { buildSetupProfile, restoreNames } from "@/lib/timetable-lab-analysis";
import type { GenerationResult, GeneratorInput } from "@/lib/timetable-lab-generator";

const input: GeneratorInput = {
  options: { morningEnd: 7, afternoonStart: 4 }, roomRules: [],
  rooms: [{ id: "r", name: "Sala 1", room_type: "standard", capacity: 35, max_simultaneous_classes: 1, allows_floating: true, use_in_timetable: true }],
  classes: [{ id: "c", class_id: "c", name: "IX A", shift: 1, is_floating: false, base_room_id: "r", student_count: 30 }],
  teachers: [{ id: "t", name: "Popescu Ion", weekly_hours: 2, max_days: null, available_days: [1, 2], first_period: 1, last_period: 7 }],
  allocations: [{ id: "a", draft_class_id: "c", draft_teacher_id: "t", subject: "Matematică", weekly_hours: 2, is_group: false, link_id: null, teacher_state: "confirmed", origin: "manual" }],
};
const variant = (patch: Partial<GenerationResult>): GenerationResult => ({
  version: 1, entries: [], total: 2, placed: 2, complete: true, unplaced: [], issues: [], teacherGaps: 0, classGaps: 0, elapsedMs: 0, ...patch,
});

function fakeWorkers() {
  const sent: { worker: DeepWorker; request: VariantRequest; terminated: boolean }[] = [];
  const spawn = () => {
    const record = { terminated: false } as (typeof sent)[number];
    record.worker = { onmessage: null, onerror: null, terminate: () => { record.terminated = true; },
      postMessage: request => { record.request = request; sent.push(record); } };
    return record.worker;
  };
  const answer = (i: number, result: GenerationResult) => sent[i].worker.onmessage!({ data: { type: "result", result } } as MessageEvent);
  return { sent, spawn, answer };
}
const start = (variants: number, concurrency: number) => {
  const workers = fakeWorkers();
  const done: { result: GenerationResult | null; variants: number }[] = [];
  const session = startDeepGeneration(input, { variants, concurrency, spawn: workers.spawn, onProgress: () => {}, onDone: (result, n) => done.push({ result, variants: n }) });
  return { ...workers, done, session };
};

describe("Generare aprofundată", () => {
  it("regulile trec înaintea ferestrelor: toate orele așezate bat mai puține ferestre", () => {
    const full = variantMetrics(input, variant({ teacherGaps: 20 }));
    const partial = variantMetrics(input, variant({ placed: 1, complete: false, teacherGaps: 0 }));
    expect(compareVariants(full, partial)).toBeLessThan(0);
    expect(compareVariants(full, variantMetrics(input, variant({ classGaps: 1 })))).toBeLessThan(0);
  });

  it("păstrează cea mai bună variantă și mai face o trecere peste ea", () => {
    const run = start(3, 2);
    expect(run.sent.map(s => s.request.seed)).toEqual([0, 1]);
    run.answer(0, variant({ teacherGaps: 9 }));
    run.answer(1, variant({ teacherGaps: 4 }));
    run.answer(2, variant({ teacherGaps: 7 }));
    expect(run.sent[3].request.start?.teacherGaps).toBe(4);
    expect(run.done).toHaveLength(0);
    run.answer(3, variant({ teacherGaps: 2 }));
    expect(run.done).toEqual([{ result: expect.objectContaining({ teacherGaps: 2 }), variants: 3 }]);
  });

  it("oprirea păstrează cea mai bună variantă terminată și închide restul", () => {
    const run = start(4, 2);
    run.answer(0, variant({ teacherGaps: 6 }));
    expect(run.session.stop()).toEqual({ result: expect.objectContaining({ teacherGaps: 6 }), variants: 1 });
    expect(run.sent.every(s => s.terminated)).toBe(true);
  });

  it("o variantă care eșuează nu oprește celelalte", () => {
    const run = start(2, 1);
    run.sent[0].worker.onerror!({} as ErrorEvent);
    run.answer(1, variant({}));
    expect(run.done).toEqual([{ result: expect.objectContaining({ placed: 2 }), variants: 1 }]);
  });
});

describe("Analiza AI", () => {
  it("nu trimite numele profesorilor și le pune la loc în răspuns", () => {
    const { payload, names } = buildSetupProfile(input, input.options);
    expect(JSON.stringify(payload)).not.toContain("Popescu");
    const restored = restoreNames({ summary: "[P1] are puține zile.", questions: ["Poate [P1] veni miercuri?"],
      risks: [{ severity: "low", title: "[P1]", explanation: "x", action: "y", tab: "profesori" }] }, names);
    expect(restored.summary).toBe("Popescu Ion are puține zile.");
    expect(restored.questions[0]).toBe("Poate Popescu Ion veni miercuri?");
    expect(restored.risks[0].title).toBe("Popescu Ion");
  });
});
