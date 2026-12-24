import type { Bundle, GeneratorInput } from "./timetable-lab-generator";
import { suggestedTeachingDays } from "./timetable-lab";
import { applySubjectAlias } from "./schedule-aliases";
import { dailySubjectPenalty, fullNormDailyRule } from "./timetable-lab-quality";

/** One weekly hour of a bundle. `slot` is null while it has no place. */
export interface Lesson { b: Bundle; slot: number | null; rooms: string[] }

/** Span minus occupied periods for every possible day (12-bit mask). */
const GAPS = Array.from({ length: 4096 }, (_, mask) => {
  if (!mask) return 0;
  let first = -1, last = 0, n = 0;
  for (let p = 0; p < 12; p++) if (mask & (1 << p)) { if (first < 0) first = p; last = p; n++; }
  return last - first + 1 - n;
});
const SIZE = Array.from({ length: 4096 }, (_, mask) => { let n = 0; for (let m = mask; m; m &= m - 1) n++; return n; });

const HARD = 100;        // overlap of teacher, class or room; explicit day limit
const CLASS_GAP = 80;    // a class may never have a free hour between lessons
const TEACHER_GAP = 12;
const TEACHER_DAY = 6;
const SUBJECT = 0.5;     // multiplies dailySubjectPenalty
const ROOM = 0.5;        // multiplies the room preference cost
const SPORT_SHARED = 18; // a second class in the sport hall is allowed, but avoided
const BALANCE = 1.5;    // light preference for evenly loaded class days

/**
 * Simulated annealing over a finished placement. Teacher, class, room and day limits and
 * class gaps are violations to remove; teacher gaps and daily distribution are preferences.
 * Whatever still breaks a rule at the end is left unplaced, so the output is always clean.
 */
export function compactSchedule(input: GeneratorInput, bundles: Bundle[], lessons: Lesson[], budgetMs: number, phase?: () => void, variant = 0): Lesson[] {
  const start = Date.now();
  let seed = 7654321 + variant * 104729;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const pick = (n: number) => Math.floor(random() * n);

  const tIndex = new Map(input.teachers.map((t, i) => [t.id, i]));
  const cIndex = new Map(input.classes.map((c, i) => [c.id, i]));
  const rIndex = new Map(input.rooms.map((r, i) => [r.id, i]));
  const sport = input.rooms.map(r => r.room_type === "sport");
  const capacity = input.rooms.map(r => r.room_type === "sport" ? r.max_simultaneous_classes : 1);
  const maxDays = input.teachers.map(t => t.max_days ?? 5);
  const wanted = input.teachers.map(t => suggestedTeachingDays(t.weekly_hours).max);
  const fullNorm = input.teachers.map(fullNormDailyRule);
  const dailyViolation = (t: number, mask: number) => fullNorm[t] ? Math.max(0, 2 - SIZE[mask]) + Math.max(0, SIZE[mask] - 6) : 0;

  // Subject distribution: one counter per class and subject.
  const subjectIds = new Map<string, number>(), weekly: number[] = [];
  const shapes = new Map<Bundle, { t: number[]; c: number[]; s: number[] }>();
  for (const b of bundles) {
    const own = new Map<number, number>();
    for (const a of b.rows) {
      const key = `${a.draft_class_id}|${applySubjectAlias(a.subject.trim()).toLocaleLowerCase("ro")}`;
      if (!subjectIds.has(key)) { subjectIds.set(key, subjectIds.size); weekly.push(0); }
      own.set(subjectIds.get(key)!, b.hours);
    }
    for (const [id, hours] of own) weekly[id] += hours;
    shapes.set(b, { t: b.teachers.map(id => tIndex.get(id)!), c: b.classes.map(id => cIndex.get(id)!), s: [...own.keys()] });
  }
  const tables = new Map<number, Float64Array>();
  const subjectTable = weekly.map(hours => {
    let table = tables.get(hours);
    if (!table) {
      table = new Float64Array(4096);
      for (let mask = 1; mask < 4096; mask++) table[mask] = dailySubjectPenalty(hours, Array.from({ length: 12 }, (_, p) => p + 1).filter(p => mask & (1 << (p - 1)))).penalty * SUBJECT;
      tables.set(hours, table);
    }
    return table;
  });

  const tCount = new Int16Array(tIndex.size * 60), cCount = new Int16Array(cIndex.size * 60);
  const sCount = new Int16Array(subjectIds.size * 60), load = new Int16Array(rIndex.size * 60);
  const tMask = new Int16Array(tIndex.size * 5), cMask = new Int16Array(cIndex.size * 5), sMask = new Int16Array(subjectIds.size * 5);
  const tDays = new Int16Array(tIndex.size);
  const inClass: Lesson[][] = Array.from({ length: cIndex.size * 60 }, () => []);
  const meta = new Map(lessons.map(l => [l, shapes.get(l.b)!]));

  const dayCost = (t: number, days: number) => (fullNorm[t] ? 0 : days * TEACHER_DAY + Math.max(0, days - wanted[t]) * TEACHER_DAY * 2) + Math.max(0, days - maxDays[t]) * HARD;

  /** Adds (+1) or removes (-1) a placed lesson and returns the change in cost. */
  const toggle = (l: Lesson, sign: 1 | -1): number => {
    const slot = l.slot!, day = Math.floor(slot / 12), bit = 1 << (slot % 12), shape = meta.get(l)!;
    let delta = 0;
    for (const t of shape.t) {
      const k = t * 60 + slot, before = tCount[k], after = before + sign;
      tCount[k] = after;
      delta += (Math.max(0, after - 1) - Math.max(0, before - 1)) * HARD;
      if (!before || !after) {
        const m = t * 5 + day, old = tMask[m], next = old ^ bit;
        tMask[m] = next;
        delta += (GAPS[next] - GAPS[old]) * TEACHER_GAP;
        delta += (dailyViolation(t, next) - dailyViolation(t, old)) * HARD;
        if (!old || !next) { const days = tDays[t] + (next ? 1 : -1); delta += dayCost(t, days) - dayCost(t, tDays[t]); tDays[t] = days; }
      }
    }
    for (const c of shape.c) {
      const k = c * 60 + slot, before = cCount[k], after = before + sign;
      cCount[k] = after;
      delta += (Math.max(0, after - 1) - Math.max(0, before - 1)) * HARD;
      if (sign > 0) inClass[k].push(l); else inClass[k].splice(inClass[k].indexOf(l), 1);
      if (!before || !after) {
        const m = c * 5 + day, old = cMask[m], next = old ^ bit;
        cMask[m] = next;
        delta += (GAPS[next] - GAPS[old]) * CLASS_GAP + (SIZE[next] ** 2 - SIZE[old] ** 2) * BALANCE;
      }
    }
    for (const s of shape.s) {
      const k = s * 60 + slot, before = sCount[k], after = before + sign;
      sCount[k] = after;
      if (!before || !after) { const m = s * 5 + day, old = sMask[m], next = old ^ bit; sMask[m] = next; delta += subjectTable[s][next] - subjectTable[s][old]; }
    }
    for (let i = 0; i < l.rooms.length; i++) {
      const r = rIndex.get(l.rooms[i])!, k = r * 60 + slot, weight = sport[r] ? l.b.activities[i].weight : 1;
      const before = load[k], after = before + sign * weight;
      load[k] = after;
      delta += (Math.max(0, after - capacity[r]) - Math.max(0, before - capacity[r])) * HARD;
      if (sport[r]) delta += (Math.max(0, after - 1) - Math.max(0, before - 1)) * SPORT_SHARED;
      delta += sign * (l.b.activities[i].costs.get(l.rooms[i]) ?? 0) * ROOM;
    }
    return delta;
  };

  /** Cheapest room for every activity of the bundle at this slot; overflow is priced, not forbidden. */
  const roomsAt = (b: Bundle, slot: number): string[] => {
    const chosen: string[] = [];
    for (let i = 0; i < b.activities.length; i++) {
      const a = b.activities[i];
      let best = a.rooms[0], bestScore = Infinity;
      for (const id of a.rooms) {
        const r = rIndex.get(id)!, weight = sport[r] ? a.weight : 1;
        let used = load[r * 60 + slot];
        for (let j = 0; j < i; j++) if (chosen[j] === id) used += sport[r] ? b.activities[j].weight : 1;
        const score = Math.max(0, used + weight - capacity[r]) * 1000 + (a.costs.get(id) ?? 0) + used + random() * 0.5;
        if (score < bestScore) { bestScore = score; best = id; }
      }
      chosen.push(best);
    }
    return chosen;
  };

  // Lessons without a usable slot or room can never be placed.
  const movable = lessons.filter(l => l.b.slots.length && l.b.activities.every(a => a.rooms.length));
  let cost = 0;
  for (const l of movable) if (l.slot != null) cost += toggle(l, 1);
  for (const l of movable) if (l.slot == null) {
    l.slot = l.b.slots[pick(l.b.slots.length)]; l.rooms = roomsAt(l.b, l.slot); cost += toggle(l, 1);
  }

  const violated = (l: Lesson) => {
    const slot = l.slot!, day = Math.floor(slot / 12), shape = meta.get(l)!;
    return shape.t.some(t => tCount[t * 60 + slot] > 1 || tDays[t] > maxDays[t] || dailyViolation(t, tMask[t * 5 + day]) > 0)
      || shape.c.some(c => cCount[c * 60 + slot] > 1 || GAPS[cMask[c * 5 + day]] > 0)
      || l.rooms.some(id => { const r = rIndex.get(id)!; return load[r * 60 + slot] > capacity[r]; });
  };
  const violations = () => {
    let n = 0;
    for (let i = 0; i < tCount.length; i++) if (tCount[i] > 1) n += tCount[i] - 1;
    for (let i = 0; i < cCount.length; i++) if (cCount[i] > 1) n += cCount[i] - 1;
    for (let i = 0; i < load.length; i++) n += Math.max(0, load[i] - capacity[Math.floor(i / 60)]);
    for (let i = 0; i < cMask.length; i++) n += GAPS[cMask[i]];
    for (let t = 0; t < tDays.length; t++) n += Math.max(0, tDays[t] - maxDays[t]);
    for (let t = 0; t < tDays.length; t++) for (let day = 0; day < 5; day++) n += dailyViolation(t, tMask[t * 5 + day]);
    return n;
  };

  const move = (l: Lesson, slot: number, rooms?: string[]) => {
    let delta = toggle(l, -1);
    l.slot = slot; l.rooms = rooms ?? roomsAt(l.b, slot);
    return delta + toggle(l, 1);
  };

  // Temperature falls geometrically; reheating restarts the schedule while rules are still broken.
  const limit = Math.min(12_000_000, movable.length * 12_000);
  const HOT = 25, COLD = 0.4;
  let best: { slot: number; rooms: string[] }[] | null = null, bestScore = Infinity;
  const remember = () => {
    const score = violations() * 1e7 + cost;
    if (score < bestScore) { bestScore = score; best = movable.map(l => ({ slot: l.slot!, rooms: l.rooms })); }
  };
  let temperature = HOT, broken: Lesson[] = [], iteration = 0;
  while (movable.length && iteration < limit) {
    if (iteration % 2048 === 0) {
      if (Date.now() - start >= budgetMs * 0.8) break;
      const done = Math.max(iteration / limit, (Date.now() - start) / (budgetMs * 0.8));
      temperature = HOT * Math.pow(COLD / HOT, done);
      broken = movable.filter(violated);
      if (done > 0.5) remember();
    }
    iteration++;
    const l = broken.length && random() < 0.5 ? broken[pick(broken.length)] : movable[pick(movable.length)];
    const from = l.slot!, rooms = l.rooms, shape = meta.get(l)!;
    let target = l.b.slots[pick(l.b.slots.length)];
    if (random() < 0.5) {
      // Aim next to the existing lessons of one of the classes, where no gap can appear.
      const c = shape.c[pick(shape.c.length)], day = pick(5), mask = cMask[c * 5 + day];
      if (mask) {
        const near = ((mask << 1) | (mask >> 1) | ((mask << 1) & (mask >> 1))) & ~mask & 4095;
        const options = l.b.slots.filter(s => Math.floor(s / 12) === day && near & (1 << (s % 12)));
        if (options.length) target = options[pick(options.length)];
      }
    }
    if (target === from) continue;
    // Either move the lesson, or swap it with the lessons of its classes already in that slot.
    const others: Lesson[] = [];
    if (random() < 0.7) for (const c of shape.c) for (const o of inClass[c * 60 + target]) if (!others.includes(o)) others.push(o);
    if (others.length > 3 || others.some(o => !o.b.slots.includes(from))) continue;
    const before = others.map(o => ({ slot: o.slot!, rooms: o.rooms }));
    let delta = 0;
    for (const o of others) delta += toggle(o, -1);
    delta += move(l, target);
    for (const o of others) { o.slot = from; o.rooms = roomsAt(o.b, from); delta += toggle(o, 1); }
    if (delta <= 0 || random() < Math.exp(-delta / temperature)) cost += delta;
    else {
      for (const o of others) toggle(o, -1);
      move(l, from, rooms);
      others.forEach((o, i) => { o.slot = before[i].slot; o.rooms = before[i].rooms; toggle(o, 1); });
    }
  }
  if (movable.length) {
    remember();
    const saved = best as unknown as { slot: number; rooms: string[] }[];
    movable.forEach(l => toggle(l, -1));
    movable.forEach((l, i) => { l.slot = saved[i].slot; l.rooms = saved[i].rooms; toggle(l, 1); });
  }

  // Second pass: scan every lesson and try direct moves and class/teacher swaps.
  // Unlike annealing, never accept more hard violations or more teacher gaps.
  phase?.();
  const teacherGaps = () => tMask.reduce((n, mask) => n + GAPS[mask], 0);
  for (let improved = true; improved && Date.now() - start < budgetMs;) {
    improved = false;
    for (const l of movable) {
      if (Date.now() - start >= budgetMs) break;
      const shape = meta.get(l)!;
      const targets = [...l.b.slots].sort((a, b) => {
        const rank = (s: number) => shape.t.reduce((n, t) => n + GAPS[tMask[t * 5 + Math.floor(s / 12)] | (1 << (s % 12))], 0);
        return rank(a) - rank(b);
      });
      for (const target of targets) {
        if (Date.now() - start >= budgetMs) break;
        const from = l.slot!, rooms = l.rooms;
        if (target === from) continue;
        const others = movable.filter(o => o !== l && o.slot === target && (meta.get(o)!.t.some(t => shape.t.includes(t)) || meta.get(o)!.c.some(c => shape.c.includes(c))));
        if (others.length > 3 || others.some(o => !o.b.slots.includes(from))) continue;
        const before = others.map(o => ({ slot: o.slot!, rooms: o.rooms }));
        const oldViolations = violations(), oldGaps = teacherGaps();
        let delta = 0;
        for (const o of others) delta += toggle(o, -1);
        delta += move(l, target);
        for (const o of others) { o.slot = from; o.rooms = roomsAt(o.b, from); delta += toggle(o, 1); }
        const nextViolations = violations(), nextGaps = teacherGaps();
        if (nextViolations <= oldViolations && nextGaps <= oldGaps && (nextViolations < oldViolations || nextGaps < oldGaps || delta < -0.001)) {
          cost += delta; improved = true; break;
        }
        for (const o of others) toggle(o, -1);
        move(l, from, rooms);
        others.forEach((o, i) => { o.slot = before[i].slot; o.rooms = before[i].rooms; toggle(o, 1); });
      }
    }
  }

  // Guarantee: anything still breaking a rule comes out, so no class is ever left with a gap.
  const remove = (l: Lesson) => { toggle(l, -1); l.slot = null; l.rooms = []; };
  for (let changed = true; changed;) {
    changed = false;
    for (const l of movable) {
      if (l.slot == null) continue;
      const slot = l.slot, day = Math.floor(slot / 12), shape = meta.get(l)!;
      const clash = shape.t.some(t => tCount[t * 60 + slot] > 1 || tDays[t] > maxDays[t] || (fullNorm[t] && SIZE[tMask[t * 5 + day]] > 6))
        || shape.c.some(c => cCount[c * 60 + slot] > 1)
        || l.rooms.some(id => { const r = rIndex.get(id)!; return load[r * 60 + slot] > capacity[r]; });
      // Behind the first free hour of a class day: drop it (the earlier block stays).
      const detached = shape.c.some(c => {
        const mask = cMask[c * 5 + day], first = mask & -mask;
        const block = mask & ~(mask + first);
        return !(block & (1 << (slot % 12)));
      });
      if (clash || detached) { remove(l); changed = true; }
    }
  }
  for (const l of lessons) if (!movable.includes(l)) { l.slot = null; l.rooms = []; }
  return lessons;
}
