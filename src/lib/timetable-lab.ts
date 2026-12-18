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

/** Locuri presupuse într-o sală de clasă obișnuită, până când se completează numărul real. */
export const STANDARD_CAPACITY = 32;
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
    capacity: holdsWholeClass ? STANDARD_CAPACITY : null,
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
  return m || "A apărut o eroare. Încearcă din nou.";
}
