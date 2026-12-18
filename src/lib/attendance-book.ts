import { addDays, displayMonday, weekSlotFor, type DutyAssignment } from "./duty-schedule";

export type BookOrder = "subject" | "teacher" | "teacher_grouped";
export interface BookPart { day: number; period: number; subject: string; teacher: string; className: string; classSort?: string }
export interface BookRow { period: number; className: string; subject: string; teacher: string }

export const BOOK_WEEKDAYS = ["LUNI", "MARȚI", "MIERCURI", "JOI", "VINERI"];

/** Ordinea disciplinelor din condica-model; restul urmează alfabetic. */
const SUBJECT_ORDER = ["romana", "engleza", "franceza", "germana", "matematica", "fizica", "chimie", "biologie", "istorie", "geografie", "socio", "logica", "psihologie", "economie", "filosofie", "informatica", "tic", "sport", "educatie fizica", "muzica", "desen", "arte", "religie", "dirigentie"];
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const subjectRank = (s: string) => { const n = norm(s); const i = SUBJECT_ORDER.findIndex((k) => n.includes(k)); return i < 0 ? SUBJECT_ORDER.length : i; };
const ro = (a: string, b: string) => a.localeCompare(b, "ro");

/** Zilele lucrătoare (luni–vineri) ale lunii, ca Y-M-D. */
export function monthWorkdays(year: number, month: number): string[] {
  const out: string[] = [];
  let d = `${year}-${String(month).padStart(2, "0")}-01`;
  while (Number(d.slice(5, 7)) === month) {
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (dow >= 1 && dow <= 5) out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

export const weekdayOf = (ymd: string) => new Date(`${ymd}T00:00:00Z`).getUTCDay();

/** Keep the four signature slots separate, even when a teacher serves both shifts. */
export function bookDutyNames(date: string, anchor: string, assignments: (Omit<DutyAssignment, "week_slot" | "shift"> & { week_slot: string; shift: string })[], names: Map<string, string>): string[] {
  const weekSlot = weekSlotFor(displayMonday(date), anchor);
  return (["morning", "afternoon"] as const).flatMap((shift) => [1, 2].map((position) => {
    const assignment = assignments.find((r) => r.week_slot === weekSlot && r.weekday === weekdayOf(date) && r.shift === shift && r.position === position);
    return assignment?.teacher_id ? names.get(assignment.teacher_id) ?? "" : "";
  }));
}

/** Both shifts include the director; blank rows frame the morning signature block. */
export function buildBookTableRows(lessons: BookRow[], dutyNames: string[] = [], order: BookOrder = "teacher"): string[][] {
  const lessonCells = (rows: BookRow[]) => rows.map((r) => [String(r.period), r.className, r.subject, r.teacher, ""]);
  const signature = (index: number) => ["", "", "Profesor de serviciu,", dutyNames[index] ?? "", ""];
  if (order === "teacher_grouped") return [
    ...lessonCells(lessons),
    ["", "", "", "", ""],
    signature(0), signature(1),
    ["", "", "Director,", "", ""],
    ["", "", "", "", ""],
    signature(2), signature(3),
    ["", "", "Director,", "", ""],
  ];
  return [
    ...lessonCells(lessons.filter((r) => r.period <= 6)),
    ["", "", "", "", ""],
    signature(0), signature(1),
    ["", "", "Director,", "", ""],
    ["", "", "", "", ""],
    ...lessonCells(lessons.filter((r) => r.period > 6)),
    signature(2), signature(3),
    ["", "", "Director,", "", ""],
  ];
}

/** Rândurile unei zile: un rând per profesor și oră, clasele (grupele) unite cu „/”. */
export function buildDayRows(parts: BookPart[], weekday: number, order: BookOrder): BookRow[] {
  const map = new Map<string, { row: BookRow; classes: { n: string; s: string }[] }>();
  for (const p of parts) {
    if (p.day !== weekday || !p.teacher?.trim()) continue;
    const key = `${p.period}|${p.teacher}|${p.subject}`;
    const cur = map.get(key) ?? { row: { period: p.period, className: "", subject: p.subject, teacher: p.teacher }, classes: [] };
    if (!cur.classes.some((c) => c.n === p.className)) cur.classes.push({ n: p.className, s: p.classSort ?? p.className });
    map.set(key, cur);
  }
  const rows = [...map.values()].map(({ row, classes }) => ({ ...row, className: classes.sort((a, b) => ro(a.s, b.s)).map((c) => c.n).join("/") }));
  if (order === "teacher_grouped") return rows.sort((a, b) =>
    ro(a.teacher, b.teacher) || a.period - b.period || ro(a.subject, b.subject) || ro(a.className, b.className));
  return rows.sort((a, b) => a.period - b.period || (order === "subject"
    ? subjectRank(a.subject) - subjectRank(b.subject) || ro(a.subject, b.subject) || ro(a.teacher, b.teacher)
    : ro(a.teacher, b.teacher) || ro(a.subject, b.subject)));
}
