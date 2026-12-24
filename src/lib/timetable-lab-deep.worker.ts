import { generateTimetable } from "./timetable-lab-generator";
import { reduceTeacherGaps } from "./timetable-lab-gaps";
import type { VariantRequest } from "./timetable-lab-deep";

self.onmessage = (event: MessageEvent<VariantRequest>) => {
  try {
    const { input, seed, generateMs, reduceMs, start } = event.data;
    let result = start ?? generateTimetable(input, undefined, generateMs, seed);
    if (!result.issues.length && result.entries.length) result = reduceTeacherGaps(input, result, { budgetMs: reduceMs, seed }).result ?? result;
    self.postMessage({ type: "result", result });
  } catch { self.postMessage({ type: "error" }); }
};
