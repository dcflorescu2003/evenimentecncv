import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AssistantPanel from "./AssistantPanel";
import { activityKey, coupledEntries, previewMove } from "@/lib/timetable-lab-workshop";
import type { GeneratedEntry, GenerationResult, GeneratorInput } from "@/lib/timetable-lab-generator";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const DAYS = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];
export default function WorkshopView({ draftId, input, result, disabled, onChange }: {
  draftId: string; input: GeneratorInput; result: GenerationResult; disabled: boolean; onChange: (result: GenerationResult) => void;
}) {
  const [params, setParams] = useSearchParams();
  const view = params.get("atelier_view") === "profesor" ? "profesor" : params.get("atelier_view") === "sala" ? "sala" : "clasa";
  const choices = view === "clasa" ? input.classes : view === "profesor" ? input.teachers : input.rooms;
  const selectedId = choices.some(x => x.id === params.get("atelier_id")) ? params.get("atelier_id")! : choices[0]?.id ?? "";
  const selectedName = choices.find(x => x.id === selectedId)?.name;
  const dayFilter = params.get("atelier_day") ?? "toate";
  const changeParam = (key: string, value: string) => setParams(p => { const n = new URLSearchParams(p); n.set(key, value); return n; }, { replace: true });
  const [editing, setEditing] = useState<GeneratedEntry | null>(null);
  const [day, setDay] = useState(1);
  const [period, setPeriod] = useState(1);
  const [rooms, setRooms] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<GenerationResult[]>([]);
  const allocations = useMemo(() => new Map(input.allocations.map(a => [a.id, a])), [input]);
  const coupled = editing ? coupledEntries(input, result.entries, editing) : [];
  const activities = [...new Map(coupled.map(e => [activityKey(input, e), e])).entries()];
  const preview = editing ? previewMove(input, result, editing, day, period, rooms) : null;
  const open = (e: GeneratedEntry) => {
    setEditing(e); setDay(e.day); setPeriod(e.period);
    setRooms(Object.fromEntries(coupledEntries(input, result.entries, e).map(x => [activityKey(input, x), x.room_id])));
  };
  const filtered = result.entries.filter(e => { const a = allocations.get(e.allocation_id); return view === "clasa" ? a?.draft_class_id === selectedId : view === "profesor" ? a?.draft_teacher_id === selectedId : e.room_id === selectedId; });
  const nameOf = (list: {id: string; name: string}[], id: string | null) => list.find(x => x.id === id)?.name ?? "—";
  return <div className="space-y-4" data-testid="timetable-workshop">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-display font-semibold">Atelier vizual</h3>
      <Button variant="outline" disabled={disabled || !history.length} onClick={() => { const previous = history[history.length - 1]; setHistory(h => h.slice(0, -1)); onChange(previous); }}>Anulează ultima modificare</Button></div>
    <p className="text-sm text-muted-foreground">Selectează o oră pentru a propune o mutare. Cuplajul se mută împreună; suprapunerile și regulile obligatorii sunt verificate înainte de aplicare. Mutările rămân nesalvate până apeși „Salvează rezultatul în laborator”.</p>
    <AssistantPanel draftId={draftId} input={input} result={result} disabled={disabled} onApply={next => { setHistory(h => [...h, result].slice(-20)); onChange(next); }} />
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="space-y-1"><Label htmlFor="atelier-view">Vizualizare</Label><Select value={view} onValueChange={v => changeParam("atelier_view", v)}><SelectTrigger id="atelier-view"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="clasa">Pe clase</SelectItem><SelectItem value="profesor">Pe profesori</SelectItem><SelectItem value="sala">Pe săli</SelectItem></SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="atelier-resource">{view === "clasa" ? "Clasă" : view === "profesor" ? "Profesor" : "Sală"}</Label><Select value={selectedId} onValueChange={v => changeParam("atelier_id", v)}><SelectTrigger id="atelier-resource"><SelectValue /></SelectTrigger><SelectContent>{choices.map(x => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="atelier-day">Zi afișată</Label><Select value={dayFilter} onValueChange={v => changeParam("atelier_day", v)}><SelectTrigger id="atelier-day"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="toate">Toată săptămâna</SelectItem>{DAYS.map((d,i) => <SelectItem key={d} value={String(i+1)}>{d}</SelectItem>)}</SelectContent></Select></div>
    </div>
    <div className={`grid gap-3 ${dayFilter === "toate" ? "lg:grid-cols-5" : ""}`}>
      {DAYS.map((d,i) => dayFilter !== "toate" && dayFilter !== String(i+1) ? null : <section key={d} className="min-w-0 rounded-md border p-3" aria-label={`${d} · ${selectedName}`}>
        <h4 className="mb-3 text-sm font-semibold">{d} · {selectedName}</h4>
        {Array.from({length: 12}, (_,p) => { const entries = filtered.filter(e => e.day === i+1 && e.period === p+1); return <div key={p} className="mb-2 border-t pt-2"><p className="mb-1 text-xs text-muted-foreground">Ora {p+1}</p>{!entries.length ? <span className="text-xs text-muted-foreground">—</span> : entries.map(e => { const a = allocations.get(e.allocation_id)!; return <button key={`${e.allocation_id}-${e.occurrence}`} type="button" disabled={disabled} onClick={() => open(e)} aria-label={`Mută ${a.subject}, ${d}, ora ${e.period}, ${nameOf(input.classes, a.draft_class_id)}, ${nameOf(input.teachers, a.draft_teacher_id)}`} className="mb-1 w-full break-words rounded-md border border-primary/20 bg-primary/5 p-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"><p className="font-medium">{a.subject}</p><p className="text-xs">{nameOf(input.classes, a.draft_class_id)} · {nameOf(input.teachers, a.draft_teacher_id)}</p><p className="text-xs text-muted-foreground">{nameOf(input.rooms, e.room_id)}{a.link_id ? " · cuplaj" : ""}{a.is_group ? " · grupă" : ""}</p></button>; })}</div>; })}
      </section>)}
    </div>
    <Dialog open={!!editing} onOpenChange={o => !o && setEditing(null)}><DialogContent><DialogHeader><DialogTitle>Mută ora în laborator</DialogTitle><DialogDescription>Se verifică întregul orar. Orele cuplate se mută împreună, fără a schimba încadrările.</DialogDescription></DialogHeader>
      {coupled.map(e => { const a = allocations.get(e.allocation_id)!; return <p key={e.allocation_id} className="text-sm">{nameOf(input.classes, a.draft_class_id)} · {a.subject} · {nameOf(input.teachers, a.draft_teacher_id)}</p>; })}
      <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label htmlFor="move-day">Zi nouă</Label><Select value={String(day)} onValueChange={v => setDay(Number(v))}><SelectTrigger id="move-day"><SelectValue /></SelectTrigger><SelectContent>{DAYS.map((d,i) => <SelectItem key={d} value={String(i+1)}>{d}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-1"><Label htmlFor="move-period">Oră nouă</Label><Select value={String(period)} onValueChange={v => setPeriod(Number(v))}><SelectTrigger id="move-period"><SelectValue /></SelectTrigger><SelectContent>{Array.from({length:12}, (_,i) => <SelectItem key={i} value={String(i+1)}>Ora {i+1}</SelectItem>)}</SelectContent></Select></div></div>
      {activities.map(([key,e],i) => { const a = allocations.get(e.allocation_id)!; return <div key={key} className="space-y-1"><Label htmlFor={`move-room-${i}`}>Sală · {nameOf(input.teachers, a.draft_teacher_id)}</Label><Select value={rooms[key]} onValueChange={v => setRooms(r => ({...r, [key]:v}))}><SelectTrigger id={`move-room-${i}`}><SelectValue /></SelectTrigger><SelectContent>{input.rooms.filter(r => r.use_in_timetable).map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>; })}
      {preview && <div role="status" className="space-y-2 rounded-md bg-muted p-3 text-sm">{preview.issues.length ? preview.issues.map(x => <p key={x} className="text-destructive">{x}</p>) : <p>Mutare permisă de regulile obligatorii.</p>}<p>Ferestre profesori: {result.teacherGaps} → {preview.result.teacherGaps}</p><p>Ferestre clase: {result.classGaps} → {preview.result.classGaps}</p><p className="text-xs text-muted-foreground">Efectivele grupelor și capacitățile provizorii rămân de confirmat. Preferințele de săli nu sunt blocaje.</p></div>}
      <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>Anulează</Button><Button disabled={disabled || !preview || !!preview.issues.length} onClick={() => { if (!preview || preview.issues.length) return; setHistory(h => [...h, result].slice(-20)); onChange(preview.result); setEditing(null); }}>Aplică mutarea</Button></DialogFooter>
    </DialogContent></Dialog>
  </div>;
}
