// Laborator orar: reguli de săli pe discipline (în ce săli se țin orele unei discipline)
// și verificările legate de ele. Disciplinele fără regulă se țin în sala clasei.
import { applySubjectAlias } from "@/lib/schedule-aliases";
import type { SetupIssue, SetupRoom } from "@/lib/timetable-lab";
import type { AllocationRow } from "@/lib/timetable-lab-allocations";

/** La ce ore ale disciplinei se aplică regula. */
export type LessonKind = "any" | "whole" | "group";

export const LESSON_KIND_LABELS: Record<LessonKind, string> = {
  any: "Toate orele",
  whole: "Orele cu toată clasa",
  group: "Orele pe grupe",
};
export const LESSON_KINDS = Object.keys(LESSON_KIND_LABELS) as LessonKind[];

export interface RoomRule {
  id: string; subject: string; lesson_kind: LessonKind;
  /** true = doar în sălile regulii; false = de preferat acolo, altfel în sala clasei */
  is_strict: boolean;
  room_ids: string[];
  /** săli folosite doar când cele principale sunt ocupate */
  reserve_room_ids: string[];
}
export type RoomRuleDraft = Omit<RoomRule, "id">;

const norm = (s: string) => applySubjectAlias(s.trim()).toLowerCase();
const roomKey = (s: string) => s.trim().toLowerCase();

export const GENERAL_ROOM_PREFERENCES = [
  "Mansarda: Dirigenție → Științe socio umane → Limba germană, în această ordine.",
  "Biblioteca: de preferat grupe de limbi străine; secundar, Dirigenție.",
];
const plain = (s: string) => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Negative costs are soft preferences, never mandatory rooms. Explicit rules take precedence. */
export function generalRoomPreference(a: Pick<AllocationRow, "subject" | "is_group">, room: Pick<SetupRoom, "name">): number {
  const subject = plain(a.subject), name = plain(room.name).replace(/^sala\s+/, "");
  const homeroom = subject === "dirigentie";
  const german = /^(limba )?germana$/.test(subject);
  const language = /^(limba )?(engleza|franceza|germana|spaniola|italiana|rusa|chineza|japoneza|portugheza)$/.test(subject);
  if (name === "mansarda") return homeroom ? -12 : subject === "stiinte socio umane" ? -8 : german ? -4 : 0;
  if (name === "biblioteca") return a.is_group && language ? -6 : homeroom ? -2 : 0;
  return 0;
}

/** Add general alternatives only when active and large enough for a known whole-class size. */
export function generalPreferredRooms(a: Pick<AllocationRow, "subject" | "is_group">, rooms: SetupRoom[], students: number | null): SetupRoom[] {
  return rooms.filter(r => r.use_in_timetable && generalRoomPreference(a, r) < 0
    && (a.is_group || !students || r.capacity == null || r.capacity >= students));
}

/** Regula care se aplică unei încadrări: cea pentru felul orei (cu toată clasa / pe grupe) are întâietate față de „toate orele”. */
export function roomRuleFor(a: Pick<AllocationRow, "subject" | "is_group">, rules: RoomRule[]): RoomRule | null {
  const subject = norm(a.subject);
  const own = rules.filter((r) => norm(r.subject) === subject);
  return own.find((r) => r.lesson_kind === (a.is_group ? "group" : "whole")) ?? own.find((r) => r.lesson_kind === "any") ?? null;
}

/** Laboratoarele mari de informatică, în care încape o clasă întreagă. */
const LARGE_IT_LABS = ["info", "ael"];
/** Laboratoarele pentru orele pe grupe de la clasele de intensiv. */
const GROUP_IT_LABS = ["info1", "info2"];

/**
 * Regulile obișnuite ale liceului, propuse pentru sălile care există în variantă:
 * TIC doar în laboratoarele mari; laboratorul de informatică pe grupe doar în Info1 și Info2, cu AEL și Info ca rezervă;
 * teoria de informatică de preferat în laboratoarele mari, altfel în sala clasei; educația fizică doar în spațiile de sport.
 * Nu propune o regulă care există deja pentru aceeași disciplină și același fel de ore.
 */
export function proposeDefaultRoomRules(rooms: SetupRoom[], existing: Pick<RoomRule, "subject" | "lesson_kind">[]): RoomRuleDraft[] {
  const usable = rooms.filter((r) => r.use_in_timetable);
  const byName = (names: string[]) => names.flatMap((n) => usable.filter((r) => roomKey(r.name) === n).map((r) => r.id));
  const large = byName(LARGE_IT_LABS);
  const group = byName(GROUP_IT_LABS);
  const sport = usable.filter((r) => r.room_type === "sport").map((r) => r.id);
  const all: RoomRuleDraft[] = [
    { subject: "TIC", lesson_kind: "any", is_strict: true, room_ids: large, reserve_room_ids: [] },
    { subject: "Informatică", lesson_kind: "group", is_strict: true, room_ids: group, reserve_room_ids: large },
    { subject: "Informatică", lesson_kind: "whole", is_strict: false, room_ids: large, reserve_room_ids: [] },
    { subject: "Educație fizică", lesson_kind: "any", is_strict: true, room_ids: sport, reserve_room_ids: [] },
  ];
  const have = new Set(existing.map((r) => `${norm(r.subject)}|${r.lesson_kind}`));
  return all.filter((r) => r.room_ids.length > 0 && !have.has(`${norm(r.subject)}|${r.lesson_kind}`));
}

/** Regula pe scurt, pentru afișare lângă o încadrare. */
export function describeRoomRule(rule: RoomRule, roomName: (id: string) => string | undefined): string {
  const names = (ids: string[]) => ids.map(roomName).filter(Boolean).join(", ");
  const main = names(rule.room_ids) || "—";
  const reserve = names(rule.reserve_room_ids);
  const where = reserve ? `${main} (rezervă: ${reserve})` : main;
  return rule.is_strict ? `doar în ${where}` : `de preferat în ${where}; altfel în sala clasei`;
}

const ruleName = (r: Pick<RoomRule, "subject" | "lesson_kind">) =>
  (r.lesson_kind === "any" ? r.subject : `${r.subject} (${LESSON_KIND_LABELS[r.lesson_kind].toLowerCase()})`);

/** Ce este de lămurit la regulile de săli înainte de generare. */
export function checkRoomRules(
  rules: RoomRule[],
  rooms: SetupRoom[],
  allocations: AllocationRow[],
  classes: { id: string; name: string; student_count: number | null }[],
): SetupIssue[] {
  const issues: SetupIssue[] = [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const usableRooms = (rule: RoomRule) =>
    [...rule.room_ids, ...rule.reserve_room_ids].map((id) => roomById.get(id)).filter((r): r is SetupRoom => !!r && r.use_in_timetable);

  for (const rule of rules) {
    if (!usableRooms(rule).length) {
      issues.push({ level: "error", text: `Regula de săli pentru ${ruleName(rule)}: nicio sală aleasă nu este folosită în orar.` });
    }
  }

  // disciplinele care la noi au mereu o regulă: fără ea, orele ar ajunge în sala clasei
  for (const missing of proposeDefaultRoomRules(rooms, rules)) {
    const kindMatches = (a: AllocationRow) => missing.lesson_kind === "any" || (missing.lesson_kind === "group") === a.is_group;
    if (allocations.some((a) => norm(a.subject) === norm(missing.subject) && kindMatches(a) && !roomRuleFor(a, rules))) {
      issues.push({
        level: missing.is_strict ? "error" : "warning",
        text: `${ruleName(missing)}: nu are regulă de săli, deci orele ar fi puse în sala clasei. Adaugă regulile obișnuite din fila „Reguli săli”.`,
      });
    }
  }

  const strictOf = (a: AllocationRow) => {
    const rule = roomRuleFor(a, rules);
    return rule?.is_strict ? rule : null;
  };

  // orele ținute în același timp au nevoie de câte un loc fiecare în sălile regulii
  const byLink = new Map<string, AllocationRow[]>();
  for (const a of allocations) if (a.link_id) byLink.set(a.link_id, [...(byLink.get(a.link_id) ?? []), a]);
  for (const group of byLink.values()) {
    const perRule = new Map<RoomRule, AllocationRow[]>();
    for (const a of group) {
      const rule = strictOf(a);
      if (rule) perRule.set(rule, [...(perRule.get(rule) ?? []), a]);
    }
    for (const [rule, rows] of perRule) {
      const places = usableRooms(rule).reduce((sum, r) => sum + r.max_simultaneous_classes, 0);
      if (places > 0 && rows.length > places) {
        const names = [...new Set(rows.map((a) => classById.get(a.draft_class_id)?.name ?? "—"))].join(", ");
        issues.push({
          level: "error",
          text: `${ruleName(rule)}: ${names} au ${rows.length} ore în același timp, dar sălile regulii primesc cel mult ${places}.`,
        });
      }
    }
  }

  // o clasă întreagă trebuie să încapă în măcar una dintre sălile obligatorii
  const tooSmall = new Set<string>();
  for (const a of allocations) {
    if (a.is_group) continue;
    const rule = strictOf(a);
    const students = classById.get(a.draft_class_id)?.student_count;
    if (!rule || !students) continue;
    const sized = usableRooms(rule).filter((r) => r.room_type !== "sport");
    if (!sized.length || sized.some((r) => r.capacity == null || r.capacity >= students)) continue;
    const key = `${a.draft_class_id}|${rule.id}`;
    if (tooSmall.has(key)) continue;
    tooSmall.add(key);
    const biggest = Math.max(...sized.map((r) => r.capacity ?? 0));
    issues.push({
      level: "warning",
      text: `${classById.get(a.draft_class_id)?.name}: ${students} elevi la ${a.subject}, dar cea mai mare sală din regulă are ${biggest} locuri.`,
    });
  }
  return issues;
}
