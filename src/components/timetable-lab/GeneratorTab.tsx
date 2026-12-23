import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { auditTimetable, type AuditInput } from "@/lib/timetable-lab-audit";
import { generatorSnapshot, validateGeneration, type GenerationResult, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface Stored { input_snapshot: GeneratorInput; result: GenerationResult }
const DAYS = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];

export default function GeneratorTab({ draftId, input }: { draftId: string; input: AuditInput }) {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const worker = useRef<Worker | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("Se pregătește calculul…");
  const [local, setLocal] = useState<Stored | null>(null);
  const morningEnd = Number(params.get("gen_morning") ?? 7);
  const afternoonStart = Number(params.get("gen_afternoon") ?? 4);
  const key = ["timetable-lab", "generation", draftId];
  const saved = useQuery({ queryKey: key, queryFn: async () => {
    const { data, error } = await supabase.from("timetable_draft_results").select("input_snapshot, result")
      .eq("draft_id", draftId).order("created_at", { ascending: false }).order("id").range(0, 0).maybeSingle();
    if (error) throw error;
    return data as unknown as Stored | null;
  } });
  const current = useMemo<GeneratorInput>(() => ({ ...input, options: { morningEnd, afternoonStart } }), [input, morningEnd, afternoonStart]);
  const currentSnapshot = generatorSnapshot(current);
  const audit = useMemo(() => auditTimetable(input), [input]);
  const stored = local ?? saved.data;
  const stale = !!stored && generatorSnapshot(stored.input_snapshot) !== currentSnapshot;
  const replay = useMemo(() => stored ? validateGeneration(stored.input_snapshot, stored.result.entries, stored.result.complete) : [], [stored]);
  const result = stored?.result;
  const classId = params.get("gen_class") ?? input.classes[0]?.id ?? "";
  const selected = input.classes.find(c => c.id === classId);
  const change = (key: string, value: string) => setParams(p => { const next = new URLSearchParams(p); next.set(key, value); return next; }, { replace: true });
  const save = useMutation({ mutationFn: async (value: Stored) => {
    const { error } = await supabase.from("timetable_draft_results").insert({ draft_id: draftId,
      input_snapshot: JSON.parse(JSON.stringify(value.input_snapshot)), result: JSON.parse(JSON.stringify(value.result)) });
    if (error) throw error;
  }, onSuccess: (_, value) => { qc.setQueryData(key, value); qc.invalidateQueries({ queryKey: key }); setLocal(previous => previous === value ? null : previous); toast.success("Rezultatul a fost salvat doar în laborator"); },
  onError: () => toast.error("Rezultatul nu a putut fi salvat. Îl poți salva din nou fără să refaci calculul.") });
  useEffect(() => () => { worker.current?.terminate(); }, []);
  const generate = () => {
    worker.current?.terminate(); setRunning(true); setProgress("Se pregătește calculul…");
    const snapshot = current;
    const instance = new Worker(new URL("../../lib/timetable-lab-generator.worker.ts", import.meta.url), { type: "module" });
    worker.current = instance;
    instance.onmessage = (e) => {
      if (e.data.type === "progress") setProgress(`Ore așezate: ${e.data.placed} din ${e.data.total}`);
      else {
        setRunning(false); instance.terminate(); worker.current = null;
        if (e.data.type === "result") setLocal({ input_snapshot: snapshot, result: e.data.result });
        else toast.error(e.data.message);
      }
    };
    instance.onerror = () => { setRunning(false); instance.terminate(); worker.current = null; toast.error("Calculul a fost întrerupt. Încearcă din nou."); };
    instance.postMessage(snapshot);
  };
  const allocations = new Map((stored?.input_snapshot.allocations ?? input.allocations).map(a => [a.id, a]));
  const roomName = (id: string) => stored?.input_snapshot.rooms.find(r => r.id === id)?.name ?? "—";
  const teacherName = (id: string | null) => stored?.input_snapshot.teachers.find(t => t.id === id)?.name ?? "—";
  const validOptions = Number.isInteger(morningEnd) && morningEnd >= 1 && morningEnd <= 12 && Number.isInteger(afternoonStart) && afternoonStart >= 1 && afternoonStart <= 12;
  return <div className="space-y-4">
    <Card><CardHeader><CardTitle className="text-base">Generare experimentală</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Calculul respectă profesorii, clasele, cuplajele și sălile permise. Preferă mai puține zile și ferestre pentru profesori, sălile principale și o singură clasă la sport. Nu publică nimic în orarul real.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="gen-morning">Ultima oră · dimineață</Label><Input id="gen-morning" type="number" min={1} max={12} value={morningEnd} disabled={running} onChange={e => change("gen_morning", e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="gen-afternoon">Prima oră · după-amiază</Label><Input id="gen-afternoon" type="number" min={1} max={12} value={afternoonStart} disabled={running} onChange={e => change("gen_afternoon", e.target.value)} /><p className="text-xs text-muted-foreground">Ora 4 este limita de pornire folosită de audit; o poți ajusta.</p></div>
      </div>
      <p className="text-sm text-muted-foreground">Limitele alese manual sunt obligatorii. Gruparea automată a profesorilor este doar o preferință. Efectivele grupelor și unele capacități sunt provizorii; rezultatul nu este un orar final validat.</p>
      {audit.errors > 0 && <p className="text-sm text-destructive">Rezolvă cele {audit.errors} blocaje din Audit & Diagnoză înainte de calcul.</p>}
      <div className="flex flex-wrap gap-2"><Button onClick={generate} disabled={running || audit.errors > 0 || !validOptions}>Generează o propunere</Button>
        {running && <Button variant="outline" onClick={() => { worker.current?.terminate(); worker.current = null; setRunning(false); }}>Oprește calculul</Button>}
        {local && !stale && !replay.length && !local.result.issues.length && <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(local)}>Salvează rezultatul în laborator</Button>}
      </div>
      {running && <p role="status" className="text-sm">{progress} · cel mult 15 secunde; oprirea păstrează rezultatul anterior.</p>}
      {saved.isError && <p className="text-sm text-destructive">Rezultatul salvat nu a putut fi încărcat. <Button variant="link" onClick={() => saved.refetch()}>Reîncearcă încărcarea</Button></p>}
    </CardContent></Card>
    {result && <Card><CardHeader><CardTitle className="text-base">{stale ? "Rezultat din date anterioare" : result.complete && !replay.length ? "Propunere completă · de verificat" : "Propunere parțială"}</CardTitle></CardHeader><CardContent className="space-y-3">
      {stale && <p className="text-sm text-destructive">Datele sau limitele s-au schimbat. Recalculează înainte să folosești această propunere.</p>}
      <p className="text-sm">{result.placed} din {result.total} ore așezate (cuplajele se numără o dată). Ferestre profesori: {result.teacherGaps}; ferestre clase: {result.classGaps}.</p>
      {!result.complete && <p className="text-sm text-muted-foreground">Căutarea limitată nu a găsit o propunere completă. Nu înseamnă că orarul este imposibil; nu sunt acceptate suprapuneri pentru a completa golurile.</p>}
      {[...result.issues, ...replay].map(text => <p key={text} className="text-sm text-destructive">{text}</p>)}
      {result.unplaced.map((u,i) => <p key={i} className="text-sm text-destructive">Neașezate: {u.hours} ore · {u.allocation_ids.map(id => { const a = allocations.get(id); return `${stored?.input_snapshot.classes.find(c => c.id === a?.draft_class_id)?.name ?? "—"} / ${a?.subject ?? "—"}`; }).join("; ")}</p>)}
      {!replay.length && result.entries.length > 0 && <>
        <Label htmlFor="gen-class">Orarul propus pe clasă</Label><Select value={classId} onValueChange={v => change("gen_class", v)}><SelectTrigger id="gen-class"><SelectValue /></SelectTrigger><SelectContent>{input.classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select>
        <div className="grid gap-3 lg:grid-cols-5">{DAYS.map((day,i) => <section key={day} className="min-w-0 rounded-md border p-3"><h3 className="mb-2 font-medium">{day} · {selected?.name}</h3>
          {result.entries.filter(e => e.day === i+1 && allocations.get(e.allocation_id)?.draft_class_id === classId).sort((a,b) => a.period-b.period || a.allocation_id.localeCompare(b.allocation_id)).map(e => { const a = allocations.get(e.allocation_id)!; return <div key={`${e.allocation_id}-${e.occurrence}`} className="mb-2 rounded bg-muted p-2 text-sm break-words"><p className="font-medium">Ora {e.period} · {a.subject}</p><p>{teacherName(a.draft_teacher_id)}</p><p className="text-muted-foreground">{roomName(e.room_id)}{a.is_group ? " · grupă" : ""}</p></div>; })}
          {!result.entries.some(e => e.day === i+1 && allocations.get(e.allocation_id)?.draft_class_id === classId) && <p className="text-sm text-muted-foreground">Nicio oră așezată.</p>}
        </section>)}</div>
      </>}
    </CardContent></Card>}
  </div>;
}