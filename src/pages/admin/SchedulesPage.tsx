import { Link } from "react-router-dom";
import DutyScheduleSection from "@/components/duty/DutyScheduleSection";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, Upload, Download, FileCode2, FilePlus2, Info, LayoutGrid } from "lucide-react";
import { toast } from "sonner";
import ScheduleGridEditor, { type EditorEntry } from "@/components/schedule/ScheduleGridEditor";
import ImportOrarXmlDialog from "@/components/schedule/ImportOrarXmlDialog";
import ImportOrarXmlBulkDialog, { type BulkImportResult } from "@/components/schedule/ImportOrarXmlBulkDialog";
import { DAYS, PERIODS } from "@/lib/schedule-periods";
import { applySubjectAlias } from "@/lib/schedule-aliases";

interface ClassRow {
  id: string;
  display_name: string;
  academic_year: string;
  grade_number: number;
  section: string | null;
  has_schedule: boolean;
}

const dayNameToNum = (s: string): number | null => {
  const norm = s.trim().toLowerCase();
  const map: Record<string, number> = {
    "1": 1, "2": 2, "3": 3, "4": 4, "5": 5,
    luni: 1, marti: 2, "marți": 2, miercuri: 3, joi: 4, vineri: 5,
  };
  return map[norm] ?? null;
};

export default function SchedulesPage() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ClassRow | null>(null);
  const [entries, setEntries] = useState<EditorEntry[]>([]);
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [xmlDialogOpen, setXmlDialogOpen] = useState(false);
  const [xmlBulkOpen, setXmlBulkOpen] = useState(false);
  const [bulkImporting, setBulkImporting] = useState(false);

  const loadClasses = async () => {
    setLoading(true);
    const { data: classRows } = await supabase
      .from("classes")
      .select("id, display_name, academic_year, grade_number, section")
      .eq("is_active", true)
      .order("grade_number")
      .order("section");
    const { data: schedules } = await supabase
      .from("class_schedules")
      .select("class_id, academic_year");
    const set = new Set((schedules ?? []).map((s) => `${s.class_id}|${s.academic_year}`));
    setClasses(
      (classRows ?? []).map((c) => ({
        ...c,
        has_schedule: set.has(`${c.id}|${c.academic_year}`),
      })),
    );
    setLoading(false);
  };

  useEffect(() => {
    loadClasses();
  }, []);

  const openClass = async (c: ClassRow) => {
    setSelected(c);
    setEntries([]);
    setScheduleId(null);
    const { data: schedule } = await supabase
      .from("class_schedules")
      .select("id")
      .eq("class_id", c.id)
      .eq("academic_year", c.academic_year)
      .maybeSingle();
    if (schedule) {
      const { data: rows } = await supabase
        .from("schedule_entries")
        .select("day_of_week, period, subject, teacher_name, room, teacher_ids")
        .eq("schedule_id", schedule.id);
      const mapped = (rows ?? []).map((r) => ({
        day_of_week: r.day_of_week,
        period: r.period,
        subject: r.subject ?? "",
        teacher_name: r.teacher_name ?? "",
        room: r.room ?? "",
        teacher_ids: r.teacher_ids ?? [],
      }));
      // Setăm împreună ca remount-ul (key depinde de scheduleId) să vadă deja entries populate.
      setEntries(mapped);
      setScheduleId(schedule.id);
    }
  };

  const persist = async (rows: EditorEntry[]) => {
    if (!selected) return;
    setSaving(true);
    try {
      let sid = scheduleId;
      if (!sid) {
        const { data: created, error } = await supabase
          .from("class_schedules")
          .insert({ class_id: selected.id, academic_year: selected.academic_year })
          .select("id")
          .single();
        if (error) throw error;
        sid = created.id;
        setScheduleId(sid);
      } else {
        await supabase.from("schedule_entries").delete().eq("schedule_id", sid);
      }

      if (rows.length > 0) {
        const payload = rows.map((r) => ({
          schedule_id: sid,
          day_of_week: r.day_of_week,
          period: r.period,
          subject: applySubjectAlias(r.subject.trim()),
          teacher_name: r.teacher_name.trim() || null,
          room: r.room.trim() || null,
          teacher_ids: r.teacher_ids ?? [],
        }));
        const { error: insErr } = await supabase.from("schedule_entries").insert(payload);
        if (insErr) throw insErr;
      }
      toast.success("Orar salvat");
      await loadClasses();
    } catch (e: any) {
      toast.error("Eroare la salvare: " + (e?.message ?? "necunoscută"));
    } finally {
      setSaving(false);
    }
  };

  const downloadModelCsv = () => {
    const header = "day,period,subject,teacher_name,room";
    const examples = [
      "1,1,Matematică,Popescu Ion,Sala 101",
      "1,2,Limba română,Ionescu Maria,Sala 102",
      "2,3,Fizică,Georgescu Andrei,Laborator Fizică",
      "3,5,Chimie,Petrescu Ana,Laborator Chimie",
      "4,7,Istorie,Dumitrescu Mihai,Sala 205",
      "5,9,Geografie,Stan Elena,Sala 108",
    ];
    const lines = [header, ...examples];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "model_orar.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success("Model CSV descărcat");
  };

  const handleCsvUpload = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      toast.error("CSV gol sau invalid");
      return;
    }
    const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
    const idx = {
      day: header.indexOf("day"),
      period: header.indexOf("period"),
      subject: header.indexOf("subject"),
      teacher: header.indexOf("teacher_name"),
      room: header.indexOf("room"),
    };
    if (idx.day < 0 || idx.period < 0 || idx.subject < 0) {
      toast.error("Header CSV incorect (necesar: day, period, subject)");
      return;
    }
    const rows: EditorEntry[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const day = dayNameToNum(cols[idx.day] ?? "");
      const period = parseInt(cols[idx.period] ?? "", 10);
      const subject = applySubjectAlias(cols[idx.subject] ?? "");
      if (!day || !period || !subject) continue;
      rows.push({
        day_of_week: day,
        period,
        subject,
        teacher_name: idx.teacher >= 0 ? cols[idx.teacher] ?? "" : "",
        room: idx.room >= 0 ? cols[idx.room] ?? "" : "",
      });
    }
    if (rows.length === 0) {
      toast.error("Niciun rând valid în CSV");
      return;
    }
    setEntries(rows);
    toast.success(`${rows.length} rânduri încărcate. Verifică și apasă „Salvează".`);
  };

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
            <ArrowLeft className="mr-1 h-4 w-4" /> Înapoi
          </Button>
          <div>
            <h1 className="font-display text-xl font-semibold">{selected.display_name}</h1>
            <p className="text-xs text-muted-foreground">An academic: {selected.academic_year}</p>
          </div>
        </div>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-base">Editor · orarul curent</CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={downloadModelCsv}
              >
                <Download className="mr-1 h-4 w-4" /> Model CSV
              </Button>
              <input
                id="csv-upload"
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCsvUpload(f);
                  e.target.value = "";
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => document.getElementById("csv-upload")?.click()}
              >
                <Upload className="mr-1 h-4 w-4" /> Import CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setXmlDialogOpen(true)}
              >
                <FileCode2 className="mr-1 h-4 w-4" /> Import XML aSc
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-xs text-muted-foreground space-y-1">
              <p>
                Format CSV: <code>day,period,subject,teacher_name,room</code> — <code>day</code> = 1-5 sau Luni/Marți/.../Vineri. Importul înlocuiește toate orele afișate până la următoarea salvare.
              </p>
              <p>
                Ore disponibile: {PERIODS.map((p) => `Ora ${p.period} (${p.start}-${p.end})`).join(", ")}
              </p>
            </div>
            <ScheduleGridEditor
              key={selected.id + (scheduleId ?? "")}
              initial={entries}
              onSave={persist}
              saving={saving}
            />
          </CardContent>
        </Card>

        <ImportOrarXmlDialog
          open={xmlDialogOpen}
          onOpenChange={setXmlDialogOpen}
          defaultClassName={selected.display_name.replace(/^Clasa\s+/i, "").trim()}
          onImport={(rows) => setEntries(rows)}
        />
      </div>
    );
  }

  const handleBulkImport = async (results: BulkImportResult[]) => {
    setBulkImporting(true);
    try {
      let okClasses = 0;
      let totalRows = 0;
      const errors: string[] = [];

      for (const r of results) {
        const cls = classes.find((c) => c.id === r.classId);
        if (!cls) continue;
        try {
          let sid: string | null = null;
          const { data: existing } = await supabase
            .from("class_schedules")
            .select("id")
            .eq("class_id", cls.id)
            .eq("academic_year", cls.academic_year)
            .maybeSingle();
          if (existing) {
            sid = existing.id;
            await supabase.from("schedule_entries").delete().eq("schedule_id", sid);
          } else {
            const { data: created, error } = await supabase
              .from("class_schedules")
              .insert({ class_id: cls.id, academic_year: cls.academic_year })
              .select("id")
              .single();
            if (error) throw error;
            sid = created.id;
          }
          if (r.entries.length > 0) {
            const payload = r.entries.map((e) => ({
              schedule_id: sid,
              day_of_week: e.day_of_week,
              period: e.period,
              subject: applySubjectAlias(e.subject.trim()),
              teacher_name: e.teacher_name.trim() || null,
              room: e.room.trim() || null,
              teacher_ids: e.teacher_ids ?? [],
            }));
            const { error: insErr } = await supabase.from("schedule_entries").insert(payload);
            if (insErr) throw insErr;
          }
          okClasses += 1;
          totalRows += r.entries.length;
        } catch (e: any) {
          errors.push(`${cls.display_name}: ${e?.message ?? "eroare"}`);
        }
      }

      if (errors.length === 0) {
        toast.success(`Import reușit: ${okClasses} clase, ${totalRows} ore`);
      } else {
        toast.warning(
          `Import parțial: ${okClasses} clase, ${totalRows} ore. Erori: ${errors.slice(0, 3).join("; ")}${errors.length > 3 ? "…" : ""}`,
        );
      }
      await loadClasses();
    } finally {
      setBulkImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Orarul curent</h1>
          <p className="text-sm text-muted-foreground">
            Editează orarul folosit acum, pe fiecare clasă. Zilele sunt L-V, până la 12 ore pe zi.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
        <Button asChild><Link to="/admin/schedules/master"><LayoutGrid className="mr-2 h-4 w-4" />Master · editează toate clasele</Link></Button>
        <Button variant="outline" asChild><Link to="/admin/schedules/laborator">Laborator · variante viitoare</Link></Button>
        <Button variant="outline" asChild><Link to="/admin/schedules/condica">Condică de prezență</Link></Button>
        <Button variant="outline" asChild><Link to="/admin/schedules/lookup">Caută elev / clasă</Link></Button>
        <Button asChild>
          <Link to="/admin/schedules/import"><Upload className="mr-2 h-4 w-4" />Import orare (toate fișierele)</Link>
        </Button>
        </div>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Orar real, separat de laborator</AlertTitle>
        <AlertDescription>
          Salvarea de aici modifică direct orarul curent vizibil elevilor și profesorilor. Variantele pentru anul viitor se pregătesc separat în Laborator orar și nu se publică automat.
        </AlertDescription>
      </Alert>

      {loading ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/40">
                <tr>
                  <th className="p-3 text-left text-xs font-medium text-muted-foreground">Clasă</th>
                  <th className="p-3 text-left text-xs font-medium text-muted-foreground">An academic</th>
                  <th className="p-3 text-left text-xs font-medium text-muted-foreground">Stare</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-3 font-medium">{c.display_name}</td>
                    <td className="p-3 text-muted-foreground">{c.academic_year}</td>
                    <td className="p-3">
                      {c.has_schedule ? (
                        <Badge variant="default">Are orar</Badge>
                      ) : (
                        <Badge variant="outline">Fără orar</Badge>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => openClass(c)}>
                        {c.has_schedule ? "Editează" : "Creează"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <div className="border-t pt-4">
        <DutyScheduleSection />
      </div>

      <ImportOrarXmlBulkDialog
        open={xmlBulkOpen}
        onOpenChange={setXmlBulkOpen}
        classes={classes.map((c) => ({
          id: c.id,
          display_name: c.display_name,
          grade_number: c.grade_number,
          section: c.section,
          academic_year: c.academic_year,
        }))}
        onImport={handleBulkImport}
      />
    </div>
  );
}

