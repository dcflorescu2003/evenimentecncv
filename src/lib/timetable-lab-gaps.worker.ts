import { reduceTeacherGaps } from "./timetable-lab-gaps";
import type { GenerationResult, GeneratorInput } from "./timetable-lab-generator";

self.onmessage = (event: MessageEvent<{ input: GeneratorInput; result: GenerationResult; priority: string[] }>) => {
  try {
    const { input, result, priority } = event.data;
    self.postMessage({ type: "result", reduction: reduceTeacherGaps(input, result, { priority }) });
  } catch { self.postMessage({ type: "error" }); }
};
