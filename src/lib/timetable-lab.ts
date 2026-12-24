// Laborator orar: configurarea sălilor și a claselor pentru o variantă de lucru,
// separată de orarul real. Valorile inițiale se deduc din orarul existent.

export type RoomType = "standard" | "small_group" | "laboratory" | "it_lab" | "sport" | "other";

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  standard: "Sală de clasă",
  small_group: "Sală mică (grupe)",
  laboratory: "Laborator",
  it_lab: "Laborator informatică",
  sport: "Sport",
  other: "Alt spațiu",
};
export const ROOM_TYPES = Object.keys(ROOM_TYPE_LABELS) as RoomType[];

export const SHIFT_LABELS: Record<number, string> = { 1: "Dimineață", 2: "După-amiază" };

/** Locuri de pornire: săli numerotate, Amfiteatru, laboratoare, Info și AEL. */
export const STANDARD_CAPACITY = 35;
/** Locuri de pornire pentru celelalte spații (cabinete, bibliotecă etc.). */
export const SMALL_ROOM_CAPACITY = 20;
/** Săli despre care se știe că au alt număr de locuri decât cel obișnuit. */
const KNOWN_CAPACITY: Record<string, number> = { "sala 12": 28 };

/** Numărul de locuri de la care pornește o sală; se ajustează apoi din interfață. La sport contează numărul de clase, nu locurile. */
export function defaultCapacity(name: string, room_type: RoomType): number | null {
  const n = key(name);
  if (n in KNOWN_CAPACITY) return KNOWN_CAPACITY[n];
  if (room_type === "sport") return null;
  if (room_type === "standard" || room_type === "laboratory" || /^(info|ael)/.test(n)) return STANDARD_CAPACITY;
  return SMALL_ROOM_CAPACITY;
}
/** Sub această pondere din orele săptămânii, clasa nu are de fapt o sală a ei. */
export const BASE_ROOM_MIN_SHARE = 0.25;
/** Clasele de după-amiază încep cel mai devreme la ora a 4-a. */
export const AFTERNOON_FIRST_PERIOD = 4;

const SEP = " / ";
const key = (s: string) => s.trim().toLowerCase();

export function inferRoomType(name: string): RoomType {
  const n = key(name);
  if (/sport/.test(n)) return "sport";
  if (/^(info|ecdl|ael)/.test(n)) return "it_lab";
  if (/^lab/.test(n)) return "laboratory";
  if (/^cabinet|^bibliotec/.test(n)) return "small_group";
  if (/^sala \d+$/.test(n) || /^amfiteatru$/.test(n)) return "standard";
  return "other";
}

export interface DraftRoomSeed {
  source_room_id: string | null;
  name: string;
  room_type: RoomType;
  capacity: number | null;
  max_simultaneous_classes: number;
  allows_floating: boolean;
  use_in_timetable: boolean;
}

/** Valorile de pornire ale unei săli; toate pot fi schimbate apoi din interfață. */
export function seedRoom(room: { id: string | null; name: string }, usedInTimetable: boolean): DraftRoomSeed {
  const room_type = inferRoomType(room.name);
  const holdsWholeClass = room_type === "standard" || room_type === "laboratory";
  return {
    source_room_id: room.id,
    name: room.name.trim(),
    room_type,
    capacity: defaultCapacity(room.name, room_type),
    max_simultaneous_classes: key(room.name) === "sala de sport" ? 2 : 1,
    allows_floating: holdsWholeClass,
    use_in_timetable: usedInTimetable,
  };
}

export interface TimetableLesson { class_id: string; period: number; room: string | null }
export interface DraftClassSeed { class_id: string; shift: 1 | 2; is_floating: boolean; base_room_name: string | null }

/** Sălile în care apare măcar o oră din orar (inclusiv la orele pe grupe). */
export function roomsUsedInTimetable(lessons: TimetableLesson[]): Set<string> {
  const used = new Set<string>();
  for (const l of lessons) for (const r of (l.room ?? "").split(SEP)) if (r.trim()) used.add(key(r));
  return used;
}

/**
 * Deduce din orarul existent schimbul, sala de bază și clasele fără sală proprie.
 * O sală este sală de bază pentru cel mult o clasă pe schimb; are prioritate clasa
 * care stă cele mai multe ore în ea. Orele pe grupe nu contează la sala de bază.
 */
export function inferClassSetup(classIds: string[], lessons: TimetableLesson[], knownRooms?: Iterable<string>): DraftClassSeed[] {
  // doar sălile care există în variantă pot fi săli de bază; restul orelor contează în continuare la schimb
  const known = knownRooms ? new Set([...knownRooms].map(key)) : null;
  const stats = new Map<string, { total: number; minPeriod: number; rooms: Map<string, { name: string; hours: number }> }>();
  for (const id of classIds) stats.set(id, { total: 0, minPeriod: Infinity, rooms: new Map() });
  for (const l of lessons) {
    const s = stats.get(l.class_id);
    if (!s) continue;
    s.total += 1;
    s.minPeriod = Math.min(s.minPeriod, l.period);
    const room = (l.room ?? "").trim();
    if (!room || room.includes("/")) continue;
    const cur = s.rooms.get(key(room)) ?? { name: room, hours: 0 };
    cur.hours += 1;
    s.rooms.set(key(room), cur);
  }

  const prepared = classIds.map((class_id) => {
    const s = stats.get(class_id)!;
    const minHours = s.total * BASE_ROOM_MIN_SHARE;
    const strong = [...s.rooms.values()].filter((r) => r.hours >= minHours && r.hours > 0);
    const candidates = strong.filter((r) => !known || known.has(key(r.name)))
      .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name, "ro", { numeric: true }));
    const shift: 1 | 2 = s.total > 0 && s.minPeriod >= AFTERNOON_FIRST_PERIOD ? 2 : 1;
    return { class_id, shift, hasLessons: s.total > 0, hasStrongRoom: strong.length > 0, candidates };
  });

  const taken = new Set<string>();
  const baseRoom = new Map<string, string | null>();
  const byStrongestClaim = [...prepared].sort((a, b) => (b.candidates[0]?.hours ?? 0) - (a.candidates[0]?.hours ?? 0));
  for (const c of byStrongestClaim) {
    const free = c.candidates.find((r) => !taken.has(`${c.shift}|${key(r.name)}`));
    if (free) taken.add(`${c.shift}|${key(free.name)}`);
    baseRoom.set(c.class_id, free?.name ?? null);
  }

  return prepared.map((c) => ({
    class_id: c.class_id,
    shift: c.shift,
    // fără nicio sală în care să stea măcar un sfert din ore => clasă fără sală proprie
    is_floating: c.hasLessons && !c.hasStrongRoom,
    base_room_name: baseRoom.get(c.class_id) ?? null,
  }));
}

export interface SetupRoom {
  id: string; name: string; room_type: RoomType; capacity: number | null;
  max_simultaneous_classes: number; allows_floating: boolean; use_in_timetable: boolean;
}
export interface SetupClass {
  class_id: string; name: string; shift: number; is_floating: boolean;
  base_room_id: string | null; student_count: number | null;
}
export interface SetupIssue { level: "error" | "warning"; text: string }

/** Ce mai are de lămurit cel care face orarul înainte de pasul următor. */
export function checkSetup(rooms: SetupRoom[], classes: SetupClass[]): SetupIssue[] {
  const issues: SetupIssue[] = [];
  const roomById = new Map(rooms.map((r) => [r.id, r]));

  for (const c of classes) {
    const room = c.base_room_id ? roomById.get(c.base_room_id) : null;
    if (!c.is_floating && !room) {
      issues.push({ level: "error", text: `${c.name}: nu are sală de bază și nici nu este marcată „fără sală proprie”.` });
    }
    if (room && !room.use_in_timetable) {
      issues.push({ level: "error", text: `${c.name}: sala de bază ${room.name} este scoasă din orar.` });
    }
    if (room && room.capacity != null && c.student_count != null && c.student_count > room.capacity) {
      // avertizare, nu eroare: numărul de locuri pornește de la o valoare presupusă
      issues.push({ level: "warning", text: `${c.name}: ${c.student_count} elevi, dar ${room.name} are ${room.capacity} locuri.` });
    }
  }

  for (const shift of [1, 2]) {
    const inShift = classes.filter((c) => c.shift === shift);
    const floating = inShift.filter((c) => c.is_floating);
    if (!floating.length) continue;
    const hosts = rooms.filter((r) => r.use_in_timetable && r.allows_floating);
    if (!hosts.length) {
      issues.push({ level: "error", text: `${SHIFT_LABELS[shift]}: ${floating.length} clase fără sală proprie, dar nicio sală nu le poate primi.` });
    }
  }

  for (const r of rooms) {
    if (r.use_in_timetable && r.capacity == null && r.room_type !== "sport") {
      issues.push({ level: "warning", text: `${r.name}: numărul de locuri nu este completat.` });
    }
  }
  return issues;
}

/** Mesaj pe înțelesul utilizatorului pentru regulile verificate de baza de date. */
export function labErrorMessage(e: { code?: string; message?: string }): string {
  const m = e.message ?? "";
  if (m.includes("timetable_draft_classes_room_shift_key")) return "Sala este deja sală de bază pentru altă clasă din același schimb.";
  if (m.includes("timetable_draft_rooms_name_key")) return "Există deja o sală cu acest nume în această variantă.";
  if (m.includes("timetable_draft_classes_floating_no_room")) return "O clasă fără sală proprie nu poate avea sală de bază.";
  if (m.includes("timetable_draft_teachers_days_valid")) return "Profesorul trebuie să aibă cel puțin o zi bifată.";
  if (m.includes("timetable_draft_teachers_interval_valid")) return "Prima oră nu poate fi după ultima oră.";
  if (m.includes("timetable_draft_teachers_placeholder_key")) return "Există deja un post cu această denumire în variantă.";
  if (m.includes("timetable_draft_teachers_draft_id_teacher_id_key")) return "Profesorul este deja în această variantă.";
  if (m.includes("timetable_draft_allocations_hours_valid")) return "Numărul de ore trebuie să fie între 1 și 20.";
  if (m.includes("timetable_draft_placeholder_not_found")) return "Postul nu mai există în această variantă.";
  if (m.includes("timetable_draft_person_not_found")) return "Persoana aleasă nu a fost găsită.";
  if (m.includes("timetable_draft_link_hours_differ")) return "Orele cuplate trebuie să aibă același număr de ore pe săptămână.";
  if (m.includes("timetable_draft_alternation_invalid")) return "Aceste ore nu pot alterna: e nevoie de o clasă sau o pereche de clase, cu aceleași două discipline și același profesor la fiecare disciplină.";
  if (m.includes("timetable_draft_link_too_few")) return "Alege cel puțin o disciplină cu care să fie cuplată.";
  if (m.includes("timetable_draft_allocation_not_found")) return "Una dintre discipline nu mai există în încadrări. Reîncarcă pagina.";
  if (m.includes("timetable_draft_room_rules_subject_key")) return "Există deja o regulă pentru această disciplină și aceste ore.";
  if (m.includes("timetable_draft_room_rule_no_rooms")) return "Alege cel puțin o sală principală.";
  if (m.includes("timetable_draft_room_rule_not_found")) return "Regula nu mai există în această variantă.";
  if (m.includes("timetable_draft_not_found")) return "Varianta nu a fost găsită.";
  return m || "A apărut o eroare. Încearcă din nou.";
}

// ---- Profesori: în câte zile se grupează orele ----

/** De la acest număr de ore pe săptămână, profesorul este considerat disponibil în toate cele 5 zile. */
export const FULL_NORM_HOURS = 20;
/** Peste atâtea ore într-o zi, programul unui profesor este semnalat ca prea încărcat. */
export const HEAVY_DAY_HOURS = 7;
const WEEK_DAYS = 5;
const LAST_PERIOD = 12;

/**
 * Zilele în care se grupează orele unui profesor când nu se știe programul lui real:
 * normă întreagă => 5 zile; mai puține ore => cât mai puține zile (are ore și în altă parte).
 * Repere: 6 ore => 1–2 zile, 10 ore => 2–3 zile.
 */
export function suggestedTeachingDays(hours: number): { min: number; max: number } {
  if (!(hours > 0)) return { min: 0, max: 0 };
  if (hours >= FULL_NORM_HOURS) return { min: WEEK_DAYS, max: WEEK_DAYS };
  return { min: Math.min(WEEK_DAYS, Math.ceil(hours / 6)), max: Math.min(WEEK_DAYS, Math.ceil(hours / 4)) };
}

export interface SetupTeacher {
  id: string; name: string; weekly_hours: number;
  /** post fără persoană (profesor suplinitor), căruia i se atribuie cineva mai târziu */
  is_placeholder?: boolean;
  /** null = se aplică regula automată */
  max_days: number | null;
  available_days: number[];
  first_period: number | null; last_period: number | null;
}

/** Intervalul de zile folosit de generator: alegerea făcută de mână sau regula automată, în limita zilelor bifate. */
export function teacherDayPlan(t: Pick<SetupTeacher, "weekly_hours" | "max_days" | "available_days">): { min: number; max: number } {
  const suggested = suggestedTeachingDays(t.weekly_hours);
  const max = Math.min(t.max_days ?? suggested.max, t.available_days.length);
  return { min: Math.min(suggested.min, max), max };
}

export function daysLabel({ min, max }: { min: number; max: number }): string {
  if (max === 0) return "—";
  const unit = max === 1 ? "zi" : "zile";
  return min === max ? `${max} ${unit}` : `${min}–${max} ${unit}`;
}

/** Ce este de lămurit la profesori înainte de pasul următor. */
export function checkTeachers(teachers: SetupTeacher[]): SetupIssue[] {
  if (!teachers.length) return [{ level: "warning", text: "Profesorii nu au fost preluați încă în această variantă." }];
  const issues: SetupIssue[] = [];
  for (const t of teachers) {
    if (t.weekly_hours <= 0) {
      issues.push({ level: "warning", text: `${t.name}: nu are ore completate.` });
      continue;
    }
    const days = teacherDayPlan(t).max;
    const perDay = (t.last_period ?? LAST_PERIOD) - (t.first_period ?? 1) + 1;
    const unit = days === 1 ? "zi" : "zile";
    if (t.weekly_hours > days * perDay) {
      issues.push({ level: "error", text: `${t.name}: ${t.weekly_hours} ore nu încap în ${days} ${unit} cu cel mult ${perDay} ore pe zi.` });
    } else if (t.weekly_hours > days * HEAVY_DAY_HOURS) {
      issues.push({ level: "warning", text: `${t.name}: ${t.weekly_hours} ore în ${days} ${unit} înseamnă peste ${HEAVY_DAY_HOURS} ore pe zi.` });
    }
  }
  return issues;
}
