import { bundlesFor, gapsFor, validateGeneration, type Bundle, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "./timetable-lab-generator";
import { applySubjectAlias } from "./schedule-aliases";
import { classGapList } from "./timetable-lab-workshop";

/** What the request is about now (where the lessons currently are). */
export interface ChangeSelect { teacherId: string | null; classId: string | null; subject: string | null; roomId: string | null; day: number | null; periodFrom: number | null; periodTo: number | null }
/** Where the selected lessons must end up. Empty = anywhere else. */
export interface ChangeTarget { days: number[]; avoidDays: number[]; periodFrom: number | null; periodTo: number | null; roomId: string | null }
export interface ChangeRequest { goal: "move" | "reduce_gaps"; select: ChangeSelect; target: ChangeTarget;
  /** Teachers whose gaps matter most when the whole timetable is optimised. */
  priority?: string[] }
export interface Position { day: number; period: number; room_ids: string[] }
export interface MoveStep { allocation_ids: string[]; occurrence: number; requested: boolean; from: Position; to: Position }
export interface ChangeVariant { moves: MoveStep[]; result: GenerationResult }
export interface ChangeProposals { variants: ChangeVariant[]; selected: number; message: string | null }

export const MAX_SELECTED = 12;
export const MAX_VARIANTS = 4;
const norm = (s: string) => applySubjectAlias(s.trim()).toLocaleLowerCase("ro");
const dayOf = (s: number) => Math.floor(s / 12) + 1;
const periodOf = (s: number) => s % 12 + 1;
const unique = <T,>(items: T[]) => [...new Set(items)];

interface Unit { key: string; b: Bundle; occurrence: number; slot: number; rooms: string[] }
interface Placement { unit: Unit; slot: number; rooms: string[] }
interface Candidate { main: Placement; extra: Placement[]; delta: number; focus: number; cost: number; opened: number }
interface Focus { kind: "teacher" | "class"; id: string }
interface Context { target: ChangeTarget; eject: boolean; locked: Set<string>; focus: Focus | null; guard: (unit: Unit, slot: number) => boolean }

/** Incremental occupancy of the proposal. Every accepted variant is still replayed by validateGeneration. */
class Board {
  private teacher = new Map<string, Map<number, Unit>>();
  private klass = new Map<string, Map<number, Unit>>();
  private load = new Map<string, number>();
  private rooms: Map<string, GeneratorInput["rooms"][number]>;
  private teachers: Map<string, GeneratorInput["teachers"][number]>;
  constructor(input: GeneratorInput) {
    this.rooms = new Map(input.rooms.map(r => [r.id, r]));
    this.teachers = new Map(input.teachers.map(t => [t.id, t]));
  }
  private weight(b: Bundle, i: number, id: string) { return this.rooms.get(id)!.room_type === "sport" ? b.activities[i].weight : 1; }
  private limit(id: string) { const r = this.rooms.get(id)!; return r.room_type === "sport" ? r.max_simultaneous_classes : 1; }
  put(u: Unit, slot: number, rooms: string[]) {
    u.slot = slot; u.rooms = rooms;
    for (const [m, ids] of [[this.teacher, u.b.teachers], [this.klass, u.b.classes]] as const) for (const id of ids) {
      if (!m.has(id)) m.set(id, new Map());
      m.get(id)!.set(slot, u);
    }
    rooms.forEach((id, i) => { const k = `${id}|${slot}`; this.load.set(k, (this.load.get(k) ?? 0) + this.weight(u.b, i, id)); });
  }
  take(u: Unit) {
    for (const id of u.b.teachers) this.teacher.get(id)?.delete(u.slot);
    for (const id of u.b.classes) this.klass.get(id)?.delete(u.slot);
    u.rooms.forEach((id, i) => { const k = `${id}|${u.slot}`; this.load.set(k, (this.load.get(k) ?? 0) - this.weight(u.b, i, id)); });
  }
  occupants(b: Bundle, slot: number): Unit[] {
    return unique([...b.teachers.map(id => this.teacher.get(id)?.get(slot)), ...b.classes.map(id => this.klass.get(id)?.get(slot))].filter((u): u is Unit => !!u));
  }
  /** Shift limits, teacher availability, overlaps and explicit day limits. */
  free(b: Bundle, slot: number): boolean {
    if (!b.slots.includes(slot) || this.occupants(b, slot).length) return false;
    return b.teachers.every(id => {
      const max = this.teachers.get(id)?.max_days;
      if (max == null) return true;
      const days = new Set([...(this.teacher.get(id)?.keys() ?? [])].map(dayOf));
      return days.has(dayOf(slot)) || days.size < max;
    });
  }
  roomsFor(b: Bundle, slot: number, want: string | null, preferred: string[]): string[] | null {
    const chosen: string[] = [], local = new Map<string, number>();
    const visit = (i: number): boolean => {
      if (i === b.activities.length) return true;
      const a = b.activities[i];
      const rank = (id: string) => id === want ? -2 : id === preferred[i] ? -1 : (a.costs.get(id) ?? 0);
      for (const id of [...a.rooms].sort((x, y) => rank(x) - rank(y))) {
        const w = this.weight(b, i, id);
        if ((this.load.get(`${id}|${slot}`) ?? 0) + (local.get(id) ?? 0) + w > this.limit(id)) continue;
        local.set(id, (local.get(id) ?? 0) + w); chosen[i] = id;
        if (visit(i + 1)) return true;
        local.set(id, local.get(id)! - w);
      }
      return false;
    };
    if (!visit(0)) return null;
    return want && !chosen.includes(want) ? null : [...chosen];
  }
  gaps(kind: "teacher" | "class", id: string): number {
    const days = new Map<number, number[]>();
    for (const s of (kind === "teacher" ? this.teacher : this.klass).get(id)?.keys() ?? []) days.set(dayOf(s), [...(days.get(dayOf(s)) ?? []), periodOf(s)]);
    return [...days.values()].reduce((n, p) => n + Math.max(...p) - Math.min(...p) + 1 - p.length, 0);
  }
}

const targetOk = (t: ChangeTarget, slot: number) => (!t.days.length || t.days.includes(dayOf(slot))) && !t.avoidDays.includes(dayOf(slot))
  && (t.periodFrom == null || periodOf(slot) >= t.periodFrom) && (t.periodTo == null || periodOf(slot) <= t.periodTo);
const hasTarget = (t: ChangeTarget) => !!(t.days.length || t.avoidDays.length || t.periodFrom != null || t.periodTo != null || t.roomId);
const entityMatch = (u: Unit, s: ChangeSelect) => u.b.rows.some(r => (!s.teacherId || r.draft_teacher_id === s.teacherId)
  && (!s.classId || r.draft_class_id === s.classId) && (!s.subject || norm(r.subject) === norm(s.subject)));
const placeMatch = (u: Unit, s: ChangeSelect) => (!s.roomId || u.rooms.includes(s.roomId)) && (s.day == null || dayOf(u.slot) === s.day)
  && (s.periodFrom == null || periodOf(u.slot) >= s.periodFrom) && (s.periodTo == null || periodOf(u.slot) <= s.periodTo);
const roomCost = (b: Bundle, rooms: string[]) => rooms.reduce((n, id, i) => n + (b.activities[i].costs.get(id) ?? 0), 0) / 100;
const position = (slot: number, rooms: string[]): Position => ({ day: dayOf(slot), period: periodOf(slot), room_ids: [...rooms] });

function bestSlot(board: Board, x: Unit, prefer: number, guard: Context["guard"]): { slot: number; rooms: string[] } | null {
  const origin = { slot: x.slot, rooms: x.rooms };
  let best: { slot: number; rooms: string[]; score: number } | null = null;
  for (const s of x.b.slots) {
    if (s === origin.slot || !guard(x, s) || !board.free(x.b, s)) continue;
    const rooms = board.roomsFor(x.b, s, null, origin.rooms); if (!rooms) continue;
    board.put(x, s, rooms);
    const score = x.b.teachers.reduce((n, id) => n + board.gaps("teacher", id), 0) + x.b.classes.reduce((n, id) => n + board.gaps("class", id) * 100, 0)
      + roomCost(x.b, rooms) - (s === prefer ? 0.25 : 0);
    board.take(x); x.slot = origin.slot; x.rooms = origin.rooms;
    if (!best || score < best.score) best = { slot: s, rooms, score };
  }
  return best;
}

/** Tries one destination; with `eject`, up to two blocking lessons are relocated. Leaves the board unchanged. */
function attempt(board: Board, u: Unit, slot: number, ctx: Context): Candidate | null {
  if (!u.b.slots.includes(slot) || !targetOk(ctx.target, slot)) return null;
  if (slot === u.slot && (!ctx.target.roomId || u.rooms.includes(ctx.target.roomId))) return null;
  const blockers = slot === u.slot ? [] : board.occupants(u.b, slot);
  if (blockers.length && (!ctx.eject || blockers.length > 2 || blockers.some(x => ctx.locked.has(x.key)))) return null;
  const teachers = unique([u, ...blockers].flatMap(x => x.b.teachers)), classes = unique([u, ...blockers].flatMap(x => x.b.classes));
  const total = () => teachers.reduce((n, id) => n + board.gaps("teacher", id), 0) + classes.reduce((n, id) => n + board.gaps("class", id), 0);
  const focus = () => ctx.focus ? board.gaps(ctx.focus.kind, ctx.focus.id) : 0;
  const classGaps = () => classes.map(id => board.gaps("class", id));
  const before = total(), focusBefore = focus(), classBefore = classGaps();
  const origin = { slot: u.slot, rooms: u.rooms }, origins = blockers.map(x => ({ slot: x.slot, rooms: x.rooms }));
  board.take(u); blockers.forEach(x => board.take(x));
  const placed: Unit[] = []; let candidate: Candidate | null = null;
  const rooms = board.free(u.b, slot) ? board.roomsFor(u.b, slot, ctx.target.roomId, origin.rooms) : null;
  if (rooms) {
    board.put(u, slot, rooms); placed.push(u);
    const extra: Placement[] = []; let ok = true;
    for (const x of blockers) {
      const best = bestSlot(board, x, origin.slot, ctx.guard);
      if (!best) { ok = false; break; }
      board.put(x, best.slot, best.rooms); placed.push(x); extra.push({ unit: x, slot: best.slot, rooms: best.rooms });
    }
    if (ok) candidate = { main: { unit: u, slot, rooms }, extra, delta: total() - before, focus: focus() - focusBefore,
      opened: classGaps().reduce((n, gaps, i) => n + Math.max(0, gaps - classBefore[i]), 0),
      cost: roomCost(u.b, rooms) + extra.reduce((n, p) => n + roomCost(p.unit.b, p.rooms), 0) };
  }
  placed.reverse().forEach(x => board.take(x));
  blockers.forEach((x, i) => board.put(x, origins[i].slot, origins[i].rooms));
  board.put(u, origin.slot, origin.rooms);
  return candidate;
}

type Applied = { unit: Unit; requested: boolean; from: { slot: number; rooms: string[] }; to: { slot: number; rooms: string[] } };
function apply(board: Board, c: Candidate): Applied[] {
  const all = [c.main, ...c.extra];
  const steps = all.map((p, i) => ({ unit: p.unit, requested: i === 0, from: { slot: p.unit.slot, rooms: p.unit.rooms }, to: { slot: p.slot, rooms: p.rooms } }));
  all.forEach(p => board.take(p.unit)); all.forEach(p => board.put(p.unit, p.slot, p.rooms));
  return steps;
}
function undo(board: Board, steps: Applied[]) {
  steps.forEach(s => board.take(s.unit)); steps.forEach(s => board.put(s.unit, s.from.slot, s.from.rooms));
}
function opensClassGap(input: GeneratorInput, before: GeneratedEntry[], after: GeneratedEntry[]): boolean {
  const perClass = (entries: GeneratedEntry[]) => classGapList(input, entries).reduce((m, g) => m.set(g.classId, (m.get(g.classId) ?? 0) + g.periods.length), new Map<string, number>());
  const old = perClass(before);
  return [...perClass(after)].some(([id, n]) => n > (old.get(id) ?? 0));
}
const ALL_SLOTS = Array.from({ length: 60 }, (_, s) => s);
const rank = (c: Candidate) => c.opened * 1000 + c.delta + c.extra.length * 0.5 + c.cost;

/**
 * Pure and deterministic: turns an interpreted request into several valid alternatives.
 * Lessons outside the request stay put, except at most two lessons swapped out of the way per move.
 * Never changes allocations, couplings or the given result.
 */
export function proposeChanges(input: GeneratorInput, result: GenerationResult, request: ChangeRequest, budgetMs = 2500): ChangeProposals {
  const none = (message: string, selected = 0): ChangeProposals => ({ variants: [], selected, message });
  if (validateGeneration(input, result.entries, result.complete).length) return none("Propunerea actuală are probleme. Recalculează orarul înainte de a cere variante.");
  const start = Date.now(), expired = () => Date.now() - start >= budgetMs;
  const byKey = new Map(result.entries.map(e => [`${e.allocation_id}|${e.occurrence}`, e]));
  const board = new Board(input), units: Unit[] = [];
  for (const b of bundlesFor(input)) for (let occurrence = 0; occurrence < b.hours; occurrence++) {
    const first = byKey.get(`${b.rows[0].id}|${occurrence}`); if (!first) continue;
    const rooms = b.activities.map(a => byKey.get(`${a.rows[0].id}|${occurrence}`)!.room_id);
    const unit: Unit = { key: `${b.id}|${occurrence}`, b, occurrence, slot: (first.day - 1) * 12 + first.period - 1, rooms };
    units.push(unit); board.put(unit, unit.slot, rooms);
  }
  const { select, target } = request;
  const solutions: Applied[][] = [];
  let selected = 0, focused: Focus | null = null;

  if (request.goal === "reduce_gaps") {
    const focus: Focus | null = select.teacherId ? { kind: "teacher", id: select.teacherId } : select.classId ? { kind: "class", id: select.classId } : null;
    if (!focus) return none("Spune pentru ce profesor sau pentru ce clasă vrei mai puține ferestre.");
    focused = focus;
    const pool = units.filter(u => entityMatch(u, select) && placeMatch(u, select));
    selected = pool.length;
    if (!pool.length) return none("Nu am găsit ore care să corespundă cererii.");
    if (!board.gaps(focus.kind, focus.id)) return none("Nu există ferestre de redus pentru această selecție.", selected);
    const moved = new Set<string>();
    const scan = () => {
      const ctx: Context = { target, eject: true, locked: moved, focus, guard: () => true };
      const found: Candidate[] = [];
      for (const u of pool) { if (moved.has(u.key)) continue; if (expired()) break; for (const s of ALL_SLOTS) { const c = attempt(board, u, s, ctx); if (c && c.focus < 0 && !c.opened) found.push(c); } }
      return found.sort((a, b) => a.focus - b.focus || rank(a) - rank(b));
    };
    const singles = scan();
    const snapshot = (c: Candidate) => { const steps = apply(board, c); undo(board, steps); return steps; };
    // A chain of improving moves first, then the best single moves as lighter alternatives.
    const chain: Applied[] = [];
    for (let i = 0, next = singles; i < 6 && next.length && !expired(); i++, next = scan()) {
      const steps = apply(board, next[0]); chain.push(...steps); steps.forEach(s => moved.add(s.unit.key));
    }
    undo(board, [...chain].reverse()); moved.clear();
    if (chain.length) solutions.push(chain);
    for (const c of singles.slice(0, 12)) solutions.push(snapshot(c));
  } else {
    const matching = units.filter(u => entityMatch(u, select) && placeMatch(u, select));
    selected = matching.length;
    if (!matching.length) return none("Nu am găsit ore care să corespundă cererii.");
    const todo = hasTarget(target) ? matching.filter(u => !(targetOk(target, u.slot) && (!target.roomId || u.rooms.includes(target.roomId)))) : matching;
    if (!todo.length) return none("Orele cerute respectă deja condiția.", selected);
    if (todo.length > MAX_SELECTED) return none(`Cererea privește ${todo.length} ore. Restrânge-o la cel mult ${MAX_SELECTED}, de exemplu la o zi, o clasă sau o disciplină.`, selected);
    todo.sort((a, b) => a.slot - b.slot);
    const locked = new Set(todo.map(u => u.key));
    // A lesson moved out of the way must not land where the request forbids lessons of the same teacher/class.
    const guard = (x: Unit, s: number) => !(hasTarget(target) && entityMatch(x, select)) || targetOk(target, s);
    let nodes = 0;
    const width = todo.length === 1 ? 8 : 3;
    const search = (i: number, steps: Applied[]) => {
      if (i === todo.length) { solutions.push([...steps]); return; }
      if (++nodes > 2500 || expired() || solutions.length >= 80) return;
      const u = todo[i];
      let options = ALL_SLOTS.flatMap(s => attempt(board, u, s, { target, eject: false, locked, focus: null, guard }) ?? []);
      if (options.filter(c => !c.opened).length < 3) {
        const direct = new Set(options.map(c => c.main.slot));
        options = [...options, ...ALL_SLOTS.flatMap(s => direct.has(s) ? [] : attempt(board, u, s, { target, eject: true, locked, focus: null, guard }) ?? [])];
      }
      for (const c of options.sort((a, b) => rank(a) - rank(b)).slice(0, width)) {
        const done = apply(board, c); done.forEach(s => locked.add(s.unit.key));
        search(i + 1, [...steps, ...done]);
        done.forEach(s => { if (!s.requested) locked.delete(s.unit.key); }); undo(board, done);
      }
    };
    search(0, []);
  }

  const seen = new Set<string>(), variants: ChangeVariant[] = [];
  for (const steps of solutions) {
    const signature = steps.map(s => `${s.unit.key}>${s.to.slot}>${s.to.rooms.join(",")}`).sort().join(";");
    if (seen.has(signature)) continue; seen.add(signature);
    const next = new Map<string, { day: number; period: number; room_id: string }>();
    for (const s of steps) s.unit.b.activities.forEach((a, i) => a.rows.forEach(r => next.set(`${r.id}|${s.unit.occurrence}`, { day: dayOf(s.to.slot), period: periodOf(s.to.slot), room_id: s.to.rooms[i] })));
    const entries: GeneratedEntry[] = result.entries.map(e => { const n = next.get(`${e.allocation_id}|${e.occurrence}`); return n ? { ...e, ...n } : e; });
    // Independent replay of every hard rule; a variant that fails is never shown.
    // A variant may never give a class a new free hour between lessons.
    if (validateGeneration(input, entries, result.complete).length || opensClassGap(input, result.entries, entries)) continue;
    variants.push({ result: { ...result, entries, teacherGaps: gapsFor(input, entries, "teacher"), classGaps: gapsFor(input, entries, "class") },
      moves: steps.map(s => ({ allocation_ids: s.unit.b.rows.map(r => r.id), occurrence: s.unit.occurrence, requested: s.requested, from: position(s.from.slot, s.from.rooms), to: position(s.to.slot, s.to.rooms) })) });
  }
  const rowById = new Map(input.allocations.map(a => [a.id, a]));
  const own = (v: ChangeVariant) => { // Ferestrele profesorului sau clasei pentru care s-a cerut reducerea.
    if (!focused) return 0;
    const days = new Map<number, Set<number>>();
    for (const e of v.result.entries) { const a = rowById.get(e.allocation_id)!; if ((focused.kind === "teacher" ? a.draft_teacher_id : a.draft_class_id) === focused.id) days.set(e.day, new Set([...(days.get(e.day) ?? []), e.period])); }
    return [...days.values()].reduce((n, p) => n + Math.max(...p) - Math.min(...p) + 1 - p.size, 0);
  };
  variants.sort((a, b) => own(a) - own(b) || a.result.teacherGaps + a.result.classGaps - b.result.teacherGaps - b.result.classGaps || a.moves.length - b.moves.length);
  if (!variants.length) return none("Nu am găsit nicio variantă care să respecte regulile obligatorii fără ferestre noi la clase. Încearcă o cerere mai puțin restrictivă sau mută ora de mână.", selected);
  return { variants: variants.slice(0, MAX_VARIANTS), selected, message: null };
}
