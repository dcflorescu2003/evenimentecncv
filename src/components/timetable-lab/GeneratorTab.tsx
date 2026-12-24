import WorkshopView from "./WorkshopView";
import SetupAnalysisCard from "./SetupAnalysisCard";
import { deepPlan, startDeepGeneration, type DeepProgress } from "@/lib/timetable-lab-deep";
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

import { Badge } from "@/components/ui/badge";

interface Stored { input_snapshot: GeneratorInput; result: GenerationResult }

export default function GeneratorTab({ draftId, input }: { draftId: string; input: AuditInput }) {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const worker = useRef<Worker | null>(null);
  const [running, setRunning] = useState(false);
  const [generationVersion, setGenerationVersion] = useState(0);
  const [progress, setProgress] = useState("Se pregătește calculul…");
  const [local, setLocal] = useState<Stored | null>(null);
  const session = useRef<ReturnType<typeof startDeepGeneration> | null>(null);
  const [deep, setDeep] = useState<DeepProgress | null>(null);
  const [chosenFrom, setChosenFrom] = useState(0);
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
  useEffect(() => () => { worker.current?.terminate(); session.current?.stop(); }, []);
  const show = (snapshot: GeneratorInput, result: GenerationResult, variants: number) => {
    setGenerationVersion(v => v + 1); setChosenFrom(variants); setLocal({ input_snapshot: snapshot, result });
    if (result.issues.length) toast.error("Calculul nu a pornit. Motivul este afișat sub buton.");
    else if (result.complete) toast.success(`Propunere completă: ${result.placed} din ${result.total} ore așezate`);
    else toast.warning(`Propunere parțială: ${result.placed} din ${result.total} ore așezate`);
  };
  const finishDeep = (snapshot: GeneratorInput, result: GenerationResult | null, variants: number) => {
    session.current = null; setDeep(null); setRunning(false);
    if (result) show(snapshot, result, variants);
    else toast.error("Nicio variantă nu a putut fi calculată. Încearcă din nou.");
  };
  const generateDeep = () => {
    worker.current?.terminate(); session.current?.stop(); setRunning(true);
    const snapshot = current;
    try {
      session.current = startDeepGeneration(snapshot, {
        ...deepPlan(navigator.hardwareConcurrency),
        spawn: () => new Worker(new URL("../../lib/timetable-lab-deep.worker.ts", import.meta.url), { type: "module" }),
        onProgress: setDeep,
        onDone: (result, variants) => finishDeep(snapshot, result, variants),
      });
    } catch { session.current = null; setDeep(null); setRunning(false); toast.error("Calculul nu a putut porni. Încearcă din nou."); }
  };
  const stopAndKeep = () => {
    const end = session.current?.stop();
    if (end) finishDeep(current, end.result, end.variants);
  };
  const cancel = () => {
    worker.current?.terminate(); worker.current = null;
    session.current?.stop(); session.current = null; setDeep(null); setRunning(false);
  };
  const generate = () => {
    worker.current?.terminate(); setRunning(true); setProgress("Se pregătește calculul…");
    const snapshot = current;
    const instance = new Worker(new URL("../../lib/timetable-lab-generator.worker.ts", import.meta.url), { type: "module" });
    worker.current = instance;
    instance.onmessage = (e) => {
      if (e.data.type === "progress") setProgress(e.data.placed === -1 ? "A doua trecere: se reduc ferestrele profesorilor, fără încălcarea regulilor…" : e.data.placed === e.data.total ? "Se elimină ferestrele claselor și se îmbunătățește distribuirea pe zile…" : `Ore așezate: ${e.data.placed} din ${e.data.total}`);
      else {
        setRunning(false); instance.terminate(); worker.current = null;
        if (e.data.type === "result") show(snapshot, e.data.result, 1);
        else toast.error(e.data.message);
      }
    };
    instance.onerror = () => { setRunning(false); instance.terminate(); worker.current = null; toast.error("Calculul a fost întrerupt. Încearcă din nou."); };
    instance.postMessage(snapshot);
  };
  const allocations = new Map((stored?.input_snapshot.allocations ?? input.allocations).map(a => [a.id, a]));
  const validOptions = Number.isInteger(morningEnd) && morningEnd >= 1 && morningEnd <= 12 && Number.isInteger(afternoonStart) && afternoonStart >= 1 && afternoonStart <= 12;
  return <div className="space-y-5">
    <div className="rounded-lg border bg-muted/30 p-4">
      <h2 className="font-display font-semibold">De la încadrări la un orar de lucru</h2>
      <p className="mt-1 text-sm text-muted-foreground">Verifică datele dacă ai nevoie, generează o propunere, apoi ajustează și salvează. Totul rămâne în laborator; orarul real nu se modifică.</p>
    </div>
    <SetupAnalysisCard draftId={draftId} input={current} disabled={running || !validOptions} />
    <Card><CardHeader><CardTitle className="text-base">2 · Generează propunerea</CardTitle></CardHeader><CardContent className="space-y-4">
      <p className="text-sm text-muted-foreground">Alege aprofundat pentru un orar mai bine optimizat sau rapid pentru o primă verificare. Niciuna nu folosește credite AI și nu depinde de analiza de mai sus.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1"><Label htmlFor="gen-morning">Ultima oră · dimineață</Label><Input id="gen-morning" type="number" min={1} max={12} value={morningEnd} disabled={running} onChange={e => change("gen_morning", e.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor="gen-afternoon">Prima oră · după-amiază</Label><Input id="gen-afternoon" type="number" min={1} max={12} value={afternoonStart} disabled={running} onChange={e => change("gen_afternoon", e.target.value)} /><p className="text-xs text-muted-foreground">Ora 4 este limita de pornire folosită de audit; o poți ajusta.</p></div>
      </div>
      <details className="rounded-md border bg-muted/20 p-3 text-sm">
        <summary className="cursor-pointer font-medium">Vezi regulile aplicate</summary>
        <div className="mt-3 space-y-2 text-muted-foreground">
          <p><strong className="text-foreground">Obligatoriu:</strong> fără suprapuneri și fără ferestre la clase; disponibilitatea profesorilor, cuplajele, sălile permise și limitele schimburilor se respectă. Alternanța A/B ocupă un singur interval pe săptămână.</p>
          <p>Profesorii cu 20–30 de ore fără regulă proprie de zile predau în 5 zile, între 2 și 6 ore/zi. Pentru ceilalți, gruparea în mai puține zile este o preferință.</p>
          <p><strong className="text-foreground">Preferințe:</strong> mai puține ferestre la profesori, săli principale, o singură clasă la sport. La 1–3 ore/săptămână se preferă zile diferite; la 4–7, două ore/zi preferabil consecutive; la 7, trei la nevoie.</p>
          <p>Efectivele grupelor și unele capacități sunt provizorii. Calculul limitat nu garantează cea mai bună soluție posibilă.</p>
        </div>
      </details>
      {audit.errors > 0 && <p className="text-sm text-destructive">Rezolvă cele {audit.errors} blocaje din Audit & Diagnoză înainte de calcul.</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-3 rounded-lg border border-primary/40 bg-primary/5 p-4">
          <div className="flex flex-wrap gap-2"><Badge>Recomandat</Badge><Badge variant="outline">Fără credite AI</Badge></div>
          <h3 className="font-semibold">Aprofundat · 2–5 minute</h3>
          <p className="text-sm text-muted-foreground">Încearcă mai multe porniri, reduce ferestrele la fiecare și păstrează cea mai bună variantă, cu o ultimă optimizare.</p>
          <Button className="h-auto min-h-10 whitespace-normal" onClick={generateDeep} disabled={running || audit.errors > 0 || !validOptions}>Generează aprofundat (2–5 min)</Button>
        </div>
        <div className="space-y-3 rounded-lg border p-4">
          <Badge variant="outline">Fără credite AI</Badge>
          <h3 className="font-semibold">Rapid · circa 30 de secunde</h3>
          <p className="text-sm text-muted-foreground">O singură încercare, utilă pentru verificări după schimbarea datelor. Respectă aceleași reguli, dar explorează mai puține variante.</p>
          <Button variant="secondary" className="h-auto min-h-10 whitespace-normal" onClick={generate} disabled={running || audit.errors > 0 || !validOptions}>Generează rapid (~30 s)</Button>
        </div>
      </div>
      {running && <div className="flex flex-wrap gap-2">
        {deep && <Button variant="outline" className="h-auto min-h-10 whitespace-normal" disabled={!deep.best} onClick={stopAndKeep}>Oprește și păstrează cea mai bună</Button>}
        <Button variant="outline" onClick={cancel}>Oprește calculul</Button>
      </div>}
      {running && !deep && <p role="status" className="text-sm">{progress} · circa 30 de secunde; oprirea păstrează rezultatul anterior.</p>}
      {running && deep && <div role="status" className="space-y-1 text-sm">
        <p>{deep.polishing ? "Ultima trecere peste cea mai bună variantă…" : `Variante terminate: ${deep.finished} din ${deep.total}`}</p>
        <p>{deep.best ? `Cea mai bună până acum: ${deep.best.placed} din ${deep.best.hours} ore · ferestre profesori: ${deep.best.teacherGaps} · ferestre clase: ${deep.best.classGaps}` : "Se calculează primele variante…"}</p>
        <p className="text-muted-foreground">Rămâi în această filă și ține ecranul aprins: dacă pleci, calculul se pierde.</p>
      </div>}
      {saved.isError && <p className="text-sm text-destructive">Rezultatul salvat nu a putut fi încărcat. <Button variant="link" onClick={() => saved.refetch()}>Reîncearcă încărcarea</Button></p>}
    </CardContent></Card>
    {result && <Card><CardHeader className="sticky top-0 z-30 rounded-t-lg border-b bg-card"><div className="flex flex-wrap items-center justify-between gap-3"><div className="space-y-1"><p className="text-xs font-semibold uppercase tracking-wide text-primary">3 · Lucrează pe orar</p><CardTitle className="text-base">{stale ? "Rezultat din date anterioare" : replay.length ? "Variantă de lucru · reguli de reparat" : result.complete ? (result.classGaps ? "Propunere completă · clase cu ferestre" : "Propunere completă · de verificat") : "Propunere parțială"}</CardTitle></div><div className="flex flex-wrap items-center gap-2"><Badge variant={local ? "secondary" : "outline"}>{local ? "Nesalvat în laborator" : "Salvat în laborator"}</Badge>
        {local && !stale && !local.result.issues.length && <Button className="h-auto min-h-10 whitespace-normal" disabled={save.isPending || running} onClick={() => save.mutate(local)}>{save.isPending ? "Se salvează…" : "Salvează rezultatul în laborator"}</Button>}
      </div></div><p className="text-xs text-muted-foreground">Mutările și optimizările nu se salvează automat. Salvarea nu publică orarul real.</p></CardHeader><CardContent className="space-y-3">
      {stale && <p className="text-sm text-destructive">Datele sau limitele s-au schimbat. Recalculează înainte să folosești această propunere.</p>}
      {local && chosenFrom > 1 && <p className="text-sm text-muted-foreground">Aleasă ca cea mai bună din {chosenFrom} variante calculate.</p>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Rezumatul propunerii">
        {[{ label: "Ore așezate", value: `${result.placed} / ${result.total}`, problem: result.placed < result.total },
          { label: "Ferestre profesori", value: result.teacherGaps, problem: result.teacherGaps > 0 },
          { label: "Ferestre clase", value: result.classGaps, problem: result.classGaps > 0 },
          { label: "Norme respectate", value: `${dailyLoads.length - dailyProblems.length} / ${dailyLoads.length}`, problem: dailyProblems.length > 0 }].map(m => <div key={m.label} className={`rounded-lg border p-3 ${m.problem ? "border-destructive/30 bg-destructive/5" : "bg-muted/20"}`}><p className="text-xs text-muted-foreground">{m.label}</p><p className={`mt-1 text-2xl font-semibold ${m.problem ? "text-destructive" : ""}`}>{m.value}</p></div>)}
      </div>
      <p className="text-xs text-muted-foreground">Orele cuplate se numără o dată. Normă întreagă: 5 zile, 2–6 ore/zi pentru profesorii cu 20–30 ore fără regulă proprie.</p>
      {dailyProblems.map(t => <p key={t.id} className="text-sm text-destructive">{t.name}: ore pe zile (luni–vineri): {t.hours.join(" / ")}. Recalculează pentru a respecta minimum 2 și maximum 6 ore/zi.</p>)}
      {distribution && <details className="rounded-md border p-3 text-sm"><summary className="cursor-pointer font-medium">Detalii despre distribuirea disciplinelor</summary><p className="mt-2 text-muted-foreground">Ore peste limita preferată: {distribution.excess}; zile cu trei ore la discipline de 7 ore/săptămână: {distribution.fallback}; perechi de ore neconsecutive: {distribution.separated}. Acestea sunt preferințe, nu blocaje.</p></details>}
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