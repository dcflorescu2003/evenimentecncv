import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, pointerWithin, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { ArrowLeft, Info, Loader2, Save, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchInChunks } from "@/lib/supabase-chunk";
import { fetchTimetableTeacherNames } from "@/lib/timetable-names";
import { classGapList, classGapText, coupledEntries } from "@/lib/timetable-lab-workshop";
import type { GeneratedEntry, GenerationResult } from "@/lib/timetable-lab-generator";
import MasterView from "@/components/timetable-lab/MasterView";
import {
  buildCurrentTimetableModel,
  currentTimetableUpdates,
  currentTimetableWarnings,
  previewCurrentMasterDrop,
  previewCurrentMasterRoomDrop,
  type CurrentScheduleEntry,
  type CurrentTimetableClass,
  type CurrentTimetableRoom,
} from "@/lib/current-timetable-master";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

const QUERY_KEY = ["current-timetable-master"];
const DAYS = ["Luni", "Marți", "Miercuri", "Joi", "Vineri"];

type EntryRow = Omit<CurrentScheduleEntry, "class_id">;

export default function CurrentTimetableMasterPage() {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view = params.get("atelier_view") === "master_sali" ? "master_sali" : "master";
  const dayFilter = params.get("atelier_day") ?? "toate";
  const [working, setWorking] = useState<GenerationResult | null>(null);
  const [history, setHistory] = useState<GenerationResult[]>([]);
  const [dragged, setDragged] = useState<GeneratedEntry | null>(null);
  const [editing, setEditing] = useState<GeneratedEntry | null>(null);
  const [editDay, setEditDay] = useState(1);
  const [editPeriod, setEditPeriod] = useState(1);
  const [editRoom, setEditRoom] = useState("");

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const classes: CurrentTimetableClass[] = [];
      for (let from = 0; ; from += 1000) {
        const res = await supabase.from("classes")
          .select("id, display_name, academic_year, grade_number, section")
          .eq("is_active", true).order("grade_number").order("section").order("id").range(from, from + 999);
        if (res.error) throw res.error;
        classes.push(...(res.data ?? []));
        if (!res.data || res.data.length < 1000) break;
      }
      const classById = new Map(classes.map(c => [c.id, c]));
      const classIds = classes.map(c => c.id);
      const schedulesRes = classIds.length
        ? await supabase.from("class_schedules").select("id, class_id, academic_year").in("class_id", classIds)
        : { data: [], error: null };
      if (schedulesRes.error) throw schedulesRes.error;
      const classBySchedule = new Map((schedulesRes.data ?? [])
        .filter(s => classById.get(s.class_id)?.academic_year === s.academic_year)
        .map(s => [s.id, s.class_id]));
      const rows = await fetchInChunks<EntryRow>([...classBySchedule.keys()], 50, async (chunk, from, to) => {
        const res = await supabase.from("schedule_entries")
          .select("id, schedule_id, day_of_week, period, subject, teacher_name, room, teacher_ids")
          .in("schedule_id", chunk).order("id").range(from, to);
        if (res.error) throw res.error;
        return res;
      });
      const roomsRes = await supabase.from("vr_rooms").select("id, name").eq("is_active", true).order("name");
      if (roomsRes.error) throw roomsRes.error;
      const teacherNames = await fetchTimetableTeacherNames();
      const entries: CurrentScheduleEntry[] = rows.map(row => ({
        ...row,
        class_id: classBySchedule.get(row.schedule_id)!,
        teacher_ids: row.teacher_ids ?? [],
      }));
      return { classes, entries, rooms: (roomsRes.data ?? []) as CurrentTimetableRoom[], teacherNames };
    },
  });

  const model = useMemo(() => query.data ? buildCurrentTimetableModel(query.data) : null, [query.data]);
  const dirty = useMemo(() => !!model && !!working && JSON.stringify(working.entries) !== JSON.stringify(model.result.entries), [model, working]);
  useEffect(() => {
    if (!model) return;
    setWorking(model.result);
    setHistory([]);
  }, [model]);

  const save = useMutation({
    mutationFn: async () => {
      if (!model || !working) throw new Error("Orarul nu este încărcat.");
      const updates = currentTimetableUpdates(model, working);
      if (!updates.length) return 0;
      const { data, error } = await supabase.rpc("save_current_timetable_changes", {
        p_changes: updates.map(({ id, day_of_week, period, room }) => ({ id, day_of_week, period, room })),
      });
      if (error) throw error;
      return data ?? updates.length;
    },
    onSuccess: async count => {
      toast.success(count ? `${count} ${count === 1 ? "oră actualizată" : "ore actualizate"} în orarul curent.` : "Nu există modificări de salvat.");
      setHistory([]);
      if (count) await qc.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e: Error) => toast.error(`Salvarea a eșuat: ${e.message}`),
  });

  const warnings = useMemo(() => model && working ? currentTimetableWarnings(model.input, working.entries) : [], [model, working]);
  const gaps = useMemo(() => model && working ? classGapList(model.input, working.entries) : [], [model, working]);
  const mouse = useSensor(MouseSensor, { activationConstraint: { distance: 4 } });
  const touch = useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } });
  const sensors = useSensors(mouse, touch);

  const setParam = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    next.set(key, value);
    return next;
  }, { replace: true });

  const apply = (next: GenerationResult) => {
    if (!working) return;
    setHistory(previous => [...previous, working].slice(-20));
    setWorking(next);
  };

  const drop = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    if (!model || !working || save.isPending || !over) return;
    const selected = active.data.current?.entry as GeneratedEntry | undefined;
    const target = over.data.current as { day: number; period: number; classId?: string; roomId?: string } | undefined;
    if (!selected || !target) return;
    const next = target.roomId
      ? previewCurrentMasterRoomDrop(model.input, working, selected, target.roomId, target.day, target.period)
      : target.classId
        ? previewCurrentMasterDrop(model.input, working, selected, target.classId, target.day, target.period)
        : null;
    if (!next || next.unchanged) return;
    if (next.issues.length) {
      toast.error(next.issues.join(" "));
      return;
    }
    apply(next.result);
    if (next.warnings.length) toast.warning("Mutare aplicată cu avertismente. Poți continua să repari orarul.");
    else toast.success("Mutare aplicată. Nu este salvată încă în orarul curent.");
  };

  const open = (entry: GeneratedEntry) => {
    setEditing(entry);
    setEditDay(entry.day);
    setEditPeriod(entry.period);
    setEditRoom(entry.room_id || model?.input.rooms[0]?.id || "");
  };

  const applyDialog = () => {
    if (!model || !working || !editing || !editRoom) return;
    const next = previewCurrentMasterRoomDrop(model.input, working, editing, editRoom, editDay, editPeriod);
    if (next.issues.length) {
      toast.error(next.issues.join(" "));
      return;
    }
    if (!next.unchanged) {
      apply(next.result);
      if (next.warnings.length) toast.warning("Mutare aplicată cu avertismente. Poți continua să repari orarul.");
      else toast.success("Mutare aplicată. Nu este salvată încă în orarul curent.");
    }
    setEditing(null);
  };

  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-[70vh] w-full" /></div>;
  if (query.isError || !model || !working) return <p className="py-8 text-center text-sm text-destructive">Orarul curent nu a putut fi încărcat.</p>;

  const years = [...new Set(query.data!.classes.map(c => c.academic_year))].join(", ");
  const editingAllocation = editing ? model.input.allocations.find(a => a.id === editing.allocation_id) : null;
  const coupled = editing ? coupledEntries(model.input, working.entries, editing) : [];

  return (
    <div className="space-y-4" data-testid="current-timetable-master-page">
      <Button variant="ghost" asChild><Link to="/admin/schedules"><ArrowLeft className="mr-2 h-4 w-4" />Înapoi la orarul curent</Link></Button>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold">Orarul curent · Master</h1>
          <p className="mt-1 text-sm text-muted-foreground">Toate clasele și sălile, cu mutări prin tragere. An academic: {years || "—"}.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={dirty ? "secondary" : "outline"}>{dirty ? "Nesalvat" : "Salvat"}</Badge>
          <Button variant="outline" disabled={!history.length || save.isPending} onClick={() => {
            const previous = history[history.length - 1];
            if (!previous) return;
            setHistory(h => h.slice(0, -1));
            setWorking(previous);
                  }}><Undo2 className="mr-2 h-4 w-4" />Anulează ultima modificare</Button>
          <Button disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {save.isPending ? "Se salvează…" : "Salvează în orarul curent"}
          </Button>
        </div>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Editor pentru orarul real</AlertTitle>
        <AlertDescription>Trage orele între intervale sau săli. Mutările rămân doar în pagină până apeși „Salvează în orarul curent”. Laboratorul pentru anul viitor nu este modificat.</AlertDescription>
      </Alert>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Vizualizări orar curent">
        <Button aria-pressed={view === "master"} variant={view === "master" ? "default" : "outline"} onClick={() => setParam("atelier_view", "master")}>Master · toate clasele</Button>
        <Button aria-pressed={view === "master_sali"} variant={view === "master_sali" ? "default" : "outline"} onClick={() => setParam("atelier_view", "master_sali")}>Master · toate sălile</Button>
      </div>
      <div className="w-full max-w-xs space-y-1">
        <Label htmlFor="current-master-day">Zi afișată</Label>
        <Select value={dayFilter} onValueChange={value => setParam("atelier_day", value)}>
          <SelectTrigger id="current-master-day"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="toate">Toată săptămâna</SelectItem>{DAYS.map((day, index) => <SelectItem key={day} value={String(index + 1)}>{day}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <p className="rounded-md bg-muted/30 p-3 text-sm text-muted-foreground">{view === "master" ? "Trage o oră pe alt interval al aceleiași clase. Dacă locul este ocupat, orele se schimbă între ele. Sala apare sub profesor." : "Trage o oră pe rândul altei săli pentru a schimba sala. Pe altă coloană muți și ziua sau ora. Pe telefon, ține apăsat înainte de a trage."}</p>

      {warnings.length > 0 && <details role="status" aria-label="Avertismente orar curent" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-destructive">Avertismente în orar ({warnings.length})</summary>
        <ul className="mt-2 max-h-40 overflow-y-auto text-destructive">{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
      </details>}
      {gaps.length > 0 && <details role="status" aria-label="Ferestre în orarul curent" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
        <summary className="cursor-pointer font-medium text-destructive">Clase cu ferestre ({gaps.length})</summary>
        <ul className="mt-2 max-h-32 overflow-y-auto text-destructive">{gaps.map(gap => <li key={`${gap.classId}-${gap.day}`}>{classGapText(gap)}</li>)}</ul>
      </details>}

      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragStart={event => setDragged(event.active.data.current?.entry ?? null)} onDragCancel={() => setDragged(null)} onDragEnd={drop}>
        <MasterView
          mode={view === "master_sali" ? "rooms" : "classes"}
          input={model.input}
          entries={working.entries}
          disabled={save.isPending}
          dayFilter={dayFilter}
          onOpen={open}
          warnings={warnings}
          draggedTeachers={dragged ? coupledEntries(model.input, working.entries, dragged).map(e => model.input.allocations.find(a => a.id === e.allocation_id)?.draft_teacher_id ?? "") : []}
        />
        <DragOverlay dropAnimation={null} style={{ zIndex: 70 }}>{dragged && <div className="w-max rounded-md border bg-popover px-2 py-1 text-xs shadow-lg">{model.input.allocations.find(a => a.id === dragged.allocation_id)?.subject} · mutare</div>}</DragOverlay>
      </DndContext>

      <Dialog open={!!editing} onOpenChange={openState => !openState && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mută ora în orarul curent</DialogTitle>
            <DialogDescription>Alege ziua, ora și sala. Mutarea este aplicată în pagină, dar nu este salvată până nu apeși butonul de salvare.</DialogDescription>
          </DialogHeader>
          {editingAllocation && <p className="text-sm font-medium">{editingAllocation.subject}</p>}
          {coupled.map(entry => {
            const allocation = model.input.allocations.find(a => a.id === entry.allocation_id);
            const className = model.input.classes.find(c => c.id === allocation?.draft_class_id)?.name;
            const teacherName = model.input.teachers.find(t => t.id === allocation?.draft_teacher_id)?.name;
            return <p key={entry.allocation_id} className="text-sm text-muted-foreground">{className} · {allocation?.subject} · {teacherName}</p>;
          })}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="current-move-day">Zi nouă</Label><Select value={String(editDay)} onValueChange={value => setEditDay(Number(value))}><SelectTrigger id="current-move-day"><SelectValue /></SelectTrigger><SelectContent>{DAYS.map((day, index) => <SelectItem key={day} value={String(index + 1)}>{day}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label htmlFor="current-move-period">Oră nouă</Label><Select value={String(editPeriod)} onValueChange={value => setEditPeriod(Number(value))}><SelectTrigger id="current-move-period"><SelectValue /></SelectTrigger><SelectContent>{Array.from({ length: 12 }, (_, index) => <SelectItem key={index + 1} value={String(index + 1)}>Ora {index + 1}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="space-y-1"><Label htmlFor="current-move-room">Sală</Label><Select value={editRoom} onValueChange={setEditRoom}><SelectTrigger id="current-move-room"><SelectValue /></SelectTrigger><SelectContent>{model.input.rooms.map(room => <SelectItem key={room.id} value={room.id}>{room.name}</SelectItem>)}</SelectContent></Select></div>
          <DialogFooter><Button variant="outline" onClick={() => setEditing(null)}>Anulează</Button><Button onClick={applyDialog}>Aplică mutarea</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
