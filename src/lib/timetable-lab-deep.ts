// Generare aprofundată: mai multe porniri diferite, fiecare urmată de reducerea ferestrelor,
// apoi păstrarea celei mai bune și încă o trecere peste ea.
import { bundlesFor, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { subjectDistribution, teacherDailyLoads } from "./timetable-lab-quality";

export const DEEP_GENERATE_MS = 25000;
export const DEEP_REDUCE_MS = 12000;
export const DEEP_POLISH_MS = 30000;

export interface VariantRequest {
  input: GeneratorInput; seed: number; generateMs: number; reduceMs: number;
  /** când există, nu se mai generează: doar se reduc ferestrele acestei variante */
  start?: GenerationResult;
}
export interface VariantMetrics {
  invalid: number; missing: number; normBreaks: number; classGaps: number; teacherGaps: number; cost: number;
}
export interface DeepProgress { finished: number; total: number; polishing: boolean; best: (VariantMetrics & { placed: number; hours: number }) | null }
export interface DeepWorker {
  postMessage(message: VariantRequest): void; terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null; onerror: ((event: ErrorEvent) => void) | null;
}

/** A second class in the sport hall, per hour. */
function sharedSport(input: GeneratorInput, result: GenerationResult): number {
  const sport = new Set(input.rooms.filter(r => r.room_type === "sport").map(r => r.id));
  const classOf = new Map(input.allocations.map(a => [a.id, a.draft_class_id]));
  const slots = new Map<string, Set<string>>();
  for (const e of result.entries) if (sport.has(e.room_id)) {
    const k = `${e.room_id}|${e.day}|${e.period}`;
    slots.set(k, (slots.get(k) ?? new Set()).add(classOf.get(e.allocation_id)!));
  }
  return [...slots.values()].reduce((n, classes) => n + classes.size - 1, 0);
}

export function variantMetrics(input: GeneratorInput, result: GenerationResult): VariantMetrics {
  const distribution = subjectDistribution(input, result.entries);
  // Each physical activity counts once, even when a coupling has several class rows.
  const costs = new Map(bundlesFor(input).flatMap(b => b.activities.map(a => [a.rows[0].id, a.costs] as const)));
  const roomCost = result.entries.reduce((n, e) => n + (costs.get(e.allocation_id)?.get(e.room_id) ?? 0), 0);
  return {
    invalid: result.issues.length ? 1 : 0,
    missing: result.total - result.placed,
    normBreaks: teacherDailyLoads(input, result.entries).filter(t => t.hours.some(h => h < 2 || h > 6)).length,
    classGaps: result.classGaps,
    teacherGaps: result.teacherGaps,
    cost: result.teacherGaps * 3 + distribution.excess * 2 + distribution.separated + distribution.fallback * 0.5 + sharedSport(input, result) + roomCost * 0.02,
  };
}

/** Negative when `a` is better. Rules come first; preferences only decide between equal rule results. */
export function compareVariants(a: VariantMetrics, b: VariantMetrics): number {
  return a.invalid - b.invalid || a.missing - b.missing || a.normBreaks - b.normBreaks || a.classGaps - b.classGaps || a.cost - b.cost;
}

/** Leaves one processor core for the interface. */
export function deepPlan(cores = 2) {
  const concurrency = Math.max(1, Math.min(3, cores - 1));
  return { concurrency, variants: concurrency === 1 ? 5 : 8 };
}

export function startDeepGeneration(input: GeneratorInput, options: {
  variants: number; concurrency: number; spawn: () => DeepWorker;
  onProgress: (progress: DeepProgress) => void;
  onDone: (result: GenerationResult | null, variants: number) => void;
}) {
  let next = 0, finished = 0, succeeded = 0, stopped = false;
  let best: { result: GenerationResult; metrics: VariantMetrics } | null = null;
  const active = new Set<DeepWorker>();

  const report = (polishing = false) => options.onProgress({ finished, total: options.variants, polishing,
    best: best ? { ...best.metrics, placed: best.result.placed, hours: best.result.total } : null });
  const stop = () => {
    stopped = true;
    active.forEach(w => w.terminate()); active.clear();
    return { result: best?.result ?? null, variants: succeeded };
  };
  const done = () => { const end = stop(); options.onDone(end.result, end.variants); };

  const run = (request: VariantRequest, after: (result: GenerationResult | null) => void) => {
    const worker = options.spawn();
    active.add(worker);
    const end = (result: GenerationResult | null) => {
      if (stopped || !active.delete(worker)) return;
      worker.terminate();
      if (result) {
        const metrics = variantMetrics(input, result);
        if (!best || compareVariants(metrics, best.metrics) < 0) best = { result, metrics };
      }
      after(result);
    };
    worker.onmessage = e => end(e.data?.type === "result" ? e.data.result : null);
    worker.onerror = () => end(null);
    worker.postMessage(request);
  };

  /** One longer pass over the winner. */
  const polish = () => {
    if (!best || best.metrics.invalid || !best.metrics.teacherGaps) return done();
    report(true);
    run({ input, seed: options.variants, generateMs: 0, reduceMs: DEEP_POLISH_MS, start: best.result }, done);
  };
  const launch = () => {
    if (next >= options.variants) return;
    run({ input, seed: next++, generateMs: DEEP_GENERATE_MS, reduceMs: DEEP_REDUCE_MS }, result => {
      finished++; if (result) succeeded++;
      report();
      if (next < options.variants) launch();
      else if (!active.size) polish();
    });
  };

  report();
  for (let i = 0; i < Math.min(options.concurrency, options.variants); i++) launch();
  return { stop };
}
