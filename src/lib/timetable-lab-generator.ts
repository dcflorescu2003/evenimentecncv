import { auditTimetable, type AuditInput } from "./timetable-lab-audit";
import { roomRuleFor } from "./timetable-lab-room-rules";
import { applySubjectAlias } from "./schedule-aliases";
import { suggestedTeachingDays } from "./timetable-lab";
import type { AllocationRow } from "./timetable-lab-allocations";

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

/** Bounded constraint search in a Web Worker. A timeout/partial placement is NOT a proof of impossibility. */
export function generateTimetable(input: GeneratorInput, progress?: (placed: number, total: number) => void, budgetMs = 15000): GenerationResult {
  const start = Date.now(), issues = initialIssues(input);
  const blank: GenerationResult = { version: 1, entries: [], total: 0, placed: 0, complete: false, unplaced: [], issues, teacherGaps: 0, classGaps: 0, elapsedMs: 0 };
  if (issues.length) return blank;
  const bundles = bundlesFor(input);
  // Two different activities cannot be taught simultaneously by the same teacher.
  if (bundles.some(b => b.teachers.length !== b.activities.length)) issues.push("Un cuplaj cere aceluiași profesor două activități diferite simultan.");
  const total = bundles.reduce((n, b) => n + b.hours, 0);
  if (issues.length) return { ...blank, total, issues };
  const tasks = bundles.flatMap(b => Array.from({ length: b.hours }, (_, occurrence) => ({ b, occurrence })));
  const roomById = new Map(input.rooms.map(r => [r.id, r]));
  const teacherById = new Map(input.teachers.map(t => [t.id, t]));
  let best: GeneratedEntry[] = [], bestCount = 0, bestScore = Infinity;
  let seed = 1234567;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
  for (let attempt = 0; attempt < 10 && Date.now() - start < budgetMs; attempt++) {
    const busyT = new Map<string, Set<number>>(), busyC = new Map<string, Set<number>>(), busyR = new Map<string, number>();
    const assigned: { task: number; slot: number; rooms: string[] }[] = [];
    const remaining = new Set(tasks.map((_, i) => i));
    let nodes = 0;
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
    const capture = () => assigned.flatMap(x => tasks[x.task].b.activities.flatMap((a,i) => a.rows.map(row => ({ allocation_id: row.id, occurrence: tasks[x.task].occurrence, day: dayOf(x.slot), period: periodOf(x.slot), room_id: x.rooms[i] }))));
    const search = (score: number): boolean => {
      if (assigned.length > bestCount || (assigned.length === bestCount && score < bestScore)) {
        bestCount = assigned.length; bestScore = score; best = capture(); progress?.(bestCount, total);
      }
      if (!remaining.size) return true;
      if (++nodes > 1500 || Date.now() - start >= budgetMs) return false;
      let chosen = -1, choices: ReturnType<typeof optionsFor> = [];
      // Minimum remaining values, with coupled activities as the tie-breaker.
      const nextByBundle = new Map<string, number>();
      for (const i of remaining) if (!nextByBundle.has(tasks[i].b.id)) nextByBundle.set(tasks[i].b.id, i);
      for (const i of nextByBundle.values()) {
        const next = optionsFor(tasks[i].b);
        if (chosen < 0 || next.length < choices.length || (next.length === choices.length && tasks[i].b.rows.length > tasks[chosen].b.rows.length)) { chosen = i; choices = next; }
        if (!next.length) break;
      }
      if (!choices.length) return false;
      choices.sort((a,b) => a.score - b.score);
      remaining.delete(chosen);
      for (const option of choices) {
        mark(tasks[chosen].b, option.s, option.rooms, true); assigned.push({ task: chosen, slot: option.s, rooms: option.rooms });
        if (search(score + option.score)) return true;
        assigned.pop(); mark(tasks[chosen].b, option.s, option.rooms, false);
        if (Date.now() - start >= budgetMs || nodes > 1500) break;
      }
      remaining.add(chosen); return false;
    };
    if (search(0)) break;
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