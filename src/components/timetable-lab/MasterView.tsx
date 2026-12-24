import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { activityKey, classGapList } from "@/lib/timetable-lab-workshop";
import type { GeneratedEntry, GeneratorInput } from "@/lib/timetable-lab-generator";
import { applySubjectAlias } from "@/lib/schedule-aliases";
import { allAlternationWeeks } from "@/lib/timetable-lab-allocations";
import { cn } from "@/lib/utils";

const DAYS = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];
const SHORT: Record<string, string> = {
  "biologie": "Bio", "chimie": "Chi", "dirigenție": "Dir", "educație fizică": "Ef", "educație muzicală": "Muz",
  "educație plastică": "Pla", "etică / tic": "Et/TIC", "fizică": "Fiz", "geografie": "Geo", "informatică": "Info",
  "istorie": "Ist", "limba engleză": "Eng", "limba franceză": "Fra", "limba germană": "Ger", "limba latină": "Lat",
  "limba română": "Rom", "matematică": "Mat", "religie": "Rel", "tic": "TIC", "științe socio umane": "Ssu",
};
export const shortSubject = (s: string) => { const full = applySubjectAlias(s.trim()); return SHORT[full.toLocaleLowerCase("ro")] ?? full.slice(0, 4); };
export const initials = (name: string) => name.split(/[\s-]+/).filter(Boolean).slice(0, 3).map(w => w[0].toLocaleUpperCase("ro")).join("");

/** Every hour of every class on one screen: classes on rows, the week on columns. */
export default function MasterView({ input, entries, disabled, dayFilter, draggedTeachers, onOpen, warnings = [], mode = "classes" }: {
  input: GeneratorInput; entries: GeneratedEntry[]; disabled: boolean; dayFilter: string;
  draggedTeachers: string[]; onOpen: (entry: GeneratedEntry) => void;
  warnings?: string[]; mode?: "classes" | "rooms";
}) {
  const roomMode = mode === "rooms";
  const resources = roomMode ? input.rooms.filter(r => r.use_in_timetable || entries.some(e => e.room_id === r.id)) : input.classes;
  const classes = new Map(input.classes.map(c => [c.id, c.name]));
  const [params, setParams] = useSearchParams();
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"], [role="listbox"]')) setFull(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", close); };
  }, [full]);
  const teacherId = input.teachers.some(t => t.id === params.get("atelier_teacher")) ? params.get("atelier_teacher")! : "toti";
  const allocations = useMemo(() => new Map(input.allocations.map(a => [a.id, a])), [input]);
  const teachers = useMemo(() => new Map(input.teachers.map(t => [t.id, t.name])), [input]);
  const rooms = useMemo(() => new Map(input.rooms.map(r => [r.id, r.name])), [input]);
  const weeks = useMemo(() => allAlternationWeeks(input.allocations, id => input.classes.findIndex(c => c.id === id)), [input]);
  const cells = useMemo(() => {
    const map = new Map<string, GeneratedEntry[]>();
    for (const e of entries) {
      const k = `${roomMode ? e.room_id : allocations.get(e.allocation_id)!.draft_class_id}|${e.day}|${e.period}`;
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return map;
  }, [entries, allocations, roomMode]);
  const gapCells = useMemo(() => new Set(classGapList(input, entries).flatMap(g => g.periods.map(p => `${g.classId}|${g.day}|${p}`))), [input, entries]);
  const teacherGapCells = useMemo(() => {
    const found: string[] = [];
    if (teacherId === "toti") return { count: 0 };
    for (let day = 1; day <= 5; day++) {
      const used = new Set(entries.filter(e => e.day === day && allocations.get(e.allocation_id)!.draft_teacher_id === teacherId).map(e => e.period));
      if (used.size) for (let p = Math.min(...used); p <= Math.max(...used); p++) if (!used.has(p)) found.push(`${DAYS[day - 1].toLocaleLowerCase("ro")} ora ${p}`);
    }
    return { count: found.length, text: found.join(", ") };
  }, [entries, allocations, teacherId]);
  const lastPeriod = Math.max(input.options.morningEnd, input.classes.some(c => c.shift !== 1) ? 12 : 0, ...entries.map(e => e.period));
  const periods = Array.from({ length: lastPeriod }, (_, i) => i + 1);
  const days = DAYS.map((name, i) => ({ name, day: i + 1 })).filter(d => dayFilter === "toate" || dayFilter === String(d.day));
  const marked = new Set([...draggedTeachers, ...(teacherId === "toti" ? [] : [teacherId])]);
  const wide = days.length === 1;

  return <div className={cn("space-y-2", full && "fixed inset-0 z-50 !m-0 flex flex-col bg-background p-2")} data-testid={roomMode ? "timetable-master-rooms" : "timetable-master"}>
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="w-full max-w-xs space-y-1"><Label htmlFor="master-teacher">Evidențiază un profesor</Label>
        <Select value={teacherId} onValueChange={v => setParams(p => { const n = new URLSearchParams(p); n.set("atelier_teacher", v); return n; }, { replace: true })}>
          <SelectTrigger id="master-teacher"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="toti">Niciunul</SelectItem>{input.teachers.map(t => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
        </Select></div>
      <Button variant="outline" size="sm" onClick={() => setFull(v => !v)}>{full ? <Minimize2 className="mr-2 h-4 w-4" /> : <Maximize2 className="mr-2 h-4 w-4" />}{full ? "Închide ecranul complet" : "Ecran complet"}</Button>
    </div>
    {teacherId !== "toti" && <p role="status" className="text-sm">{teacherGapCells.count ? `Ferestre: ${teacherGapCells.count} (${teacherGapCells.text}).` : "Profesorul nu are ferestre."}</p>}
    <p className="text-xs text-muted-foreground">{roomMode ? "Trage o oră pe rândul altei săli pentru a schimba sala. Pe aceeași coloană păstrezi ziua și ora; pe altă coloană muți și întregul cuplaj în timp, fără să schimbi sălile celorlalte grupe. O sală ocupată nu declanșează un schimb automat: primești avertismente și repari apoi. Pe telefon, ține apăsat înainte de a trage." : <>Trage o oră pe altă oră a aceleiași clase ca să le schimbi între ele, sau pe un loc liber ca să o muți. Mutările sunt permise chiar dacă încalcă reguli; repari apoi avertismentele. Apasă pe o oră pentru detalii și sală. Pe telefon, ține apăsat înainte de a trage.</>}</p>
    {full && warnings.length > 0 && <div role="status" aria-label="Reguli de reparat în Master" className="max-h-28 shrink-0 overflow-auto rounded-md border border-destructive/40 p-2 text-xs text-destructive"><p className="font-semibold">Reguli de reparat ({warnings.length})</p>{warnings.map(w => <p key={w}>{w}</p>)}</div>}
    {/* w-0 + min-w-full: the wide table scrolls inside its frame instead of stretching the page. */}
    <div data-testid="master-scroll" className={cn("w-0 min-w-full overflow-auto rounded-md border", full ? "min-h-0 flex-1" : "max-h-[75vh]")}>
      <table className="w-full border-separate border-spacing-0 text-[10px] leading-tight">
        <thead className="sticky top-0 z-20 bg-muted">
          <tr><th rowSpan={2} className="sticky left-0 z-30 border-b border-r bg-muted px-1 text-left">{roomMode ? "Sala" : "Clasa"}</th>{days.map(d => <th key={d.day} colSpan={periods.length} className="border-b border-r-2 border-r-foreground/40 py-1 text-xs font-semibold">{d.name}</th>)}</tr>
          <tr>{days.map(d => periods.map(p => <th key={`${d.day}-${p}`} className={cn("border-b border-r py-0.5 font-medium", p === lastPeriod && "border-r-2 border-r-foreground/40")}>{p}</th>))}</tr>
        </thead>
        <tbody>
          {resources.map(c => <tr key={c.id} data-testid={`${roomMode ? "master-room-row" : "master-row"}-${c.id}`}>
            <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-b border-r bg-background px-1 text-left text-xs font-semibold">{c.name}</th>
            {days.map(d => periods.map(p => {
              const k = `${c.id}|${d.day}|${p}`, here = cells.get(k) ?? [];
              const shift = input.classes.find(x => x.id === c.id)?.shift;
              const allowed = roomMode || (shift === 1 ? p <= input.options.morningEnd : p >= input.options.afternoonStart);
              // Keep independent lessons individually movable when manual work creates an overlap.
              const groups = [...new Set(here.map(e => `${roomMode ? activityKey(input, e) : allocations.get(e.allocation_id)!.link_id ?? e.allocation_id}|${e.occurrence}`))]
                .map(key => here.filter(e => `${roomMode ? activityKey(input, e) : allocations.get(e.allocation_id)!.link_id ?? e.allocation_id}|${e.occurrence}` === key));
              return <Cell key={k} classId={roomMode ? undefined : c.id} roomId={roomMode ? c.id : undefined} day={d.day} period={p} disabled={disabled}
                className={cn(!allowed && "bg-muted/60", !roomMode && gapCells.has(k) && "bg-destructive/20", p === lastPeriod && "border-r-2 border-r-foreground/40")}>
                {groups.map(found => {
                  // la alternanță, „X/Y” înseamnă săptămâna A / săptămâna B
                  const group = [...found].sort((a, b) => (weeks.get(a.allocation_id) ?? "").localeCompare(weeks.get(b.allocation_id) ?? ""));
                  const rows = group.map(e => allocations.get(e.allocation_id)!);
                  const alternating = rows.some(a => weeks.has(a.id));
                  const teacherIds = [...new Set(rows.map(a => a.draft_teacher_id!))];
                  const subject = [...new Set(rows.map(a => shortSubject(a.subject)))].join("/");
                  return <Chip key={`${group[0].allocation_id}-${group[0].occurrence}`} id={`master-${c.id}-${group[0].allocation_id}-${group[0].occurrence}`} entry={group[0]} disabled={disabled} onClick={() => onOpen(group[0])}
                  label={`Mută ${[...new Set(rows.map(a => a.subject))].join("/")}, ${d.name}, ora ${p}, ${c.name}, ${teacherIds.map(id => teachers.get(id) ?? "—").join(" / ")}`}
                  title={group.map(e => { const a = allocations.get(e.allocation_id)!; const week = weeks.get(a.id); return `${week ? `Săpt. ${week}: ` : ""}${roomMode && week ? `${classes.get(a.draft_class_id) ?? "—"} · ` : ""}${a.subject} · ${teachers.get(a.draft_teacher_id!) ?? "—"} · ${rooms.get(e.room_id) ?? "—"}${a.link_id && !week ? " · cuplaj" : ""}`; }).join("\n")}
                  className={cn(wide && "min-w-[3.5rem]", marked.size && teacherIds.some(id => marked.has(id)) ? "border-primary bg-primary text-primary-foreground" : "border-primary/25 bg-primary/5", marked.size && !teacherIds.some(id => marked.has(id)) && "opacity-60")}>
                  {roomMode && <span className="block truncate font-semibold">{[...new Set(rows.map(a => classes.get(a.draft_class_id) ?? "—"))].join("/")}</span>}
                  <span className="block truncate font-semibold">{subject}</span>
                  {alternating && <span className="block font-semibold">A/B</span>}
                  <span className="block truncate opacity-80">{teacherIds.map(id => initials(teachers.get(id) ?? "")).join("/")}</span>
                  {!roomMode && <span className="block truncate opacity-80">{[...new Set(group.map(e => rooms.get(e.room_id) ?? "—"))].join("/")}</span>}
                </Chip>; })}
              </Cell>;
            }))}
          </tr>)}
        </tbody>
      </table>
    </div>
  </div>;
}

function Cell({ classId, roomId, day, period, disabled, className, children }: { classId?: string; roomId?: string; day: number; period: number; disabled: boolean; className: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `master-${roomId ? "room-" + roomId : classId}-${day}-${period}`, data: { classId, roomId, day, period }, disabled });
  return <td ref={setNodeRef} data-testid={`master-${roomId ? "room-slot-" + roomId : "slot-" + classId}-${day}-${period}`} className={cn("h-8 min-w-[2.4rem] max-w-[4.5rem] border-b border-r p-px align-middle", className, isOver && "bg-accent ring-2 ring-inset ring-primary")}>{children}</td>;
}
function Chip({ id, entry, disabled, label, title, className, onClick, children }: { id: string; entry: GeneratedEntry; disabled: boolean; label: string; title: string; className: string; onClick: () => void; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data: { entry }, disabled });
  return <button {...attributes} {...listeners} ref={setNodeRef} type="button" disabled={disabled} onClick={onClick} aria-label={label} title={title} style={{ touchAction: "manipulation", opacity: isDragging ? 0.35 : undefined }}
    className={cn("w-full min-w-0 select-none rounded-sm border px-0.5 py-px text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60", className)}>{children}</button>;
}
