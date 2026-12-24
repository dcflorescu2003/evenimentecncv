import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarRange, FlaskConical, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchInChunks } from "@/lib/supabase-chunk";
import { inferClassSetup, labErrorMessage, roomsUsedInTimetable, seedRoom, type TimetableLesson } from "@/lib/timetable-lab";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Draft = { id: string; name: string; academic_year: string; updated_at: string };

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("ro-RO", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Bucharest" });

/** Pregătește sălile și clasele unei variante noi pornind de la orarul existent al anului ales. */
async function buildSeed(year: string) {
  const [classesRes, roomsRes, schedulesRes] = await Promise.all([
    supabase.from("classes").select("id").eq("academic_year", year).eq("is_active", true),
    supabase.from("vr_rooms").select("id, name").eq("is_active", true),
    supabase.from("class_schedules").select("id, class_id").eq("academic_year", year),
  ]);
  for (const r of [classesRes, roomsRes, schedulesRes]) if (r.error) throw r.error;
  const classIds = (classesRes.data ?? []).map((c) => c.id);
  const classOfSchedule = new Map((schedulesRes.data ?? []).map((s) => [s.id, s.class_id]));

  let failed: Error | null = null;
  const entries = await fetchInChunks<{ schedule_id: string; period: number; room: string | null }>(
    [...classOfSchedule.keys()], 50,
    async (chunk, from, to) => {
      const res = await supabase.from("schedule_entries").select("schedule_id, period, room")
        .in("schedule_id", chunk).order("id").range(from, to);
      if (res.error) failed = res.error;
      return res;
    },
  );
  if (failed) throw failed;

  const lessons: TimetableLesson[] = entries.map((e) => ({ class_id: classOfSchedule.get(e.schedule_id)!, period: e.period, room: e.room }));
  const used = roomsUsedInTimetable(lessons);
  const rooms = (roomsRes.data ?? []).map((r) => seedRoom(r, used.has(r.name.trim().toLowerCase())));
  return { rooms, classes: inferClassSetup(classIds, lessons, rooms.map((r) => r.name)) };
}

export default function TimetableLabPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [toDelete, setToDelete] = useState<Draft | null>(null);

  const drafts = useQuery({
    queryKey: ["timetable-lab", "drafts"],
    queryFn: async () => {
      const { data, error } = await supabase.from("timetable_drafts")
        .select("id, name, academic_year, updated_at").order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Draft[];
    },
  });

  const years = useQuery({
    queryKey: ["timetable-lab", "years"],
    queryFn: async () => {
      const { data, error } = await supabase.from("classes").select("academic_year").eq("is_active", true);
      if (error) throw error;
      return [...new Set((data ?? []).map((c) => c.academic_year))].sort().reverse();
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const n = name.trim();
      const y = year || years.data?.[0];
      if (!n) throw new Error("Numele este obligatoriu");
      if (!y) throw new Error("Alege anul școlar");
      const seed = await buildSeed(y);
      const { data, error } = await supabase.rpc("create_timetable_draft", {
        p_name: n, p_academic_year: y, p_rooms: seed.rooms as never, p_classes: seed.classes as never,
      });
      if (error) throw error;
      // profesorii se pot prelua și ulterior din fila Profesori, deci un eșec aici nu anulează varianta
      const seeded = await supabase.rpc("seed_timetable_draft_teachers", { p_draft_id: data as string });
      if (seeded.error) toast.error("Profesorii nu au putut fi preluați; încearcă din fila Profesori.");
      return data as string;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["timetable-lab", "drafts"] });
      toast.success("Variantă creată din orarul existent");
      setOpen(false);
      navigate(`/admin/schedules/laborator/${id}`);
    },
    onError: (e: Error) => toast.error(labErrorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("timetable_drafts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["timetable-lab"] });
      setToDelete(null);
      toast.success("Variantă ștearsă");
    },
    onError: (e: Error) => toast.error(labErrorMessage(e)),
  });

  return (
    <div className="space-y-4">
      <Button variant="ghost" asChild><Link to="/admin/schedules"><ArrowLeft className="mr-2 h-4 w-4" />Înapoi la orarul curent</Link></Button>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold">Laborator orar</h1>
          <p className="mt-1 text-sm text-muted-foreground">Variante de lucru pentru orarul viitor.</p>
        </div>
        <Button className="w-full sm:w-auto" onClick={() => { setName(""); setYear(years.data?.[0] ?? ""); setOpen(true); }}>
          <Plus className="mr-2 h-4 w-4" />Variantă nouă
        </Button>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="flex items-center gap-2 font-medium"><CalendarRange className="h-4 w-4 text-primary" />Orarul curent</p>
            <p className="text-sm text-muted-foreground">Pentru schimbări în orarul folosit acum, deschide editorul pe clase. Salvarea de acolo modifică direct orarul real.</p>
          </div>
          <Button variant="outline" asChild className="shrink-0"><Link to="/admin/schedules">Deschide orarul curent</Link></Button>
        </CardContent>
      </Card>

      <Alert>
        <FlaskConical className="h-4 w-4" />
        <AlertTitle>Zonă de lucru separată</AlertTitle>
        <AlertDescription>
          Nimic de aici nu ajunge în orarul elevilor, al profesorilor sau în condică. Sălile și clasele sunt copiate în fiecare variantă.
        </AlertDescription>
      </Alert>

      {drafts.isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Se încarcă…</p>
      ) : drafts.isError ? (
        <p className="py-8 text-center text-sm text-destructive">Variantele nu au putut fi încărcate.</p>
      ) : !drafts.data?.length ? (
        <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">
          Nu există încă nicio variantă. Creează prima pornind de la orarul existent.
        </CardContent></Card>
      ) : (
        <div className="space-y-2">
          {drafts.data.map((d) => (
            <Card key={d.id}>
              <CardContent className="flex items-center justify-between gap-3 p-4">
                <Link to={`/admin/schedules/laborator/${d.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="text-sm text-muted-foreground">{d.academic_year} · modificată {fmtDate(d.updated_at)}</p>
                </Link>
                <Button variant="ghost" size="icon" title="Șterge varianta" onClick={() => setToDelete(d)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Variantă nouă</DialogTitle>
            <DialogDescription>
              Sălile, schimburile și sălile de bază se completează din orarul existent al anului ales. Le poți schimba apoi.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="draft-name">Denumire</Label>
              <Input id="draft-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Orar 2027–2028, varianta 1" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="draft-year">Clasele și orarul din anul</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger id="draft-year"><SelectValue placeholder="Alege anul" /></SelectTrigger>
                <SelectContent>
                  {(years.data ?? []).map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Anulează</Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              {create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Creează
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi varianta „{toDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Se șterg sălile și clasele configurate în această variantă. Orarul real și sălile din liceu rămân neschimbate.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={() => toDelete && remove.mutate(toDelete.id)}>Șterge</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
