import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { AuditInput } from "@/lib/timetable-lab-audit";
import { generatorSnapshot, type GeneratorInput } from "@/lib/timetable-lab-generator";
import { ANALYSIS_TABS, buildSetupProfile, restoreNames, type SetupAnalysis } from "@/lib/timetable-lab-analysis";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface Stored { fingerprint: string; analysis?: SetupAnalysis; error?: string }
const SEVERITY = { high: { label: "Important", variant: "destructive" }, medium: { label: "De verificat", variant: "default" }, low: { label: "Observație", variant: "secondary" } } as const;

async function analyze(draftId: string, input: GeneratorInput): Promise<SetupAnalysis> {
  const { payload, names } = buildSetupProfile(input as AuditInput, input.options);
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error("Autentificarea a expirat. Conectează-te din nou.");
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/analyze-timetable-setup`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    body: JSON.stringify({ draftId, profile: payload }),
  });
  if (!res.ok || !res.body) { const body = await res.json().catch(() => ({})); throw new Error(body.error ?? "Analiza AI nu a putut fi pornită."); }
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let buffer = "", analysis: SetupAnalysis | null = null;
  const line = (s: string) => { if (!s.trim()) return; const event = JSON.parse(s); if (event.error) throw new Error(event.error); if (event.analysis) analysis = event.analysis; };
  for (;;) { const { done, value } = await reader.read(); buffer += decoder.decode(value, { stream: !done }); const lines = buffer.split("\n"); buffer = lines.pop() ?? ""; lines.forEach(line); if (done) break; }
  line(buffer);
  if (!analysis) throw new Error("Analiza AI nu s-a încheiat. Poți genera orarul și fără ea.");
  return restoreNames(analysis, names);
}

/** The answer lives in the query cache, so it survives moving to another tab to fix something. */
export default function SetupAnalysisCard({ draftId, input, disabled }: { draftId: string; input: GeneratorInput; disabled?: boolean }) {
  const [, setParams] = useSearchParams();
  const qc = useQueryClient();
  const key = ["timetable-lab", "analysis", draftId];
  const { data } = useQuery<Stored | null>({ queryKey: key, queryFn: () => null, enabled: false, gcTime: Infinity });
  const busy = useIsMutating({ mutationKey: key }) > 0;
  const run = useMutation({ mutationKey: key, mutationFn: async (value: GeneratorInput) => {
    const fingerprint = generatorSnapshot(value);
    try { qc.setQueryData<Stored>(key, { fingerprint, analysis: await analyze(draftId, value) }); }
    catch (e) { qc.setQueryData<Stored>(key, { fingerprint, error: e instanceof Error ? e.message : "Analiza AI nu s-a încheiat." }); }
  } });
  const open = (tab: string) => setParams(p => { const next = new URLSearchParams(p); next.set("tab", tab); return next; });
  const stale = !!data && data.fingerprint !== generatorSnapshot(input);
  const analysis = data?.analysis;

  return <Card><CardHeader className="pb-3"><CardTitle className="text-base">1 · Verifică înainte de calcul</CardTitle><div className="flex flex-wrap gap-2"><Badge variant="secondary">Opțional</Badge><Badge variant="outline">Folosește credite AI</Badge></div><p className="text-sm text-muted-foreground">Util după modificarea încadrărilor sau regulilor. Analiza oferă sfaturi; nu influențează automat generarea și nu este necesară pentru modul aprofundat.</p></CardHeader><CardContent>
    <details className="group"><summary className="cursor-pointer text-sm font-medium text-primary">Analiza AI · deschide explicațiile și analiza</summary><div className="mt-4 space-y-3">
    <p className="text-sm text-muted-foreground">AI citește încadrările, cuplajele, disponibilitatea, sălile și regulile și îți spune unde e strâns sau neclar. Nu primește numele profesorilor și nu modifică nimic. Folosește credite AI doar când apeși butonul.</p>
    <Button variant="outline" onClick={() => run.mutate(input)} disabled={busy || disabled || !input.allocations.length}>
      {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}{busy ? "AI analizează varianta…" : data ? "Analizează din nou" : "Analizează cu AI"}
    </Button>
    {busy && <p role="status" className="text-sm text-muted-foreground">O analiză atentă poate dura 1–2 minute.</p>}
    {!busy && data?.error && <p role="alert" className="text-sm text-destructive">{data.error}</p>}
    {!busy && analysis && <div className="space-y-3">
      {stale && <p className="text-sm text-destructive">Datele s-au schimbat după această analiză. Analizează din nou.</p>}
      <p className="break-words text-sm">{analysis.summary}</p>
      {/* Scrolls on its own, so the generation buttons below stay close. */}
      <div className="max-h-[28rem] space-y-3 overflow-y-auto" data-testid="analysis-details">
        {analysis.risks.map((r, i) => <div key={i} className="space-y-2 rounded-md border p-3">
          <Badge variant={SEVERITY[r.severity].variant}>{SEVERITY[r.severity].label}</Badge>
          <p className="break-words text-sm font-medium">{r.title}</p>
          <p className="break-words text-sm text-muted-foreground">{r.explanation}</p>
          <p className="break-words text-sm">{r.action}</p>
          <Button size="sm" variant="outline" onClick={() => open(r.tab)}>Mergi la {ANALYSIS_TABS[r.tab]}</Button>
        </div>)}
        {analysis.questions.length > 0 && <div className="space-y-1">
          <p className="text-sm font-medium">De lămurit</p>
          <ul className="list-disc space-y-1 pl-5 text-sm">{analysis.questions.map((q, i) => <li key={i} className="break-words">{q}</li>)}</ul>
        </div>}
      </div>
    </div>}
  </div></details></CardContent></Card>;
}
