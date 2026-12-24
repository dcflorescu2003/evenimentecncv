// Rezumatul variantei trimis la analiza AI. Numele profesorilor nu părăsesc aplicația:
// sunt înlocuite cu coduri și puse la loc în răspuns.
import { auditTimetable, type AuditInput } from "./timetable-lab-audit";
import { fullNormDailyRule } from "./timetable-lab-quality";
import { hoursByClass, hoursByTeacher, sumHours, type AllocationRow } from "./timetable-lab-allocations";
import type { GeneratorOptions } from "./timetable-lab-generator";

export const ANALYSIS_TABS = { sali: "Săli", clase: "Clase", profesori: "Profesori", incadrari: "Încadrări", reguli: "Reguli săli" } as const;
export interface AnalysisRisk { severity: "high" | "medium" | "low"; title: string; explanation: string; action: string; tab: keyof typeof ANALYSIS_TABS }
export interface SetupAnalysis { summary: string; risks: AnalysisRisk[]; questions: string[] }

export function buildSetupProfile(input: AuditInput, options: GeneratorOptions) {
  const audit = auditTimetable(input);
  const names = new Map(input.teachers.map((t, i) => [`[P${i + 1}]`, t.name]));
  const replacements = [...names].filter(([, name]) => name.trim()).sort((a, b) => b[1].length - a[1].length);
  const anonymous = (text: string) => replacements.reduce((s, [code, name]) => s.split(name).join(code), text);
  const codeOf = new Map(input.teachers.map((t, i) => [t.id, `[P${i + 1}]`]));
  const classes = new Map(input.classes.map(c => [c.id, c]));
  const rooms = new Map(input.rooms.map(r => [r.id, r.name]));
  const teacherHours = hoursByTeacher(input.allocations), classHours = hoursByClass(input.allocations);
  const inWindow = (shift: number, period: number) => shift === 1 ? period <= options.morningEnd : period >= options.afternoonStart;
  const unique = <T,>(list: T[]) => [...new Set(list)];

  const teachers = input.teachers.map(t => {
    const own = input.allocations.filter(a => a.draft_teacher_id === t.id);
    const shifts = unique(own.map(a => classes.get(a.draft_class_id)?.shift).filter(Boolean));
    let slots = 0;
    for (const day of t.available_days) for (let p = t.first_period ?? 1; p <= (t.last_period ?? 12); p++)
      if (day >= 1 && day <= 5 && shifts.some(s => inWindow(s!, p))) slots++;
    const byShift = (shift: number) => sumHours(own.filter(a => classes.get(a.draft_class_id)?.shift === shift));
    return {
      code: codeOf.get(t.id)!, hours: teacherHours.get(t.id) ?? 0, days: t.available_days, first: t.first_period, last: t.last_period,
      max_days: t.max_days, full_norm: fullNormDailyRule(t), substitute: !!t.is_placeholder,
      morning_hours: byShift(1), afternoon_hours: byShift(2), compatible_slots: slots,
      subjects: unique(own.map(a => a.subject.trim())).slice(0, 12),
    };
  });
  const links = new Map<string, AllocationRow[]>();
  for (const a of input.allocations) if (a.link_id) links.set(a.link_id, [...(links.get(a.link_id) ?? []), a]);

  const payload = {
    options,
    errors: audit.errors, warnings: audit.warnings, allocations: input.allocations.length,
    teachers,
    classes: input.classes.map(c => ({
      name: anonymous(c.name), shift: c.shift, hours: classHours.get(c.id) ?? 0,
      slots: 5 * Array.from({ length: 12 }, (_, i) => i + 1).filter(p => inWindow(c.shift, p)).length, floating: c.is_floating,
    })),
    couplings: [...links.values()].map(rows => ({
      hours: rows[0].weekly_hours,
      classes: unique(rows.map(a => anonymous(classes.get(a.draft_class_id)?.name ?? "?"))),
      teachers: unique(rows.map(a => codeOf.get(a.draft_teacher_id ?? "") ?? "fără profesor")),
      subjects: unique(rows.map(a => a.subject.trim())),
      ...(rows.some(a => a.alternating) ? { alternating: true } : {}),
    })),
    pools: audit.loads.filter(l => l.tab === "reguli").slice(0, 80).map(l => ({ rooms: anonymous(l.name), demand: l.hours, capacity: l.capacity })),
    rules: input.roomRules.map(r => ({
      subject: r.subject, kind: r.lesson_kind, strict: r.is_strict,
      rooms: r.room_ids.map(id => anonymous(rooms.get(id) ?? "?")), reserve: r.reserve_room_ids.map(id => anonymous(rooms.get(id) ?? "?")),
    })),
    findings: audit.issues.slice(0, 100).map(i => ({ level: i.level, text: anonymous(i.text), action: anonymous(i.action) })),
    omitted: Math.max(0, audit.issues.length - 100),
  };
  return { payload, names };
}

/** Puts the teachers' names back into the model's answer. */
export function restoreNames(analysis: SetupAnalysis, names: Map<string, string>): SetupAnalysis {
  const real = (text: string) => text.replace(/\[P\d+\]/g, code => names.get(code) ?? code);
  return {
    summary: real(analysis.summary),
    risks: analysis.risks.map(r => ({ ...r, title: real(r.title), explanation: real(r.explanation), action: real(r.action) })),
    questions: analysis.questions.map(real),
  };
}
