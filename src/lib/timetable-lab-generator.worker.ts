import { generateTimetable, type GeneratorInput } from "./timetable-lab-generator";
self.onmessage = (event: MessageEvent<GeneratorInput>) => {
  try {
    let last = 0;
    const result = generateTimetable(event.data, (placed, total) => {
      if (Date.now() - last > 200) { self.postMessage({ type: "progress", placed, total }); last = Date.now(); }
    });
    self.postMessage({ type: "result", result });
  } catch { self.postMessage({ type: "error", message: "Calculul nu a putut fi încheiat. Verifică datele și încearcă din nou." }); }
};