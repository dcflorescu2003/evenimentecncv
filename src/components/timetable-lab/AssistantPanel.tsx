import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { GenerationResult, GeneratorInput } from "@/lib/timetable-lab-generator";
import { proposeChanges, type ChangeVariant, type MoveStep } from "@/lib/timetable-lab-assistant";
import type { GapReduction } from "@/lib/timetable-lab-gaps";
import { DAY_NAMES, assistantCatalogue, maskTeachers, resolveIntent } from "@/lib/timetable-lab-assistant-request";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import { Badge } from "@/components/ui/badge";

interface Outcome { base: GenerationResult; understood: string | null; note: string | null; error: string | null; variants: ChangeVariant[]; reduction: GapReduction | null }

/** AI interprets the request; the variants are computed and re-validated locally and applied only on demand. */
export default function AssistantPanel({ draftId, input, result, disabled, onApply }: {
  draftId: string; input: GeneratorInput; result: GenerationResult; disabled: boolean; onApply: (result: GenerationResult) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const worker = useRef<{ instance: Worker; stop: () => void } | null>(null);
  const [optimising, setOptimising] = useState(false);
  useEffect(() => () => { worker.current?.instance.terminate(); }, []);
  /** Runs the search off the screen thread; no AI credits are involved. */
  const optimise = (base: GenerationResult, priority: string[]) => new Promise<GapReduction | null>((resolve, reject) => {
    const instance = new Worker(new URL("../../lib/timetable-lab-gaps.worker.ts", import.meta.url), { type: "module" });
    const finish = () => { instance.terminate(); worker.current = null; setOptimising(false); };
    worker.current = { instance, stop: () => { finish(); resolve(null); } };
    setOptimising(true);
    setStatus("Se reduc ferestrele profesorilor… circa 20 de secunde.");
    instance.onmessage = e => { finish(); if (e.data.type === "result") resolve(e.data.reduction); else reject(new Error("Calculul nu a putut fi încheiat.")); };
    instance.onerror = () => { finish(); reject(new Error("Calculul a fost întrerupt. Încearcă din nou.")); };
    instance.postMessage({ input, result: base, priority });
  });
  const reductionOutcome = (reduction: GapReduction | null): Partial<Outcome> => !reduction ? { note: "Calculul a fost oprit. Nu s-a modificat nimic." }
    : reduction.result ? { reduction } : { note: reduction.before ? "Nu am găsit acum o variantă cu mai puține ferestre fără să încalc regulile. Poți încerca din nou după alte mutări." : "Profesorii nu au ferestre în acest orar." };
  const outcomeFor = (base: GenerationResult) => (o: Partial<Outcome>) => setOutcome({ base, understood: null, note: null, error: null, variants: [], reduction: null, ...o });
  async function reduceAll() {
    const base = result, done = outcomeFor(base);
    setBusy(true); setOutcome(null);
    try { done(reductionOutcome(await optimise(base, []))); }
    catch (e) { done({ error: e instanceof Error ? e.message : "Calculul nu a putut fi încheiat." }); }
    finally { setBusy(false); setStatus(""); }
  }
  const allocations = useMemo(() => new Map(input.allocations.map(a => [a.id, a])), [input]);
  const nameOf = (list: { id: string; name: string }[], id: string | null) => list.find(x => x.id === id)?.name ?? "—";
  const join = (items: string[]) => [...new Set(items)].join(" / ");
  const describe = (m: MoveStep) => {
    const rows = m.allocation_ids.map(id => allocations.get(id)!);
    const rooms = (ids: string[]) => join(ids.map(id => nameOf(input.rooms, id)));
    const place = (p: MoveStep["from"]) => `${DAY_NAMES[p.day - 1]}, ora ${p.period}`;
    return { title: `${join(rows.map(a => nameOf(input.classes, a.draft_class_id)))} · ${join(rows.map(a => a.subject))} · ${join(rows.map(a => nameOf(input.teachers, a.draft_teacher_id)))}`,
      change: `${place(m.from)} → ${place(m.to)}`, rooms: rooms(m.from.room_ids) === rooms(m.to.room_ids) ? rooms(m.to.room_ids) : `${rooms(m.from.room_ids)} → ${rooms(m.to.room_ids)}` };
  };
  async function ask() {
    const base = result, done = outcomeFor(base);
    setBusy(true); setOutcome(null); setStatus("Se pregătește cererea…");
    try {
      // Teacher names never leave the browser: they are replaced with codes, and unclear names stop the request.
      const masked = maskTeachers(text, input);
      if (masked.ambiguous.length) return done({ note: `„${masked.ambiguous.join("”, „")}” se potrivește mai multor profesori. Scrie numele complet, ca în lista de profesori.` });
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Autentificarea a expirat. Conectează-te din nou.");
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/interpret-timetable-request`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ draftId, message: masked.text, options: input.options, catalogue: assistantCatalogue(input) }),
      });
      if (!res.ok || !res.body) { const failed = await res.json().catch(() => ({})); throw new Error(failed.error ?? "Cererea nu a putut fi interpretată."); }
      const reader = res.body.getReader(), decoder = new TextDecoder(); let buffer = "", intent: unknown;
      const line = (s: string) => { if (!s.trim()) return; const event = JSON.parse(s); if (event.error) throw new Error(event.error); if (event.status) setStatus(event.status); if (event.intent) intent = event.intent; };
      for (;;) { const { done: end, value } = await reader.read(); buffer += decoder.decode(value, { stream: !end }); const lines = buffer.split("\n"); buffer = lines.pop() ?? ""; lines.forEach(line); if (end) break; }
      line(buffer);
      if (!intent) throw new Error("Cererea nu a fost interpretată până la capăt. Nu s-a modificat nimic.");
      const resolved = resolveIntent(intent, input);
      if (resolved.status !== "ok" || !resolved.request) return done({ note: resolved.message });
      setStatus("Se caută variante valide…");
      await new Promise(r => setTimeout(r, 0)); // lasă starea să se afișeze înainte de calcul
      const { goal, select, priority = [] } = resolved.request;
      const whole = goal === "reduce_gaps" && !select.classId && (!select.teacherId || priority.length > 0);
      const proposals = whole ? null : proposeChanges(input, base, resolved.request);
      // For one teacher, small changes come first; if none helps, the whole timetable is searched.
      if (whole || (goal === "reduce_gaps" && select.teacherId && !proposals!.variants.length)) {
        const targets = [...new Set([...priority, ...(select.teacherId ? [select.teacherId] : [])])];
        done({ understood: resolved.message, ...reductionOutcome(await optimise(base, targets)) });
      } else done({ understood: resolved.message, note: proposals!.message, variants: proposals!.variants });
    } catch (e) { done({ error: e instanceof Error ? e.message : "Cererea nu a putut fi interpretată." }); }
    finally { setBusy(false); setStatus(""); }
  }
  const shown = outcome && outcome.base === result ? outcome : null;
  return <section className="space-y-3 rounded-md border p-3" aria-label="Asistent AI" data-testid="timetable-assistant">
    <div className="grid gap-3 lg:grid-cols-2">
      <div className="space-y-2 rounded-lg bg-muted/30 p-3">
        <div className="flex flex-wrap items-center gap-2"><h4 className="text-sm font-semibold">Optimizează ferestrele</h4><Badge variant="outline">Fără credite AI</Badge></div>
        <p className="text-sm text-muted-foreground">Încearcă să reducă ferestrele profesorilor din propunerea actuală, inclusiv după mutări manuale. Poate reorganiza multe ore; aplici rezultatul doar dacă îl alegi.</p>
        <Button variant="secondary" className="h-auto min-h-10 whitespace-normal" onClick={reduceAll} disabled={disabled || busy || !result.teacherGaps}>Reduce ferestrele tuturor profesorilor ({result.teacherGaps})</Button>
        {!result.teacherGaps && <p className="text-xs text-muted-foreground">Profesorii nu au ferestre de redus.</p>}
      </div>
      <details className="rounded-lg border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Asistent AI · cere o schimbare <Badge variant="outline" className="ml-2">Folosește credite AI</Badge></summary>
        <p className="mt-2 text-sm text-muted-foreground">Pentru o schimbare precisă sau priorități la profesori. AI înțelege cererea, iar aplicația calculează variante care respectă regulile obligatorii. Nimic nu se schimbă până nu aplici o variantă.</p>
        <p className="mt-2 text-xs text-muted-foreground">Ex.: „Redu ferestrele, mai ales la Popescu Ion”. Numele profesorilor sunt înlocuite cu coduri. Regulile permanente se modifică în filele laboratorului.</p>
        <div className="mt-3 space-y-1"><Label htmlFor="assistant-request">Cererea ta</Label>
          <Textarea id="assistant-request" value={text} maxLength={1000} rows={3} disabled={busy} onChange={e => setText(e.target.value)} placeholder="Ex.: Redu ferestrele profesorului Popescu Ion" /></div>
        <Button className="mt-3" onClick={ask} disabled={disabled || busy || text.trim().length < 3}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}{busy ? "Se caută variante…" : "Propune variante"}</Button>
      </details>
    </div>
    {optimising && <Button variant="outline" onClick={() => worker.current?.stop()}>Oprește calculul</Button>}
    {busy && <p role="status" className="text-sm">{status}</p>}
    {outcome && !shown && !busy && <p className="text-sm text-muted-foreground">Orarul s-a schimbat de la ultima cerere. Cere variante noi pentru orarul actual.</p>}
    {shown && <div className="space-y-3" role="status">
      {shown.understood && <p className="break-words text-sm"><span className="font-medium">Interpretare: </span>{shown.understood}</p>}
      {shown.note && <p className="break-words text-sm">{shown.note}</p>}
      {shown.error && <p role="alert" className="break-words text-sm text-destructive">{shown.error}</p>}
      {shown.reduction?.result && <div className="space-y-2 rounded-md bg-muted p-3 text-sm" data-testid="gap-reduction">
        <p className="font-medium">Ferestre profesori: {shown.reduction.before} → {shown.reduction.after}</p>
        <p>{shown.reduction.moved === 1 ? "O oră își schimbă locul" : `Ore care își schimbă locul: ${shown.reduction.moved}`} (inclusiv dintre cele mutate de mână) · ferestre clase: {result.classGaps} → {shown.reduction.result.classGaps}.</p>
        <ul className="max-h-40 overflow-y-auto text-xs" aria-label="Profesori cu ferestre modificate">{shown.reduction.teachers.map(t => <li key={t.id}>{t.name}: {t.before} → {t.after}</li>)}</ul>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={disabled || busy} onClick={() => { onApply(shown.reduction!.result!); setOutcome(null); }}>Aplică orarul cu mai puține ferestre</Button>
          <Button size="sm" variant="outline" onClick={() => setOutcome(null)}>Renunță</Button>
        </div>
      </div>}
      {shown.variants.map((v, i) => <div key={i} className="space-y-2 rounded-md bg-muted p-3 text-sm" data-testid="assistant-variant">
        <p className="font-medium">Varianta {i + 1} · {v.moves.length === 1 ? "o mutare" : `${v.moves.length} mutări`}</p>
        <ul className="space-y-2">{v.moves.map((m, j) => { const d = describe(m); return <li key={j} className="break-words"><p>{d.title}{!m.requested && <span className="text-muted-foreground"> · mutată ca să facă loc</span>}</p><p className="text-xs text-muted-foreground">{d.change} · sală: {d.rooms}</p></li>; })}</ul>
        <p>Ferestre profesori: {result.teacherGaps} → {v.result.teacherGaps} · ferestre clase: {result.classGaps} → {v.result.classGaps}</p>
        <Button size="sm" disabled={disabled || busy} onClick={() => { onApply(v.result); setOutcome(null); }}>Aplică varianta {i + 1}</Button>
      </div>)}
      {shown.variants.length > 0 && <p className="text-xs text-muted-foreground">Variantele respectă regulile obligatorii ale laboratorului. Efectivele grupelor și capacitățile provizorii rămân de confirmat. După aplicare poți anula mutarea sau salva rezultatul în laborator.</p>}
    </div>}
  </section>;
}
