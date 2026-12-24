import { z } from "zod";
import { applySubjectAlias } from "./schedule-aliases";
import type { GeneratorInput } from "./timetable-lab-generator";
import type { ChangeRequest } from "./timetable-lab-assistant";

export const DAY_NAMES = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];
export interface AssistantCatalogue {
  classes: { code: string; name: string }[]; rooms: { code: string; name: string }[];
  teachers: { code: string; subjects: string[] }[]; subjects: string[];
}
const norm = (s: string) => applySubjectAlias(s.trim()).toLocaleLowerCase("ro");
/** Same length as the input, so positions found in the folded text are valid in the original. */
export const fold = (s: string) => s.normalize("NFC").split("").map(ch => (ch.normalize("NFD")[0] ?? ch).toLowerCase()[0] ?? ch).join("");
const teacherCode = (i: number) => `[P${i + 1}]`, classCode = (i: number) => `[C${i + 1}]`, roomCode = (i: number) => `[S${i + 1}]`;

/** What the model sees: classes, rooms and disciplines by name, teachers only as codes. */
export function assistantCatalogue(input: GeneratorInput): AssistantCatalogue {
  const subjects = new Map<string, string>();
  for (const a of input.allocations) if (!subjects.has(norm(a.subject))) subjects.set(norm(a.subject), a.subject.trim());
  return {
    classes: input.classes.map((c, i) => ({ code: classCode(i), name: c.name })),
    rooms: input.rooms.flatMap((r, i) => r.use_in_timetable ? [{ code: roomCode(i), name: r.name }] : []),
    teachers: input.teachers.map((t, i) => ({ code: teacherCode(i), subjects: [...new Set(input.allocations.filter(a => a.draft_teacher_id === t.id).map(a => subjects.get(norm(a.subject))!))].slice(0, 12) })),
    subjects: [...subjects.values()].sort((a, b) => a.localeCompare(b, "ro")),
  };
}

const STOP = new Set(["luni", "marti", "miercuri", "joi", "vineri", "profesor", "profesorul", "profesoara", "suplinitor", "post", "vacant", "clasa", "sala", "orele", "toate", "dupa", "inainte", "mare", "mica"]);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/**
 * Replaces teacher names with codes before the text leaves the browser.
 * A name part shared by several teachers is reported instead of being sent.
 */
export function maskTeachers(message: string, input: GeneratorInput): { text: string; ambiguous: string[] } {
  const original = message.normalize("NFC"), plain = fold(original);
  const words = input.teachers.map(t => fold(t.name).split(/[^\p{L}\d]+/u).filter(w => w.length >= 2));
  const owners = new Map<string, Set<number>>();
  words.forEach((list, i) => list.forEach(w => owners.set(w, new Set([...(owners.get(w) ?? []), i]))));
  const reserved = new Set([...STOP, ...input.allocations.flatMap(a => fold(a.subject).split(/[^\p{L}\d]+/u)), ...input.classes.flatMap(c => fold(c.name).split(/[^\p{L}\d]+/u))]);
  const patterns: { source: string; teacher: number | null; label: string }[] = [];
  words.forEach((list, i) => {
    if (!list.length) return;
    const phrases = new Set([list.join(" ")]);
    if (list.length > 1) { phrases.add([...list.slice(1), list[0]].join(" ")); phrases.add(`${list[0]} ${list[1]}`); phrases.add(`${list[list.length - 1]} ${list[0]}`); }
    for (const p of phrases) patterns.push({ source: p.split(" ").map(escape).join("[\\s-]+"), teacher: i, label: p });
  });
  for (const [w, set] of owners) if (w.length >= 4 && !reserved.has(w)) patterns.push({ source: escape(w), teacher: set.size === 1 ? [...set][0] : null, label: w });
  const hits: { start: number; end: number; teacher: number | null; label: string }[] = [];
  for (const p of patterns) for (const m of plain.matchAll(new RegExp(`(?<![\\p{L}\\d])${p.source}(?![\\p{L}\\d])`, "gu")))
    hits.push({ start: m.index!, end: m.index! + m[0].length, teacher: p.teacher, label: original.slice(m.index!, m.index! + m[0].length) });
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: typeof hits = [];
  for (const h of hits) if (!kept.some(k => h.start < k.end && k.start < h.end)) kept.push(h);
  kept.sort((a, b) => a.start - b.start);
  let text = "", at = 0;
  for (const h of kept) { text += original.slice(at, h.start) + (h.teacher == null ? h.label : teacherCode(h.teacher)); at = h.end; }
  return { text: text + original.slice(at), ambiguous: [...new Set(kept.filter(h => h.teacher == null).map(h => h.label))] };
}

/** Puts the real names back into a text written with catalogue codes. */
export function unmask(text: string, input: GeneratorInput): string {
  return text.replace(/\[([PCS])(\d+)\]/g, (all, kind: string, n: string) => (kind === "P" ? input.teachers : kind === "C" ? input.classes : input.rooms)[Number(n) - 1]?.name ?? all);
}

const period = z.number().int().min(1).max(12).nullable();
const day = z.number().int().min(1).max(5);
const intentSchema = z.object({
  status: z.enum(["ok", "clarify", "unsupported"]), message: z.string().max(2000), goal: z.enum(["move", "reduce_gaps"]),
  priority: z.array(z.string()).max(50).default([]),
  select: z.object({ teacher: z.string().nullable(), class: z.string().nullable(), subject: z.string().nullable(), room: z.string().nullable(), day: day.nullable(), period_from: period, period_to: period }),
  target: z.object({ days: z.array(day).max(5), avoid_days: z.array(day).max(5), period_from: period, period_to: period, room: z.string().nullable() }),
});
export interface ResolvedIntent { status: "ok" | "clarify" | "unsupported" | "invalid"; message: string; request?: ChangeRequest }

/** The model's answer is untrusted: every code must exist in this proposal's data before anything is computed. */
export function resolveIntent(raw: unknown, input: GeneratorInput): ResolvedIntent {
  const invalid: ResolvedIntent = { status: "invalid", message: "Nu am putut potrivi cererea cu datele orarului. Reformulează, numind clasa, profesorul, disciplina sau sala." };
  const parsed = intentSchema.safeParse(raw);
  if (!parsed.success) return invalid;
  const { status, goal, select, target } = parsed.data, message = unmask(parsed.data.message, input);
  if (status !== "ok") return { status, message };
  const pick = <T extends { id: string }>(list: T[], letter: string, code: string | null): string | null | undefined => {
    if (!code) return null;
    const m = /^\[?([PCS])(\d+)\]?$/.exec(code.trim());
    return m && m[1] === letter ? list[Number(m[2]) - 1]?.id : undefined;
  };
  const teacherId = pick(input.teachers, "P", select.teacher), classId = pick(input.classes, "C", select.class);
  const roomId = pick(input.rooms, "S", select.room), targetRoom = pick(input.rooms, "S", target.room);
  const subject = select.subject?.trim() ? input.allocations.find(a => norm(a.subject) === norm(select.subject!))?.subject : null;
  const priority = parsed.data.priority.map(code => pick(input.teachers, "P", code));
  if ([teacherId, classId, roomId, targetRoom, subject, ...priority].includes(undefined)) return invalid;
  // Reducing gaps without naming anyone means every teacher.
  if (goal !== "reduce_gaps" && !teacherId && !classId && !roomId && !subject) return { status: "clarify", message: "Spune ce clasă, profesor, disciplină sau sală are orele pe care vrei să le schimbi." };
  return { status: "ok", message, request: { goal, ...(priority.length ? { priority: priority as string[] } : {}),
    select: { teacherId: teacherId!, classId: classId!, subject: subject ?? null, roomId: roomId!, day: select.day, periodFrom: select.period_from, periodTo: select.period_to },
    target: { days: target.days, avoidDays: target.avoid_days, periodFrom: target.period_from, periodTo: target.period_to, roomId: targetRoom! } } };
}
