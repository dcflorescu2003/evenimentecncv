import { allAlternationWeeks } from "@/lib/timetable-lab-allocations";
import { DndContext, DragOverlay, MouseSensor, PointerSensor, TouchSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin, type DragEndEvent } from "@dnd-kit/core";
import { toast } from "sonner";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AssistantPanel from "./AssistantPanel";
import MasterView from "./MasterView";
import { activityKey, classGapList, classGapText, coupledEntries, newClassGaps, previewMasterDrop, previewMasterRoomDrop, previewMove } from "@/lib/timetable-lab-workshop";
import { validateGeneration, type GeneratedEntry, type GenerationResult, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const DAYS = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];
export default function WorkshopView({ draftId, input, result, disabled, onChange }: {
  draftId: string; input: GeneratorInput; result: GenerationResult; disabled: boolean; onChange: (result: GenerationResult) => void;
}) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("atelier_view");
  const view = requested === "profesor" || requested === "sala" || requested === "master" || requested === "master_sali" ? requested : "clasa";
  const isMaster = view === "master" || view === "master_sali";
  const choices = view === "clasa" || view === "master" ? input.classes : view === "profesor" ? input.teachers : input.rooms;
  const selectedId = choices.some(x => x.id === params.get("atelier_id")) ? params.get("atelier_id")! : choices[0]?.id ?? "";
  const selectedName = choices.find(x => x.id === selectedId)?.name;
  const dayFilter = params.get("atelier_day") ?? "toate";
  const changeParam = (key: string, value: string) => setParams(p => { const n = new URLSearchParams(p); n.set(key, value); return n; }, { replace: true });
  const pointer = useSensor(PointerSensor, { activationConstraint: { distance: 6 } });
  // The master grid is scrolled by touch, so dragging there starts with a long press.
  const mouse = useSensor(MouseSensor, { activationConstraint: { distance: 4 } });
  const touch = useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } });
  // Always two arguments: useSensors memoises on the argument list, which must keep its length.
  const sensors = useSensors(isMaster ? mouse : pointer, isMaster ? touch : null);
  const [dragged, setDragged] = useState<GeneratedEntry | null>(null);
  const [editing, setEditing] = useState<GeneratedEntry | null>(null);
  const [day, setDay] = useState(1);
  const [period, setPeriod] = useState(1);
  const [rooms, setRooms] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<GenerationResult[]>([]);
  const allocations = useMemo(() => new Map(input.allocations.map(a => [a.id, a])), [input]);
  const weeks = useMemo(() => allAlternationWeeks(input.allocations, id => input.classes.findIndex(c => c.id === id)), [input]);
  const coupled = editing ? coupledEntries(input, result.entries, editing) : [];
  const activities = [...new Map(coupled.map(e => [activityKey(input, e), e])).entries()];
  const preview = editing ? previewMove(input, result, editing, day, period, rooms) : null;
  const gaps = useMemo(() => classGapList(input, result.entries), [input, result.entries]);
  const ruleWarnings = useMemo(() => validateGeneration(input, result.entries, result.complete), [input, result]);
  const previewGaps = preview && (isMaster || !preview.issues.length) ? newClassGaps(input, result.entries, preview.result.entries) : [];
  const open = (e: GeneratedEntry) => {
    setEditing(e); setDay(e.day); setPeriod(e.period);
    setRooms(Object.fromEntries(coupledEntries(input, result.entries, e).map(x => [activityKey(input, x), x.room_id])));
  };
  const drop = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    if (disabled || !over) return;
    const entry = active.data.current?.entry as GeneratedEntry | undefined;
    const target = over.data.current as { day: number; period: number; classId?: string; roomId?: string } | undefined;
    if (!entry || !target) return;
    let next: { result: GenerationResult; issues: string[]; warnings?: string[] }, done = "Ora și cuplajul au fost mutate.";
    if (target.roomId) {
      const master = previewMasterRoomDrop(input, result, entry, target.roomId, target.day, target.period);
      if (master.unchanged) return;
      next = master;
      done = "Ora a fost mutată în sala aleasă. Cuplajul păstrează aceeași zi și oră.";
    } else if (target.classId) {
      const master = previewMasterDrop(input, result, entry, target.classId, target.day, target.period);
      if (master.unchanged) return;
      next = master;
      done = `${master.swapped ? "Orele au fost schimbate între ele." : done}${master.roomsChanged ? " S-a ales altă sală liberă." : ""}`;
    } else {
      if (entry.day === target.day && entry.period === target.period) return;
      next = previewMove(input, result, entry, target.day, target.period, {});
    }
    if (next.issues.length) { toast.error(`Mutarea nu este permisă: ${next.issues.join(" ")}`); return; }
    setHistory(h => [...h, result].slice(-20)); onChange(next.result);
    const opened = newClassGaps(input, result.entries, next.result.entries);
    const gaps = next.result.teacherGaps === result.teacherGaps ? "" : ` Ferestre profesori: ${result.teacherGaps} → ${next.result.teacherGaps}.`;
    if (next.warnings?.length) toast.warning(`Mutare aplicată cu avertismente: ${next.warnings.join(" ")}${gaps}`);
    else if (opened.length) toast.warning(`Mutare aplicată, dar apare o fereastră: ${opened.map(classGapText).join("; ")}.${gaps}`);
    else toast.success(`${done}${gaps} Rezultatul nu este încă salvat.`);
  };
  const filtered = result.entries.filter(e => { const a = allocations.get(e.allocation_id); return view === "clasa" ? a?.draft_class_id === selectedId : view === "profesor" ? a?.draft_teacher_id === selectedId : e.room_id === selectedId; });
  const nameOf = (list: {id: string; name: string}[], id: string | null) => list.find(x => x.id === id)?.name ?? "—";
  return <div className="space-y-4" data-testid="timetable-workshop">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display font-semibold">Atelier vizual</h3>
      <Button variant="outline" disabled={disabled || !history.length} onClick={() => { const previous = history[history.length - 1]; setHistory(h => h.slice(0, -1)); onChange(previous); }}>Anulează ultima modificare</Button></div>
    <p className="text-sm text-muted-foreground">Alege vederea, apoi trage orele sau apasă pe ele pentru detalii. Mutările rămân nesalvate până apeși „Salvează rezultatul în laborator”.</p>
    {ruleWarnings.length > 0 && <div role="status" aria-label="Reguli de reparat" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <p className="font-medium text-destructive">Reguli de reparat ({ruleWarnings.length}). Poți continua mutările în Master.</p>
      <ul className="max-h-40 overflow-y-auto">{ruleWarnings.map(w => <li key={w}>{w}</li>)}</ul>
    </div>}
    {gaps.length > 0 && <div role="status" aria-label="Clase cu ferestre" className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <p className="font-medium text-destructive">Atenție: clase cu ferestre ({gaps.length}). Completează-le înainte de a considera orarul gata.</p>
      <ul className="max-h-32 overflow-y-auto">{gaps.map(g => <li key={`${g.classId}-${g.day}`}>{classGapText(g)}</li>)}</ul>
    </div>}
    <div className="flex flex-wrap gap-2" role="group" aria-label="Vizualizări orar">
      {[{ value: "master", label: "Master · toate clasele" }, { value: "master_sali", label: "Master · toate sălile" }, { value: "clasa", label: "Pe clase" }, { value: "profesor", label: "Pe profesori" }, { value: "sala", label: "Pe săli" }].map(v => <Button key={v.value} aria-pressed={view === v.value} variant={view === v.value ? "default" : "outline"} onClick={() => changeParam("atelier_view", v.value)}>{v.label}</Button>)}
    </div>
    <p className="rounded-md bg-muted/30 p-3 text-sm text-muted-foreground">{view === "master" ? "Toate clasele într-o singură grilă. Mută sau schimbă orele aceleiași clase; regulile încălcate sunt avertismente pe care le repari apoi." : view === "master_sali" ? "Toate sălile într-o singură grilă. Trage pe alt rând ca să schimbi sala; pe altă coloană schimbi și ziua sau ora. Conflictele sunt permise cu avertismente." : view === "clasa" ? "Orarul unei singure clase. Mutările sunt verificate după regulile obligatorii; ferestrele nou create la clasă sunt semnalate." : view === "profesor" ? "Programul unui profesor, cu clasele și sălile sale. Mutările păstrează cuplajele și sunt verificate după regulile obligatorii." : "Ocuparea unei singure săli pe zile. Pentru mutări între săli, folosește Master · toate sălile."}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      {!isMaster && <div className="space-y-1"><Label htmlFor="atelier-resource">{view === "clasa" ? "Clasă" : view === "profesor" ? "Profesor" : "Sală"}</Label><Select value={selectedId} onValueChange={v => changeParam("atelier_id", v)}><SelectTrigger id="atelier-resource"><SelectValue /></SelectTrigger><SelectContent>{choices.map(x => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>}
      <div className="space-y-1"><Label htmlFor="atelier-day">Zi afișată</Label><Select value={dayFilter} onValueChange={v => changeParam("atelier_day", v)}><SelectTrigger id="atelier-day"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="toate">Toată săptămâna</SelectItem>{DAYS.map((d,i) => <SelectItem key={d} value={String(i+1)}>{d}</SelectItem>)}</SelectContent></Select></div>
    </div>
    <AssistantPanel draftId={draftId} input={input} result={result} disabled={disabled} onApply={next => { setHistory(h => [...h, result].slice(-20)); onChange(next); }} />
    <DndContext key={isMaster ? "master" : "individual"} accessibility={{ screenReaderInstructions: { draggable: "Trage ora pe ziua și ora dorite. Pentru tastatură, selectează ora și folosește dialogul de mutare." }, announcements: { onDragStart: () => "Ora este selectată pentru mutare.", onDragOver: ({ over }) => over ? `Destinație: ${DAYS[over.data.current?.day - 1]}, ora ${over.data.current?.period}.` : "Alege o destinație din orar.", onDragEnd: () => "Tragerea s-a încheiat. Mutarea este verificată.", onDragCancel: () => "Mutare anulată." } }} sensors={sensors} collisionDetection={pointerWithin} onDragStart={e => setDragged(e.active.data.current?.entry ?? null)} onDragCancel={() => setDragged(null)} onDragEnd={drop}>
    {isMaster ? <MasterView mode={view === "master_sali" ? "rooms" : "classes"} input={input} entries={result.entries} disabled={disabled} dayFilter={dayFilter} onOpen={open}
      warnings={ruleWarnings} draggedTeachers={dragged ? coupledEntries(input, result.entries, dragged).map(e => allocations.get(e.allocation_id)!.draft_teacher_id!) : []} />
    : <div className={`grid gap-3 ${dayFilter === "toate" ? "lg:grid-cols-5" : ""}`}>
      {DAYS.map((d,i) => dayFilter !== "toate" && dayFilter !== String(i+1) ? null : <section key={d} className="min-w-0 rounded-md border p-3" aria-label={`${d} · ${selectedName}`}>
        <h4 className="mb-3 text-sm font-semibold">{d} · {selectedName}</h4>
        {Array.from({length: 12}, (_,p) => { const entries = filtered.filter(e => e.day === i+1 && e.period === p+1); return <DropSlot key={p} day={i+1} period={p+1} disabled={disabled}><p className="mb-1 text-xs text-muted-foreground">Ora {p+1}</p>{!entries.length ? <span className="text-xs text-muted-foreground">—</span> : entries.map(e => { const a = allocations.get(e.allocation_id)!; return <DragLesson key={`${e.allocation_id}-${e.occurrence}`} entry={e} disabled={disabled} onClick={() => open(e)} aria-label={`Mută ${a.subject}, ${d}, ora ${e.period}, ${nameOf(input.classes, a.draft_class_id)}, ${nameOf(input.teachers, a.draft_teacher_id)}`} className="mb-1 w-full break-words rounded-md border border-primary/20 bg-primary/5 p-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"><p className="font-medium">{a.subject}</p><p className="text-xs">{nameOf(input.classes, a.draft_class_id)} · {nameOf(input.teachers, a.draft_teacher_id)}</p><p className="text-xs text-muted-foreground">{nameOf(input.rooms, e.room_id)}{weeks.has(a.id) ? ` · alternanță · Săpt. ${weeks.get(a.id)}` : a.link_id ? " · cuplaj" : ""}{a.is_group ? " · grupă" : ""}</p></DragLesson>; })}</DropSlot>; })}
      </section>)}
    </div>}
    <DragOverlay dropAnimation={null} style={{ zIndex: 70 }}>{dragged && <div className="w-max rounded-md border bg-popover px-2 py-1 text-xs shadow-lg">{allocations.get(dragged.allocation_id)?.subject} · mutare verificată</div>}</DragOverlay>
    </DndContext>
    <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}><DialogContent><DialogHeader><DialogTitle>Mută ora în laborator</DialogTitle><DialogDescription>{isMaster ? "În Master poți aplica mutarea chiar dacă încalcă reguli, apoi le repari. Orele cuplate se mută împreună." : "Se verifică întregul orar. Orele cuplate se mută împreună, fără a schimba încadrările."}</DialogDescription></DialogHeader>
      {coupled.map(e => { const a = allocations.get(e.allocation_id)!; return <p key={e.allocation_id} className="text-sm">{nameOf(input.classes, a.draft_class_id)} · {a.subject} · {nameOf(input.teachers, a.draft_teacher_id)}{weeks.has(a.id) ? ` · Săpt. ${weeks.get(a.id)}` : ""}</p>; })}
      <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="move-day">Zi nouă</Label><Select value={String(day)} onValueChange={v => setDay(Number(v))}><SelectTrigger id="move-day"><SelectValue /></SelectTrigger><SelectContent>{DAYS.map((d,i) => <SelectItem key={d} value={String(i+1)}>{d}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="move-period">Oră nouă</Label><Select value={String(period)} onValueChange={v => setPeriod(Number(v))}><SelectTrigger id="move-period"><SelectValue /></SelectTrigger><SelectContent>{Array.from({length:12}, (_,i) => <SelectItem key={i} value={String(i+1)}>Ora {i+1}</SelectItem>)}</SelectContent></Select></div></div>
      {activities.map(([key,e],i) => { const a = allocations.get(e.allocation_id)!; return <div key={key} className="space-y-1"><Label htmlFor={`move-room-${i}`}>Sală · {nameOf(input.teachers, a.draft_teacher_id)}</Label><Select value={rooms[key]} onValueChange={v => setRooms(r => ({...r, [key]:v}))}><SelectTrigger id={`move-room-${i}`}><SelectValue /></SelectTrigger><SelectContent>{input.rooms.filter(r => r.use_in_timetable).map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>; })}
      {preview && <div role="status" className="space-y-2 rounded-md bg-muted p-3 text-sm">{preview.issues.length ? preview.issues.map(x => <p key={x} className="text-destructive">{x}</p>) : <p>Mutare permisă de regulile obligatorii.</p>}{previewGaps.length > 0 && <p className="font-medium text-destructive">Avertisment, apare o fereastră: {previewGaps.map(classGapText).join("; ")}. Poți aplica mutarea și completa apoi ora.</p>}<p>Ferestre profesori: {result.teacherGaps} → {preview.result.teacherGaps}</p><p>Ferestre clase: {result.classGaps} → {preview.result.classGaps}</p><p className="text-xs text-muted-foreground">Efectivele grupelor și capacitățile provizorii rămân de confirmat. Preferințele de săli nu sunt blocaje.</p></div>}
      <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>Anulează</Button><Button disabled={disabled || !preview || (!isMaster && !!preview.issues.length)} onClick={() => { if (!preview || (!isMaster && preview.issues.length)) return; setHistory(h => [...h, result].slice(-20)); onChange(preview.result); if (preview.issues.length) toast.warning("Mutare aplicată cu avertismente. Repară regulile prin următoarele mutări în Master."); setEditing(null); }}>Aplică mutarea</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}

function DropSlot({ day, period, disabled, children }: { day: number; period: number; disabled: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `slot-${day}-${period}`, data: { day, period }, disabled });
  return <div ref={setNodeRef} data-testid={`workshop-slot-${day}-${period}`} className={`mb-2 min-h-14 rounded-md border-t pt-2 ${isOver ? "bg-accent ring-2 ring-primary" : ""}`}>{children}</div>;
}
function DragLesson({ entry, disabled, children, ...props }: { entry: GeneratedEntry; disabled: boolean; children: ReactNode } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "disabled">) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `lesson-${entry.allocation_id}-${entry.occurrence}`, data: { entry }, disabled });
  return <button {...props} {...attributes} {...listeners} ref={setNodeRef} type="button" disabled={disabled} style={{ touchAction: disabled ? "auto" : "none", opacity: isDragging ? 0.35 : 1 }} data-testid={`workshop-lesson-${entry.allocation_id}-${entry.occurrence}`}>{children}</button>;
}
