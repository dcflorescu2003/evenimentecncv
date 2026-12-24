import type { GeneratedEntry, GeneratorInput } from "./timetable-lab-generator";
import { applySubjectAlias } from "./schedule-aliases";
import type { SetupTeacher } from "./timetable-lab";

/** Explicit day restrictions override the automatic full-norm rule. */
export function fullNormDailyRule(t: SetupTeacher): boolean {
  return t.weekly_hours >= 20 && t.weekly_hours <= 30 && t.max_days == null
    && [1, 2, 3, 4, 5].every(day => t.available_days.includes(day));
}

export function teacherDailyLoads(input: GeneratorInput, entries: GeneratedEntry[]) {
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const slots = new Map<string, Set<number>>();
  for (const e of entries) {
    const id = byId.get(e.allocation_id)?.draft_teacher_id;
    if (!id) continue;
    const key = `${id}|${e.day}`;
    if (!slots.has(key)) slots.set(key, new Set());
    slots.get(key)!.add(e.period);
  }
  return input.teachers.filter(fullNormDailyRule).map(t => ({
    id: t.id, name: t.name, hours: [1, 2, 3, 4, 5].map(day => slots.get(`${t.id}|${day}`)?.size ?? 0),
  }));
}

const subjectKey = (s: string) => applySubjectAlias(s.trim()).toLocaleLowerCase("ro");
export function dailySubjectPenalty(weekly: number, periods: number[]) {
  const unique = [...new Set(periods)].sort((a, b) => a - b);
  const count = unique.length;
  const normal = weekly <= 3 ? 1 : weekly <= 7 ? 2 : Math.max(2, Math.ceil(weekly / 5));
  const fallback = weekly === 7 && count >= 3 ? 1 : 0;
  const excess = Math.max(0, count - normal - fallback);
  const separated = count === 2 && unique[1] - unique[0] !== 1 ? 1 : 0;
  return { excess, fallback, separated, penalty: excess * 40 + fallback * 4 + separated * 8 };
}

/** Counts physical periods once, including duplicate rows in coupled groups. */
export function subjectDistribution(input: GeneratorInput, entries: GeneratedEntry[]) {
  const byId = new Map(input.allocations.map(a => [a.id, a]));
  const weekly = new Map<string, number>(), seen = new Set<string>();
  for (const a of input.allocations) {
    const key = `${a.draft_class_id}|${subjectKey(a.subject)}`;
    const bundle = `${key}|${a.link_id ?? a.id}`;
    if (!seen.has(bundle)) { weekly.set(key, (weekly.get(key) ?? 0) + a.weekly_hours); seen.add(bundle); }
  }
  const days = new Map<string, { key: string; periods: Set<number> }>();
  for (const e of entries) {
    const a = byId.get(e.allocation_id); if (!a) continue;
    const key = `${a.draft_class_id}|${subjectKey(a.subject)}`, day = `${key}|${e.day}`;
    if (!days.has(day)) days.set(day, { key, periods: new Set() });
    days.get(day)!.periods.add(e.period);
  }
  let excess = 0, fallback = 0, separated = 0, penalty = 0;
  for (const { key, periods } of days.values()) {
    const p = dailySubjectPenalty(weekly.get(key) ?? 0, [...periods]);
    excess += p.excess; fallback += p.fallback; separated += p.separated; penalty += p.penalty;
  }
  return { excess, fallback, separated, penalty };
}