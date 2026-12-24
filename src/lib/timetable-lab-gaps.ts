import { bundlesFor, gapsFor, validateGeneration, type Bundle, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { applySubjectAlias } from "./schedule-aliases";
import { dailySubjectPenalty, fullNormDailyRule } from "./timetable-lab-quality";

export interface TeacherGapChange { id: string; name: string; before: number; after: number }
export interface GapReduction {
  /** null when nothing better was found. */
  result: GenerationResult | null;
  before: number; after: number; moved: number;
  teachers: TeacherGapChange[];
}
export interface GapOptions { priority?: string[]; budgetMs?: number; maxSteps?: number; seed?: number }

const GAPS = Array.from({ length: 4096 }, (_, mask) => {
  if (!mask) return 0;
  let first = -1, last = 0, n = 0;
  for (let p = 0; p < 12; p++) if (mask & (1 << p)) { if (first < 0) first = p; last = p; n++; }
  return last - first + 1 - n;
});
const SIZE = Array.from({ length: 4096 }, (_, mask) => { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n; });

const PRIORITY = 6;        // one gap of a priority teacher weighs as much as this many
const SUBJECT = 0.06;      // keeps the daily spread of disciplines from getting worse for free
const SPORT_SHARED = 1.5;  // second class in the sport hall
const ROOM = 0.02;         // room preference

interface Unit { b: Bundle; occurrence: number; slot: number; rooms: string[]; teachers: number[]; classes: number[]; subjects: number[] }

/**
 * Local search over a finished proposal that only ever visits valid timetables:
 * no overlaps, no new class gaps, no extra teaching days, same placed hours.
 * A lesson moves alone or together with everything it collides with (swap between two hours).
 */
export function reduceTeacherGaps(input: GeneratorInput, result: GenerationResult, options: GapOptions = {}): GapReduction {
  const budgetMs = options.budgetMs ?? 20000, maxSteps = options.maxSteps ?? 8_000_000;
  const start = Date.now();
  const before = gapsFor(input, result.entries, "teacher");
  const nothing: GapReduction = { result: null, before, after: before, moved: 0, teachers: [] };
  if (validateGeneration(input, result.entries, result.complete).length) return nothing;

  const tIndex = new Map(input.teachers.map((t, i) => [t.id, i])), cIndex = new Map(input.classes.map((c, i) => [c.id, i]));
  const rIndex = new Map(input.rooms.map((r, i) => [r.id, i]));
  const sport = input.rooms.map(r => r.room_type === "sport");
  const capacity = input.rooms.map(r => r.room_type === "sport" ? r.max_simultaneous_classes : 1);
  const priority = new Set(options.priority ?? []);
  const weight = input.teachers.map(t => priority.has(t.id) ? PRIORITY : 1);
  const fullNorm = input.teachers.map(fullNormDailyRule);

  const subjectIds = new Map<string, number>(), weekly: number[] = [];
  const entryAt = new Map(result.entries.map(e => [`${e.allocation_id}|${e.occurrence}`, e]));
  const units: Unit[] = [];
  for (const b of bundlesFor(input)) {
    const own = new Set<number>();
    for (const a of b.rows) {
      const key = `${a.draft_class_id}|${applySubjectAlias(a.subject.trim()).toLocaleLowerCase("ro")}`;
      if (!subjectIds.has(key)) { subjectIds.set(key, subjectIds.size); weekly.push(0); }
      own.add(subjectIds.get(key)!);
    }
    for (const id of own) weekly[id] += b.hours;
    for (let occurrence = 0; occurrence < b.hours; occurrence++) {
      const first = entryAt.get(`${b.rows[0].id}|${occurrence}`); if (!first) continue;
      units.push({ b, occurrence, slot: (first.day - 1) * 12 + first.period - 1,
        rooms: b.activities.map(a => entryAt.get(`${a.rows[0].id}|${occurrence}`)!.room_id),
        teachers: b.teachers.map(id => tIndex.get(id)!), classes: b.classes.map(id => cIndex.get(id)!), subjects: [...own] });
    }
  }
  if (!units.length) return nothing;
  const subjectTable = weekly.map(hours => Float64Array.from({ length: 4096 }, (_, mask) =>
    dailySubjectPenalty(hours, Array.from({ length: 12 }, (_, p) => p + 1).filter(p => mask & (1 << (p - 1)))).penalty * SUBJECT));

  const atTeacher: (Unit | null)[] = Array(tIndex.size * 60).fill(null), atClass: (Unit | null)[] = Array(cIndex.size * 60).fill(null);
  const load = new Int16Array(rIndex.size * 60), sCount = new Int16Array(subjectIds.size * 60);
  const tMask = new Int16Array(tIndex.size * 5), cMask = new Int16Array(cIndex.size * 5), sMask = new Int16Array(subjectIds.size * 5);

  const roomWeight = (u: Unit, i: number, r: number) => sport[r] ? u.b.activities[i].weight : 1;
  const set = (u: Unit, on: boolean) => {
    const slot = u.slot, day = Math.floor(slot / 12), bit = 1 << (slot % 12);
    for (const t of u.teachers) { atTeacher[t * 60 + slot] = on ? u : null; if (on) tMask[t * 5 + day] |= bit; else tMask[t * 5 + day] &= ~bit; }
    for (const c of u.classes) { atClass[c * 60 + slot] = on ? u : null; if (on) cMask[c * 5 + day] |= bit; else cMask[c * 5 + day] &= ~bit; }
    for (const s of u.subjects) {
      sCount[s * 60 + slot] += on ? 1 : -1;
      if (sCount[s * 60 + slot]) sMask[s * 5 + day] |= bit; else sMask[s * 5 + day] &= ~bit;
    }
    u.rooms.forEach((id, i) => { const r = rIndex.get(id)!; load[r * 60 + slot] += (on ? 1 : -1) * roomWeight(u, i, r); });
  };
  units.forEach(u => set(u, true));

  const days = (t: number) => { let n = 0; for (let d = 0; d < 5; d++) if (tMask[t * 5 + d]) n++; return n; };
  const classGaps = (c: number) => { let n = 0; for (let d = 0; d < 5; d++) n += GAPS[cMask[c * 5 + d]]; return n; };
  const normViolations = (t: number) => {
    if (!fullNorm[t]) return 0;
    let n = 0;
    for (let d = 0; d < 5; d++) { const h = SIZE[tMask[t * 5 + d]]; n += Math.max(0, 2 - h) + Math.max(0, h - 6); }
    return n;
  };
  // Limits come from the starting proposal: the search may never be worse than it on these.
  const dayLimit = input.teachers.map((t, i) => fullNorm[i] ? 5 : Math.min(t.max_days ?? 5, Math.max(1, days(i))));
  const classLimit = input.classes.map((_, c) => classGaps(c));
  const normLimit = input.teachers.map((_, t) => normViolations(t));

  /** Cost of everything the listed units can influence at the two slots they touch. */
  const cost = (moving: Unit[], slots: number[]) => {
    let n = 0;
    const dayList = [...new Set(slots.map(s => Math.floor(s / 12)))];
    const teachers = new Set<number>(), subjects = new Set<number>(), rooms = new Set<number>();
    for (const u of moving) { u.teachers.forEach(t => teachers.add(t)); u.subjects.forEach(s => subjects.add(s)); }
    for (const t of teachers) for (const d of dayList) n += GAPS[tMask[t * 5 + d]] * weight[t];
    for (const s of subjects) for (const d of dayList) n += subjectTable[s][sMask[s * 5 + d]];
    for (const u of moving) u.rooms.forEach((id, i) => { n += (u.b.activities[i].costs.get(id) ?? 0) * ROOM; if (sport[rIndex.get(id)!]) rooms.add(rIndex.get(id)!); });
    for (const r of rooms) for (const s of slots) n += Math.max(0, load[r * 60 + s] - 1) * SPORT_SHARED;
    return n;
  };

  const roomsAt = (u: Unit, slot: number): string[] | null => {
    const chosen: string[] = [];
    for (let i = 0; i < u.b.activities.length; i++) {
      const a = u.b.activities[i];
      let best: string | null = null, bestScore = Infinity;
      for (const id of a.rooms) {
        const r = rIndex.get(id)!, w = roomWeight(u, i, r);
        let used = load[r * 60 + slot];
        for (let j = 0; j < i; j++) if (chosen[j] === id) used += roomWeight(u, j, r);
        if (used + w > capacity[r]) continue;
        const score = (a.costs.get(id) ?? 0) + used * 30 + (id === u.rooms[i] ? -0.5 : 0);
        if (score < bestScore) { bestScore = score; best = id; }
      }
      if (best == null) return null;
      chosen.push(best);
    }
    return chosen;
  };

  let seed = 424243 + (options.seed ?? 0) * 15485863;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];

  /** Lessons connected to `first` through a shared teacher or class between its hour and `to`. */
  const chain = (first: Unit, to: number): Unit[] | null => {
    const from = first.slot, found = [first];
    for (let i = 0; i < found.length; i++) {
      const u = found[i], other = u.slot === from ? to : from;
      if (!u.b.slots.includes(other)) return null;
      for (const t of u.teachers) { const o = atTeacher[t * 60 + other]; if (o && !found.includes(o)) found.push(o); }
      for (const c of u.classes) { const o = atClass[c * 60 + other]; if (o && !found.includes(o)) found.push(o); }
      if (found.length > 14) return null;
    }
    return found;
  };

  const score = () => {
    let n = 0;
    for (let t = 0; t < tIndex.size; t++) for (let d = 0; d < 5; d++) n += GAPS[tMask[t * 5 + d]] * weight[t];
    for (let s = 0; s < subjectIds.size; s++) for (let d = 0; d < 5; d++) n += subjectTable[s][sMask[s * 5 + d]];
    for (let r = 0; r < rIndex.size; r++) if (sport[r]) for (let s = 0; s < 60; s++) n += Math.max(0, load[r * 60 + s] - 1) * SPORT_SHARED;
    for (const u of units) u.rooms.forEach((id, i) => { n += (u.b.activities[i].costs.get(id) ?? 0) * ROOM; });
    return n;
  };
  const weightedGaps = () => {
    let n = 0;
    for (let t = 0; t < tIndex.size; t++) for (let d = 0; d < 5; d++) n += GAPS[tMask[t * 5 + d]] * weight[t];
    return n;
  };

  const initialWeighted = weightedGaps();
  let current = score(), best = current, bestState = units.map(u => ({ slot: u.slot, rooms: u.rooms }));
  const HOT = 1.6, COLD = 0.08;
  let temperature = HOT;
  const gappy = () => units.filter(u => u.teachers.some(t => GAPS[tMask[t * 5 + Math.floor(u.slot / 12)]] > 0));
  let focus = gappy();

  for (let step = 0; step < maxSteps; step++) {
    if (step % 1024 === 0) {
      const elapsed = Date.now() - start;
      if (elapsed >= budgetMs) break;
      // Several cooling rounds: each one restarts from the best timetable found so far.
      const round = Math.max(step / maxSteps, elapsed / budgetMs) * 4;
      temperature = HOT * Math.pow(COLD / HOT, round % 1);
      focus = gappy();
      if (!weightedGaps()) break;
    }
    const lead = focus.length && random() < 0.6 ? pick(focus) : pick(units);
    let to = pick(lead.b.slots);
    if (random() < 0.5) {
      // Aim next to another lesson of the same teacher, which is how a gap closes.
      const t = pick(lead.teachers), d = Math.floor(random() * 5), mask = tMask[t * 5 + d];
      if (mask) {
        const near = ((mask << 1) | (mask >> 1)) & ~mask & 4095;
        const options = lead.b.slots.filter(s => Math.floor(s / 12) === d && near & (1 << (s % 12)));
        if (options.length) to = pick(options);
      }
    }
    const from = lead.slot;
    if (to === from) continue;
    const moving = chain(lead, to);
    if (!moving) continue;
    const slots = [from, to];
    const previous = moving.map(u => ({ slot: u.slot, rooms: u.rooms }));
    const costBefore = cost(moving, slots);
    moving.forEach(u => set(u, false));
    let placed = 0;
    for (; placed < moving.length; placed++) {
      const u = moving[placed], slot = previous[placed].slot === from ? to : from;
      const rooms = roomsAt(u, slot);
      if (!rooms) break;
      u.slot = slot; u.rooms = rooms; set(u, true);
    }
    let ok = placed === moving.length;
    if (ok) ok = moving.every(u => u.teachers.every(t => days(t) <= dayLimit[t] && normViolations(t) <= normLimit[t])
      && u.classes.every(c => classGaps(c) <= classLimit[c]));
    const delta = ok ? cost(moving, slots) - costBefore : 0;
    if (ok && (delta <= 0 || random() < Math.exp(-delta / temperature))) {
      current += delta;
      if (current < best - 1e-6) { best = current; bestState = units.map(u => ({ slot: u.slot, rooms: u.rooms })); }
    } else {
      for (let i = 0; i < placed; i++) set(moving[i], false);
      moving.forEach((u, i) => { u.slot = previous[i].slot; u.rooms = previous[i].rooms; set(u, true); });
    }
    if (step % 1024 === 1023 && current > best + 12) {
      units.forEach(u => set(u, false));
      units.forEach((u, i) => { u.slot = bestState[i].slot; u.rooms = bestState[i].rooms; set(u, true); });
      current = best;
    }
  }

  units.forEach(u => set(u, false));
  units.forEach((u, i) => { u.slot = bestState[i].slot; u.rooms = bestState[i].rooms; set(u, true); });
  if (weightedGaps() >= initialWeighted) return nothing;

  const next = new Map<string, { day: number; period: number; room_id: string }>();
  for (const u of units) u.b.activities.forEach((a, i) => a.rows.forEach(r => next.set(`${r.id}|${u.occurrence}`, { day: Math.floor(u.slot / 12) + 1, period: u.slot % 12 + 1, room_id: u.rooms[i] })));
  const entries = result.entries.map(e => ({ ...e, ...next.get(`${e.allocation_id}|${e.occurrence}`) }));
  // Independent replay of every hard rule before anything is offered.
  if (validateGeneration(input, entries, result.complete).length) return nothing;
  const moved = units.filter(u => { const old = entryAt.get(`${u.b.rows[0].id}|${u.occurrence}`)!; return (old.day - 1) * 12 + old.period - 1 !== u.slot; }).length;
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const gapsOf = (list: GenerationResult["entries"], id: string) => gapsFor(input, list.filter(e => byId.get(e.allocation_id)!.draft_teacher_id === id), "teacher");
  const teachers = input.teachers.map(t => ({ id: t.id, name: t.name, before: gapsOf(result.entries, t.id), after: gapsOf(entries, t.id) }))
    .filter(t => t.before !== t.after).sort((a, b) => (b.before - b.after) - (a.before - a.after) || a.name.localeCompare(b.name, "ro"));
  const after = gapsFor(input, entries, "teacher");
  return { result: { ...result, entries, teacherGaps: after, classGaps: gapsFor(input, entries, "class") }, before, after, moved, teachers };
}
