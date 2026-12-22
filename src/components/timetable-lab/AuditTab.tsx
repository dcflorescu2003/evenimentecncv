import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { auditTimetable, type AuditInput } from "@/lib/timetable-lab-audit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function AuditTab({ draftId, input }: { draftId: string; input: AuditInput }) {
  const audit = useMemo(() => auditTimetable(input), [input]);
  const [params, setParams] = useSearchParams();
  const filter = params.get("audit_filter") ?? "all";
  const [ai, setAi] = useState<{ fingerprint: string; text: string; error?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fingerprint = JSON.stringify(input);
  const visible = audit.issues.filter(i => filter === "all" || i.level === filter);
  const open = (tab: string) => setParams(p => { const next = new URLSearchParams(p); next.set("tab", tab); return next; });
  async function explain() {
    setBusy(true); setAi(null);
    try {
      // The model receives no teacher/student names or raw school records, only an anonymized diagnostic.
      const labels = [...new Set([...input.teachers.map(t => t.name), ...input.classes.map(c => c.name), ...input.rooms.map(r => r.name)])].filter(Boolean).sort((a,b) => b.length-a.length);
      const anonymous = (text: string) => labels.reduce((s, name, i) => s.split(name).join(`Resursă ${i+1}`), text);
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Autentificarea a expirat. Conectează-te din nou.");
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/explain-timetable-audit`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ draftId, errors: audit.errors, warnings: audit.warnings, allocationCount: audit.allocationCount,
          findings: audit.issues.slice(0, 100).map(i => ({ level: i.level, text: anonymous(i.text), action: anonymous(i.action) })), omitted: Math.max(0, audit.issues.length - 100) }),
      });
      if (!res.ok || !res.body) { const result = await res.json(); throw new Error(result.error ?? "Explicația AI nu a putut fi încărcată."); }
      const reader = res.body.getReader(), decoder = new TextDecoder(); let buffer = "", result = "", ended = false;
      const line = (s: string) => { if (!s.trim()) return; const event = JSON.parse(s); if (event.error) throw new Error(event.error); if (event.delta) { result += event.delta; setAi({ fingerprint, text: result }); } if (event.done) ended = true; };
      for (;;) { const { done, value } = await reader.read(); buffer += decoder.decode(value, { stream: !done }); const lines = buffer.split("\n"); buffer = lines.pop() ?? ""; lines.forEach(line); if (done) break; }
      line(buffer);
      if (!ended || !result.trim()) throw new Error("Explicația AI nu s-a încheiat. Verificările exacte rămân disponibile.");
    } catch (e) { setAi(current => ({ fingerprint, text: current?.text ?? "", error: e instanceof Error ? e.message : "Analiza AI nu s-a încheiat." })); }
    finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <Card><CardHeader><CardTitle className="flex items-center gap-2 text-lg">{audit.errors ? <AlertTriangle className="h-5 w-5 text-destructive"/> : <CheckCircle2 className="h-5 w-5 text-primary"/>}{audit.errors ? "Blocaje de rezolvat înainte de generare" : "Nu s-au găsit blocaje în verificările efectuate"}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm"><p>{audit.errors} blocaje · {audit.warnings} avertizări · {audit.allocationCount} încadrări</p>
        <p className="text-muted-foreground">Auditul verifică condiții necesare, nu garantează că există un orar complet. Nu așază ore și nu modifică orarul real.</p>
        <p className="text-muted-foreground">Borne prudente: 5 zile, orele 1–12; pentru clasele de după-amiază, 4–12. Sfârșitul schimbului de dimineață nu este impus aici. Gruparea automată a profesorilor în mai puține zile rămâne o preferință; limita aleasă de mână este obligatorie.</p>
      </CardContent></Card>
    <div className="flex flex-wrap gap-2" aria-label="Filtre audit">{[["all","Toate"],["error","Blocaje"],["warning","Avertizări"]].map(([value,label]) => <Button key={value} size="sm" variant={filter===value?"default":"outline"} onClick={() => setParams(p=>{const n=new URLSearchParams(p);n.set("audit_filter",value);return n;},{replace:true})}>{label}</Button>)}</div>
    <div className="space-y-2" data-testid="audit-findings">{visible.map(i => <Card key={i.id}><CardContent className="space-y-2 p-4"><Badge variant={i.level==="error"?"destructive":"secondary"}>{i.level==="error"?"Blocaj":"Avertizare"}</Badge><p className="break-words text-sm font-medium">{i.text}</p><p className="text-sm text-muted-foreground">{i.action}</p><Button size="sm" variant="outline" onClick={()=>open(i.tab)}>Mergi la {({sali:"Săli",clase:"Clase",profesori:"Profesori",incadrari:"Încadrări",reguli:"Reguli săli"})[i.tab]}</Button></CardContent></Card>)}{!visible.length && <p className="text-sm text-muted-foreground">Nicio observație în acest filtru.</p>}</div>
    <Card><CardHeader><CardTitle className="text-base">Cerere și capacitate maximă</CardTitle></CardHeader><CardContent className="space-y-2"><p className="text-sm text-muted-foreground">Orele cuplate se numără o dată pentru profesor și clasă. La săli se numără fiecare activitate distinctă; rezervele sunt incluse. Limitele sunt optimiste și nu măsoară ferestrele.</p><div className="max-h-96 space-y-2 overflow-y-auto">{audit.loads.map((l,i)=><div key={i} className="flex items-start justify-between gap-3 border-b py-2 text-sm"><span className="min-w-0 break-words">{l.name}</span><span className="shrink-0 font-medium">{l.hours} / {l.capacity}</span></div>)}</div></CardContent></Card>
    <Card><CardHeader><CardTitle className="text-base">Explicații AI</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-muted-foreground">AI propune pașii următori pe baza observațiilor anonimizate, fără numele profesorilor sau elevilor. Folosește credite AI numai la apăsarea butonului; recomandările nu schimbă regulile și nu anulează blocajele.</p><Button onClick={explain} disabled={busy || !audit.allocationCount}>{busy?<Loader2 className="mr-2 h-4 w-4 animate-spin"/>:<Sparkles className="mr-2 h-4 w-4"/>}{busy?"Se explică observațiile…":"Explică observațiile cu AI"}</Button>{ai && ai.fingerprint !== fingerprint && <p className="text-sm text-muted-foreground">Datele s-au schimbat. Pornește o nouă explicație pentru observațiile actuale.</p>}{ai && ai.fingerprint===fingerprint && <>{ai.text && <p className="whitespace-pre-wrap break-words text-sm">{ai.text}</p>}{ai.error && <p role="alert" className="text-sm text-destructive">{ai.error}</p>}</>}</CardContent></Card>
  </div>;
}
