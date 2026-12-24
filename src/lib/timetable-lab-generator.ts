import { auditTimetable, type AuditInput } from "./timetable-lab-audit";
import { roomRuleFor } from "./timetable-lab-room-rules";
import { applySubjectAlias } from "./schedule-aliases";
import { suggestedTeachingDays } from "./timetable-lab";
import type { AllocationRow } from "./timetable-lab-allocations";
import { subjectDistribution } from "./timetable-lab-quality";

export interface GeneratorOptions { morningEnd: number; afternoonStart: number }
export interface GeneratorInput extends AuditInput { options: GeneratorOptions }
export interface GeneratedEntry { allocation_id: string; occurrence: number; day: number; period: number; room_id: string }
export interface GenerationResult {
  version: 1; entries: GeneratedEntry[]; total: number; placed: number;
  complete: boolean; unplaced: { allocation_ids: string[]; hours: number }[];
  issues: string[]; teacherGaps: number; classGaps: number; elapsedMs: number;
}
export interface Activity { rows: AllocationRow[]; rooms: string[]; costs: Map<string, number>; weight: number }
export interface Bundle { id: string; rows: AllocationRow[]; teachers: string[]; classes: string[]; activities: Activity[]; slots: number[]; hours: number }
const norm = (s: string) => applySubjectAlias(s.trim()).toLocaleLowerCase("ro");
const unique = <T,>(items: T[]) => [...new Set(items)];
const dayOf = (s: number) => Math.floor(s / 12) + 1;
const periodOf = (s: number) => s % 12 + 1;
export function generatorSnapshot(input: GeneratorInput): string {
  const canonical = (value: unknown): unknown => Array.isArray(value) ? value.map(canonical)
    : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).sort(([a],[b]) => a.localeCompare(b)).map(([k,v]) => [k, canonical(v)])) : value;
  return JSON.stringify(canonical(input));
}

export function bundlesFor(input: GeneratorInput): Bundle[] {
  const classes = new Map(input.classes.map(c => [c.id, c]));
  const teachers = new Map(input.teachers.map(t => [t.id, t]));
  const usable = input.rooms.filter(r => r.use_in_timetable);
  const groups = new Map<string, AllocationRow[]>();
  for (const a of input.allocations) {
    const k = a.link_id ? `link:${a.link_id}` : `row:${a.id}`;
    groups.set(k, [...(groups.get(k) ?? []), a]);
  }
  return [...groups].map(([id, rows]) => {
    const activities = new Map<string, AllocationRow[]>();
    for (const a of rows) {
      // One teacher teaching one subject is one physical lesson, even when it gathers a whole class and a group of another.
      const k = `${a.draft_teacher_id}|${norm(a.subject)}`;
      activities.set(k, [...(activities.get(k) ?? []), a]);
    }
    const parts: Activity[] = [...activities.values()].map(part => {
      let allowed: string[] | null = null;
      const costs = new Map<string, number>();
      for (const a of part) {
        const c = classes.get(a.draft_class_id)!;
        const rule = roomRuleFor(a, input.roomRules);
        const fallback = a.is_group ? usable.filter(r => r.room_type !== "sport").map(r => r.id)
          : c.is_floating ? usable.filter(r => r.allows_floating).map(r => r.id)
          : c.base_room_id ? [c.base_room_id] : [];
        const ids = unique(rule?.is_strict ? [...rule.room_ids, ...rule.reserve_room_ids]
          : [...(rule?.room_ids ?? []), ...(rule?.reserve_room_ids ?? []), ...fallback]);
        // A merged activity has one room. Soft base rooms are alternatives;
        // every strict constraint still applies to every member of the activity.
        if (allowed === null) allowed = ids;
        else allowed = rule?.is_strict ? allowed.filter(r => ids.includes(r)) : unique([...allowed, ...ids]);
        for (const r of ids) costs.set(r, (costs.get(r) ?? 0) + (rule?.room_ids.includes(r) ? 0 : rule?.reserve_room_ids.includes(r) ? 8 : rule ? 20 : 0));
      }
      const strict = part.flatMap(a => { const r = roomRuleFor(a, input.roomRules); return r?.is_strict ? [r] : []; });
      return { rows: part, rooms: (allowed ?? []).filter(id => usable.some(r => r.id === id) && strict.every(r => [...r.room_ids, ...r.reserve_room_ids].includes(id))), costs,
        weight: unique(part.map(a => a.draft_class_id)).length };
    });
    const slots = Array.from({ length: 60 }, (_, s) => s).filter(s => rows.every(a => {
      const c = classes.get(a.draft_class_id)!, t = teachers.get(a.draft_teacher_id!)!;
      return (c.shift === 1 ? periodOf(s) <= input.options.morningEnd : periodOf(s) >= input.options.afternoonStart)
        && t.available_days.includes(dayOf(s)) && periodOf(s) >= (t.first_period ?? 1) && periodOf(s) <= (t.last_period ?? 12);
    }));
    return { id, rows, activities: parts, slots, hours: rows[0].weekly_hours,
      teachers: unique(rows.map(a => a.draft_teacher_id!)), classes: unique(rows.map(a => a.draft_class_id)) };
  });
}

function initialIssues(input: GeneratorInput): string[] {
  const issues = auditTimetable(input).issues.filter(i => i.level === "error").map(i => i.text);
  const { morningEnd, afternoonStart } = input.options;
  if (!Number.isInteger(morningEnd) || morningEnd < 1 || morningEnd > 12 || !Number.isInteger(afternoonStart) || afternoonStart < 1 || afternoonStart > 12)
    issues.push("Limitele schimburilor trebuie să fie ore întregi între 1 și 12.");
  if (input.allocations.length > 1000) issues.push("Prima versiune acceptă cel mult 1.000 de încadrări.");
  for (const a of input.allocations) if (!Number.isInteger(a.weekly_hours) || a.weekly_hours < 1 || a.weekly_hours > 20) issues.push("Număr de ore invalid în încadrări.");
  if (new Set(input.allocations.map(a => a.id)).size !== input.allocations.length) issues.push("Încadrări cu identificatori duplicați.");
  return unique(issues);
}

/** Bounded most-constrained-first placement with swap repair, in a Web Worker. A timeout/partial placement is NOT a proof of impossibility. */
export function generateTimetable(input: GeneratorInput, progress?: (placed: number, total: number) => void, budgetMs = 15000): GenerationResult {
  const start = Date.now(), issues = initialIssues(input);
  const blank: GenerationResult = { version: 1, entries: [], total: 0, placed: 0, complete: false, unplaced: [], issues, teacherGaps: 0, classGaps: 0, elapsedMs: 0 };
  if (issues.length) return blank;
  const bundles = bundlesFor(input);
  // Two different activities cannot be taught simultaneously by the same teacher.
  if (bundles.some(b => b.teachers.length !== b.activities.length)) issues.push("Un cuplaj cere aceluiași profesor două activități diferite simultan.");
  const total = bundles.reduce((n, b) => n + b.hours, 0);
  if (issues.length) return { ...blank, total, issues };
  const roomById = new Map(input.rooms.map(r => [r.id, r]));
  const teacherById = new Map(input.teachers.map(t => [t.id, t]));
  interface Placement { b: Bundle; slot: number; rooms: string[] }
  let best: GeneratedEntry[] = [], bestCount = 0, bestGaps = Infinity, found = false;
  let seed = 1234567;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  const overtime = () => Date.now() - start >= budgetMs;
  for (let attempt = 0; attempt < 10 && !overtime(); attempt++) {
    const busyT = new Map<string, Set<number>>(), busyC = new Map<string, Set<number>>(), busyR = new Map<string, number>();
    const bySlot = new Map<number, Set<Placement>>();
    const journal: { p: Placement; add: boolean }[] = [];
    let count = 0;
    const occupied = (m: Map<string, Set<number>>, id: string, s: number) => m.get(id)?.has(s);
    const roomChoices = (b: Bundle, s: number): string[] | null => {
      const chosen: string[] = [], local = new Map<string, number>();
      const visit = (i: number): boolean => {
        if (i === b.activities.length) return true;
        const a = b.activities[i];
        const candidates = [...a.rooms].sort((x,y) => (a.costs.get(x) ?? 0) - (a.costs.get(y) ?? 0) || (busyR.get(`${x}|${s}`) ?? 0) - (busyR.get(`${y}|${s}`) ?? 0));
        for (const id of candidates) {
          const room = roomById.get(id)!;
          const weight = room.room_type === "sport" ? a.weight : 1;
          if ((busyR.get(`${id}|${s}`) ?? 0) + (local.get(id) ?? 0) + weight > (room.room_type === "sport" ? room.max_simultaneous_classes : 1)) continue;
          local.set(id, (local.get(id) ?? 0) + weight); chosen[i] = id;
          if (visit(i + 1)) return true;
          local.set(id, local.get(id)! - weight);
        }
        return false;
      };
      return visit(0) ? chosen : null;
    };
    const optionsFor = (b: Bundle) => b.slots.flatMap(s => {
      if (b.teachers.some(id => occupied(busyT, id, s)) || b.classes.some(id => occupied(busyC, id, s))) return [];
      for (const id of b.teachers) {
        const t = teacherById.get(id)!;
        const days = new Set([...(busyT.get(id) ?? [])].map(dayOf));
        if (t.max_days != null && !days.has(dayOf(s)) && days.size >= t.max_days) return [];
      }
      const rooms = roomChoices(b, s); if (!rooms) return [];
      let score = periodOf(s) * 0.2 + random() * (attempt ? 4 : 0.1);
      for (const id of b.teachers) {
        const slots = [...(busyT.get(id) ?? [])];
        const same = slots.filter(x => dayOf(x) === dayOf(s));
        if (!same.length && slots.length) score += 12;
        if (same.length) score += Math.max(0, Math.min(...same.map(x => Math.abs(x-s))) - 1) * 5;
        const days = new Set(slots.map(dayOf));
        if (!days.has(dayOf(s)) && days.size >= suggestedTeachingDays(teacherById.get(id)!.weekly_hours).max) score += 15;
      }
      for (const id of b.classes) {
        const same = [...(busyC.get(id) ?? [])].filter(x => dayOf(x) === dayOf(s));
        score += same.length * 2;
        if (same.length) score += Math.max(0, Math.min(...same.map(x => Math.abs(x-s))) - 1) * 3;
      }
      rooms.forEach((id, i) => { score += b.activities[i].costs.get(id) ?? 0; if (roomById.get(id)!.room_type === "sport") score += (busyR.get(`${id}|${s}`) ?? 0) * 30; });
      return [{ s, rooms, score }];
    });
    const mark = (b: Bundle, s: number, rooms: string[], add: boolean) => {
      for (const [m, ids] of [[busyT, b.teachers], [busyC, b.classes]] as const) for (const id of ids) {
        if (!m.has(id)) m.set(id, new Set());
        if (add) m.get(id)!.add(s); else m.get(id)!.delete(s);
      }
      rooms.forEach((id, i) => { const k = `${id}|${s}`, w = roomById.get(id)!.room_type === "sport" ? b.activities[i].weight : 1; busyR.set(k, (busyR.get(k) ?? 0) + (add ? w : -w)); });
    };
    const put = (p: Placement, add: boolean) => {
      mark(p.b, p.slot, p.rooms, add); count += add ? 1 : -1;
      if (!bySlot.has(p.slot)) bySlot.set(p.slot, new Set());
      if (add) bySlot.get(p.slot)!.add(p); else bySlot.get(p.slot)!.delete(p);
      journal.push({ p, add });
    };
    const rollback = (to: number) => { while (journal.length > to) { const j = journal.pop()!; put(j.p, !j.add); journal.pop(); } };
    const cheapest = (options: ReturnType<typeof optionsFor>) => options.reduce((a, c) => c.score < a.score ? c : a);
    // Pass 1 — most constrained first. Free slots are counted cheaply for every bundle;
    // rooms and preferences are evaluated only for the few tightest ones.
    const freeCount = (b: Bundle) => { let n = 0; for (const s of b.slots) if (!b.teachers.some(id => occupied(busyT, id, s)) && !b.classes.some(id => occupied(busyC, id, s))) n++; return n; };
    const left = new Map(bundles.map(b => [b, b.hours]));
    const pending: Bundle[] = [];
    let active = bundles.filter(b => b.hours > 0);
    while (active.length && !overtime()) {
      const ranked = active.map(b => ({ b, n: freeCount(b) })).sort((x, y) => x.n - y.n || y.b.rows.length - x.b.rows.length).slice(0, 4);
      let pick = ranked[0].b, choices = optionsFor(pick);
      for (const r of ranked.slice(1)) { if (!choices.length) break; const next = optionsFor(r.b); if (next.length < choices.length) { pick = r.b; choices = next; } }
      if (!choices.length) { for (let i = left.get(pick)!; i > 0; i--) pending.push(pick); left.set(pick, 0); }
      else { const o = cheapest(choices); put({ b: pick, slot: o.s, rooms: o.rooms }, true); left.set(pick, left.get(pick)! - 1); }
      active = active.filter(b => left.get(b)! > 0);
      progress?.(Math.max(bestCount, count), total);
    }
    for (const b of active) for (let i = left.get(b)!; i > 0; i--) pending.push(b);
    // Pass 2 — repair: an hour with no free place may swap with at most two lessons that block it,
    // each of which must find another valid place (one further swap allowed). Nothing is ever left overlapping.
    const shares = (p: Placement, b: Bundle) => p.b.teachers.some(id => b.teachers.includes(id)) || p.b.classes.some(id => b.classes.includes(id));
    const dayLimitOk = (b: Bundle, s: number) => b.teachers.every(id => {
      const t = teacherById.get(id)!; if (t.max_days == null) return true;
      const days = new Set([...(busyT.get(id) ?? [])].map(dayOf)); return days.has(dayOf(s)) || days.size < t.max_days;
    });
    const place = (b: Bundle, depth: number, banned: Set<number>): boolean => {
      const direct = optionsFor(b).filter(o => !banned.has(o.s));
      if (direct.length) { const o = cheapest(direct); put({ b, slot: o.s, rooms: o.rooms }, true); return true; }
      if (depth >= 2 || overtime()) return false;
      const order = b.slots.filter(s => !banned.has(s)).map(s => ({ s, blockers: [...(bySlot.get(s) ?? [])].filter(p => shares(p, b)) }))
        .filter(x => x.blockers.length <= 2).sort((x, y) => x.blockers.length - y.blockers.length);
      for (const { s, blockers } of order) {
        if (overtime()) return false;
        const checkpoint = journal.length, evicted = [...blockers];
        for (const p of blockers) put(p, false);
        const allowed = dayLimitOk(b, s);
        let rooms = allowed ? roomChoices(b, s) : null;
        if (!rooms && allowed && evicted.length < 2) {
          const wanted = new Set(b.activities.flatMap(a => a.rooms));
          for (const p of [...(bySlot.get(s) ?? [])]) {
            if (!p.rooms.some(r => wanted.has(r))) continue;
            put(p, false); rooms = roomChoices(b, s);
            if (rooms) { evicted.push(p); break; }
            put(p, true);
          }
        }
        if (rooms) { put({ b, slot: s, rooms }, true); if (evicted.every(p => place(p.b, depth + 1, new Set([...banned, s])))) return true; }
        rollback(checkpoint);
      }
      return false;
    };
    for (let moved = true; pending.length && moved && !overtime();) {
      moved = false;
      for (let i = pending.length - 1; i >= 0 && !overtime(); i--) {
        const checkpoint = journal.length;
        if (place(pending[i], 0, new Set())) { pending.splice(i, 1); moved = true; progress?.(Math.max(bestCount, count), total); } else rollback(checkpoint);
      }
    }
    const exportEntries = () => {
      const entries: GeneratedEntry[] = [], occurrences = new Map<Bundle, number>();
      for (const [slot, set] of [...bySlot].sort((a, b) => a[0] - b[0])) for (const p of set) {
      const occurrence = occurrences.get(p.b) ?? 0; occurrences.set(p.b, occurrence + 1);
      p.b.activities.forEach((a, i) => a.rows.forEach(row => entries.push({ allocation_id: row.id, occurrence, day: dayOf(slot), period: periodOf(slot), room_id: p.rooms[i] })));
      }
      return entries;
    };
    const quality = () => {
      const entries = exportEntries();
      let score = gapsFor(input, entries, "teacher") * 5 + gapsFor(input, entries, "class") * 6
        + subjectDistribution(input, entries).penalty;
      for (const t of input.teachers) {
        const days = new Set([...(busyT.get(t.id) ?? [])].map(dayOf)).size;
        score += days * 12 + Math.max(0, days - suggestedTeachingDays(t.weekly_hours).max) * 15;
      }
      for (const set of bySlot.values()) for (const p of set) p.rooms.forEach((id, i) => {
        score += p.b.activities[i].costs.get(id) ?? 0;
        if (roomById.get(id)!.room_type === "sport") score += Math.max(0, (busyR.get(`${id}|${p.slot}`) ?? 0) - p.b.activities[i].weight) * 30;
      });
      return score;
    };
    // Pass 3: bounded hill climbing. Keep every lesson; move a whole coupling or swap
    // with one blocking coupling. Failed/non-improving trials roll back exactly.
    if (count === total && attempt >= 1) {
      // Retain the better complete placement from the initial attempts before improving it.
      const gapCount = (es: GeneratedEntry[]) => gapsFor(input, es, "teacher") + gapsFor(input, es, "class");
      if (bestCount === total && gapCount(best) < gapCount(exportEntries())) {
        for (const set of bySlot.values()) for (const p of [...set]) put(p, false);
        for (const b of bundles) for (let occurrence = 0; occurrence < b.hours; occurrence++) {
          const es = best.filter(e => e.occurrence === occurrence && b.rows.some(a => a.id === e.allocation_id));
          const slot = (es[0].day - 1) * 12 + es[0].period - 1;
          put({ b, slot, rooms: b.activities.map(a => es.find(e => e.allocation_id === a.rows[0].id)!.room_id) }, true);
        }
        journal.length = 0;
      }
      progress?.(count, total);
      let score = quality(), currentGaps = gapCount(exportEntries());
      for (let sweep = 0; sweep < 8 && !overtime(); sweep++) {
        let improved = false;
        const placements = [...bySlot.values()].flatMap(set => [...set]);
        for (const p of placements) {
          if (overtime()) break;
          if (!bySlot.get(p.slot)?.has(p)) continue;
          for (const target of p.b.slots) {
            if (overtime()) break;
            if (target === p.slot) continue;
            const blockers = [...(bySlot.get(target) ?? [])].filter(q => shares(q, p.b));
            if (blockers.length > 1) continue;
            const q = blockers[0];
            if (q && !q.b.slots.includes(p.slot)) continue;
            const checkpoint = journal.length;
            put(p, false); if (q) put(q, false);
            const rooms = dayLimitOk(p.b, target) ? roomChoices(p.b, target) : null;
            if (rooms) {
              put({ b: p.b, slot: target, rooms }, true);
              const swapRooms = q && !q.b.teachers.some(id => occupied(busyT, id, p.slot)) && !q.b.classes.some(id => occupied(busyC, id, p.slot)) && dayLimitOk(q.b, p.slot) ? roomChoices(q.b, p.slot) : null;
              if (!q || swapRooms) {
                if (q) put({ b: q.b, slot: p.slot, rooms: swapRooms! }, true);
                const next = quality(), nextGaps = gapCount(exportEntries());
                if (next < score && nextGaps <= currentGaps) { score = next; currentGaps = nextGaps; improved = true; journal.length = 0; break; }
              }
            }
            rollback(checkpoint);
          }
        }
        if (!improved) break;
      }
    }
    const entries = exportEntries();
    const gaps = quality();
    if (!found || count > bestCount || (count === bestCount && gaps < bestGaps) || (count === total && attempt >= 1)) { found = true; best = entries; bestCount = count; bestGaps = gaps; }
    if (bestCount === total && attempt >= 1) break;
  }
  const unplaced = bundles.flatMap(b => {
    const count = new Set(best.filter(e => e.allocation_id === b.rows[0].id).map(e => e.occurrence)).size;
    return count < b.hours ? [{ allocation_ids: b.rows.map(a => a.id), hours: b.hours - count }] : [];
  });
  const validation = validateGeneration(input, best, bestCount === total);
  if (validation.length) return { ...blank, total, issues: validation, elapsedMs: Date.now() - start };
  return { version: 1, entries: best, total, placed: bestCount, complete: bestCount === total, unplaced, issues: [],
    teacherGaps: gapsFor(input, best, "teacher"), classGaps: gapsFor(input, best, "class"), elapsedMs: Date.now() - start };
}

export function gapsFor(input: GeneratorInput, entries: GeneratedEntry[], kind: "teacher" | "class"): number {
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const groups = new Map<string, Set<number>>();
  for (const e of entries) { const a = byId.get(e.allocation_id)!; const k = `${kind === "teacher" ? a.draft_teacher_id : a.draft_class_id}|${e.day}`; groups.set(k, new Set([...(groups.get(k) ?? []), e.period])); }
  return [...groups.values()].reduce((n,s) => n + Math.max(...s) - Math.min(...s) + 1 - s.size, 0);
}

/** Independent replay: never label a complete result valid solely because the search returned it. */
export function validateGeneration(input: GeneratorInput, entries: GeneratedEntry[], requireComplete = false): string[] {
  const errors = initialIssues(input); if (errors.length) return errors;
  const bundles = bundlesFor(input), seen = new Set<string>();
  if (bundles.some(b => b.teachers.length !== b.activities.length)) errors.push("Un cuplaj cere aceluiași profesor două activități diferite simultan.");
  const byId = new Map(input.allocations.map(a => [a.id,a]));
  const groups = new Map<string, GeneratedEntry[]>();
  for (const e of entries) {
    const a = byId.get(e.allocation_id);
    if (!a || !Number.isInteger(e.occurrence) || e.occurrence < 0 || e.occurrence >= a.weekly_hours || !Number.isInteger(e.day) || e.day < 1 || e.day > 5 || !Number.isInteger(e.period) || e.period < 1 || e.period > 12) { errors.push("Oră propusă invalidă."); continue; }
    const k = `${e.allocation_id}|${e.occurrence}`;
    if (seen.has(k)) errors.push("Aceeași oră apare de două ori."); seen.add(k);
    const bundle = a.link_id ? `link:${a.link_id}` : `row:${a.id}`;
    const g = `${bundle}|${e.occurrence}`; groups.set(g, [...(groups.get(g) ?? []), e]);
  }
  const teacherSlots = new Set<string>(), classSlots = new Set<string>(), roomSlots = new Map<string, number>(), teacherDays = new Map<string, Set<number>>();
  for (const b of bundles) for (let occurrence = 0; occurrence < b.hours; occurrence++) {
    const placed = groups.get(`${b.id}|${occurrence}`) ?? [];
    if (!placed.length) { if (requireComplete) errors.push("Lipsesc ore din rezultat."); continue; }
    if (placed.length !== b.rows.length || b.rows.some(a => !placed.some(e => e.allocation_id === a.id))) errors.push("Cuplaj incomplet.");
    const s = (placed[0].day - 1) * 12 + placed[0].period - 1;
    if (placed.some(e => e.day !== placed[0].day || e.period !== placed[0].period) || !b.slots.includes(s)) errors.push("Cuplaj sau disponibilitate încălcată.");
    for (const [ids, set] of [[b.teachers, teacherSlots], [b.classes, classSlots]] as const) for (const id of ids) { const k = `${id}|${s}`; if (set.has(k)) errors.push("Suprapunere de profesor sau clasă."); set.add(k); }
    for (const id of b.teachers) { const days = teacherDays.get(id) ?? new Set(); days.add(placed[0].day); teacherDays.set(id, days); }
    for (const activity of b.activities) {
      const rooms = unique(placed.filter(e => activity.rows.some(a => a.id === e.allocation_id)).map(e => e.room_id));
      if (rooms.length !== 1 || !activity.rooms.includes(rooms[0])) { errors.push("Sală incompatibilă."); continue; }
      const room = input.rooms.find(r => r.id === rooms[0])!, k = `${room.id}|${s}`;
      const used = (roomSlots.get(k) ?? 0) + (room.room_type === "sport" ? activity.weight : 1); roomSlots.set(k, used);
      if (used > (room.room_type === "sport" ? room.max_simultaneous_classes : 1)) errors.push("Suprapunere sau plafon de sală depășit.");
    }
  }
  for (const t of input.teachers) if (t.max_days != null && (teacherDays.get(t.id)?.size ?? 0) > t.max_days) errors.push("Limita explicită de zile a profesorului este depășită.");
  return unique(errors);
}