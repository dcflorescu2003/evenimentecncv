import WorkshopView from "./WorkshopView";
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
import { teacherDailyLoads, subjectDistribution } from "@/lib/timetable-lab-quality";

interface Stored { input_snapshot: GeneratorInput; result: GenerationResult }

export default function GeneratorTab({ draftId, input }: { draftId: string; input: AuditInput }) {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const worker = useRef<Worker | null>(null);
  const [running, setRunning] = useState(false);
  const [generationVersion, setGenerationVersion] = useState(0);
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
  const distribution = useMemo(() => stored ? subjectDistribution(stored.input_snapshot, stored.result.entries) : null, [stored]);
  const dailyLoads = useMemo(() => stored ? teacherDailyLoads(stored.input_snapshot, stored.result.entries) : [], [stored]);
  const dailyProblems = dailyLoads.filter(t => t.hours.some(h => h < 2 || h > 6));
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
      if (e.data.type === "progress") setProgress(e.data.placed === -1 ? "A doua trecere: se reduc ferestrele profesorilor, fără încălcarea regulilor…" : e.data.placed === e.data.total ? "Se elimină ferestrele claselor și se îmbunătățește distribuirea pe zile…" : `Ore așezate: ${e.data.placed} din ${e.data.total}`);
      else {
        setRunning(false); instance.terminate(); worker.current = null;
        if (e.data.type === "result") {
          setGenerationVersion(v => v + 1); setLocal({ input_snapshot: snapshot, result: e.data.result });
          const r = e.data.result as GenerationResult;
          if (r.issues.length) toast.error("Calculul nu a pornit. Motivul este afișat sub buton.");
          else if (r.complete) toast.success(`Propunere completă: ${r.placed} din ${r.total} ore așezate`);
          else toast.warning(`Propunere parțială: ${r.placed} din ${r.total} ore așezate`);
        }
        else toast.error(e.data.message);
      }
    };
    instance.onerror = () => { setRunning(false); instance.terminate(); worker.current = null; toast.error("Calculul a fost întrerupt. Încearcă din nou."); };
    instance.postMessage(snapshot);
  };
  const allocations = new Map((stored?.input_snapshot.allocations ?? input.allocations).map(a => [a.id, a]));
  const validOptions = Number.isInteger(morningEnd) && morningEnd >= 1 && morningEnd <= 12 && Number.isInteger(afternoonStart) && afternoonStart >= 1 && afternoonStart <= 12;
  return <div className="space-y-4">
    <Card><CardHeader><CardTitle className="text-base">Generare experimentală</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Calculul respectă profesorii, clasele, cuplajele și sălile permise. Clasele nu au nicio fereastră. Profesorii cu 20–30 de ore, fără regulă proprie de zile, predau obligatoriu în 5 zile, între 2 și 6 ore pe zi. Pentru ceilalți preferă mai puține zile. Reduce ferestrele profesorilor și preferă sălile principale și o singură clasă la sport. Nu publică nimic în orarul real.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="gen-morning">Ultima oră · dimineață</Label><Input id="gen-morning" type="number" min={1} max={12} value={morningEnd} disabled={running} onChange={e => change("gen_morning", e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="gen-afternoon">Prima oră · după-amiază</Label><Input id="gen-afternoon" type="number" min={1} max={12} value={afternoonStart} disabled={running} onChange={e => change("gen_afternoon", e.target.value)} /><p className="text-xs text-muted-foreground">Ora 4 este limita de pornire folosită de audit; o poți ajusta.</p></div>
      </div>
      <p className="text-sm text-muted-foreground">Limitele alese manual sunt obligatorii. Gruparea în mai puține zile este doar o preferință pentru profesorii fără normă întreagă; regula de 5 zile și 2–6 ore/zi este obligatorie pentru cei cu 20–30 de ore fără regulă proprie de zile. Efectivele grupelor și unele capacități sunt provizorii; rezultatul nu este un orar final validat.</p>
      <p className="text-sm text-muted-foreground">După așezare, calculul elimină obligatoriu ferestrele claselor, reduce ferestrele profesorilor și îmbunătățește distribuirea disciplinelor: la 1–3 ore/săptămână preferă zile diferite; la 4–7 acceptă două ore pe zi, preferabil consecutive; la 7 acceptă și trei la nevoie. Apoi verifică din nou orele, prin mutări și schimburi care reduc ferestrele profesorilor fără să creeze ferestre la clase. Aceste preferințe nu blochează generarea și nu garantează eliminarea tuturor abaterilor.</p>
      {audit.errors > 0 && <p className="text-sm text-destructive">Rezolvă cele {audit.errors} blocaje din Audit & Diagnoză înainte de calcul.</p>}
      <div className="flex flex-wrap gap-2"><Button onClick={generate} disabled={running || audit.errors > 0 || !validOptions}>Generează o propunere</Button>
        {running && <Button variant="outline" onClick={() => { worker.current?.terminate(); worker.current = null; setRunning(false); }}>Oprește calculul</Button>}
        {local && !stale && !local.result.issues.length && <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(local)}>Salvează rezultatul în laborator</Button>}
      </div>
      {running && <p role="status" className="text-sm">{progress} · circa 30 de secunde; oprirea păstrează rezultatul anterior.</p>}
      {saved.isError && <p className="text-sm text-destructive">Rezultatul salvat nu a putut fi încărcat. <Button variant="link" onClick={() => saved.refetch()}>Reîncearcă încărcarea</Button></p>}
    </CardContent></Card>
    {result && <Card><CardHeader><CardTitle className="text-base">{stale ? "Rezultat din date anterioare" : replay.length ? "Variantă de lucru · reguli de reparat" : result.complete ? (result.classGaps ? "Propunere completă · clase cu ferestre" : "Propunere completă · de verificat") : "Propunere parțială"}</CardTitle></CardHeader><CardContent className="space-y-3">
      {stale && <p className="text-sm text-destructive">Datele sau limitele s-au schimbat. Recalculează înainte să folosești această propunere.</p>}
      <p className="text-sm">{result.placed} din {result.total} ore așezate (cuplajele se numără o dată). Ferestre profesori: {result.teacherGaps}; ferestre clase: {result.classGaps}.</p>
      {dailyLoads.length > 0 && <p className="text-sm">Normă întreagă · 5 zile, 2–6 ore/zi: {dailyLoads.length - dailyProblems.length} din {dailyLoads.length} profesori respectă regula.</p>}
      {dailyProblems.map(t => <p key={t.id} className="text-sm text-destructive">{t.name}: ore pe zile (luni–vineri): {t.hours.join(" / ")}. Recalculează pentru a respecta minimum 2 și maximum 6 ore/zi.</p>)}
      {distribution && <p className="text-sm">Distribuire pe zile · ore peste limita preferată: {distribution.excess}; zile cu trei ore la discipline de 7 ore/săptămână: {distribution.fallback}; perechi de ore neconsecutive: {distribution.separated}.</p>}
      {!result.complete && <p className="text-sm text-muted-foreground">Căutarea limitată nu a găsit o propunere completă. Nu înseamnă că orarul este imposibil; nu sunt acceptate suprapuneri sau ferestre la clase doar pentru a așeza toate orele.</p>}
      {replay.length > 0 && <p className="text-sm text-destructive">Variantă de lucru cu reguli de reparat. Poți continua mutările în Master și o poți salva doar în laborator; nu este un orar validat.</p>}
      {[...new Set([...result.issues, ...replay])].map(text => <p key={text} className="text-sm text-destructive">{text}</p>)}
      {result.unplaced.map((u,i) => <p key={i} className="text-sm text-destructive">Neașezate: {u.hours} ore · {u.allocation_ids.map(id => { const a = allocations.get(id); return `${stored?.input_snapshot.classes.find(c => c.id === a?.draft_class_id)?.name ?? "—"} / ${a?.subject ?? "—"}`; }).join("; ")}</p>)}
      {result.entries.length > 0 && stored && <WorkshopView
        key={`${generationVersion}:${generatorSnapshot(stored.input_snapshot)}`} draftId={draftId} input={stored.input_snapshot} result={result}
        disabled={stale || running || save.isPending || !!result.issues.length}
        onChange={value => setLocal({ input_snapshot: stored.input_snapshot, result: value })} />}

    </CardContent></Card>}
  </div>;
}