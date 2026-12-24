import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  checkSetup, checkTeachers, inferRoomType, labErrorMessage, ROOM_TYPES, ROOM_TYPE_LABELS, seedRoom, SHIFT_LABELS,
  type RoomType, type SetupClass, type SetupRoom, type SetupTeacher,
} from "@/lib/timetable-lab";
import { checkAllocations, hoursByTeacher, type AllocationRow } from "@/lib/timetable-lab-allocations";
import { checkRoomRules, type LessonKind, type RoomRule } from "@/lib/timetable-lab-room-rules";
import AllocationsTab from "@/components/timetable-lab/AllocationsTab";
import RoomRulesTab from "@/components/timetable-lab/RoomRulesTab";
import TeachersTab from "@/components/timetable-lab/TeachersTab";
import AuditTab from "@/components/timetable-lab/AuditTab";
import GeneratorTab from "@/components/timetable-lab/GeneratorTab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const NONE = "none";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "ro", { numeric: true });

type ClassRow = SetupClass & { id: string; grade: number; section: string | null };

export default function TimetableLabDraftPage() {
  const { draftId } = useParams();
  const validId = !!draftId && UUID.test(draftId);
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab");
  const tab = tabParam === "clase" || tabParam === "profesori" || tabParam === "incadrari" || tabParam === "reguli" || tabParam === "audit" || tabParam === "generare" ? tabParam : "sali";
  const [newRoom, setNewRoom] = useState<string | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<SetupRoom | null>(null);

  const queryKey = ["timetable-lab", "draft", draftId];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    enabled: validId,
    queryFn: async () => {
      const draftRes = await supabase.from("timetable_drafts").select("id, name, academic_year").eq("id", draftId!).maybeSingle();
      if (draftRes.error) throw draftRes.error;
      if (!draftRes.data) return null;
      const [roomsRes, classesRes, countsRes, teachersRes, rulesRes, ruleRoomsRes] = await Promise.all([
        supabase.from("timetable_draft_rooms")
          .select("id, name, room_type, capacity, max_simultaneous_classes, allows_floating, use_in_timetable").eq("draft_id", draftId!),
        supabase.from("timetable_draft_classes")
          .select("id, class_id, shift, is_floating, base_room_id, classes(display_name, grade_number, section)").eq("draft_id", draftId!),
        supabase.rpc("get_class_student_counts", { p_academic_year: draftRes.data.academic_year }),
        supabase.from("timetable_draft_teachers")
          .select("id, weekly_hours, max_days, available_days, first_period, last_period, placeholder_name, profiles(last_name, first_name)").eq("draft_id", draftId!),
        supabase.from("timetable_draft_room_rules").select("id, subject, lesson_kind, is_strict").eq("draft_id", draftId!),
        supabase.from("timetable_draft_room_rule_rooms").select("rule_id, draft_room_id, is_reserve").eq("draft_id", draftId!),
      ]);
      for (const r of [roomsRes, classesRes, countsRes, teachersRes, rulesRes, ruleRoomsRes]) if (r.error) throw r.error;
      const allocations: AllocationRow[] = [];
      for (;;) {
        const res = await supabase.from("timetable_draft_allocations")
          .select("id, draft_class_id, subject, weekly_hours, is_group, link_id, draft_teacher_id, teacher_state, origin, alternating", { count: "exact" })
          .eq("draft_id", draftId!).order("id").range(allocations.length, allocations.length + 999);
        if (res.error) throw res.error;
        if (!res.data?.length) break;
        // „false” se omite, ca propunerile salvate înainte de alternanță să rămână valabile
        allocations.push(...res.data.map(({ alternating, ...row }) => ({ ...row, ...(alternating ? { alternating } : {}) }) as AllocationRow));
        if (res.count !== null && allocations.length >= res.count) break;
      }
      const teachers: SetupTeacher[] = (teachersRes.data ?? []).map((t) => {
        const p = t.profiles as unknown as { last_name: string | null; first_name: string | null } | null;
        return {
          id: t.id, weekly_hours: t.weekly_hours, max_days: t.max_days, available_days: t.available_days,
          first_period: t.first_period, last_period: t.last_period,
          is_placeholder: t.placeholder_name != null,
          name: t.placeholder_name ?? ([p?.last_name, p?.first_name].filter(Boolean).join(" ") || "—"),
        };
      }).sort((a, b) => a.name.localeCompare(b.name, "ro"));
      const counts = new Map((countsRes.data ?? []).map((c) => [c.class_id, c.student_count]));
      const rooms = ((roomsRes.data ?? []) as SetupRoom[]).sort(byName);
      const classes: ClassRow[] = (classesRes.data ?? []).map((c) => {
        const cls = c.classes as unknown as { display_name: string; grade_number: number; section: string | null } | null;
        return {
          id: c.id, class_id: c.class_id, shift: c.shift, is_floating: c.is_floating, base_room_id: c.base_room_id,
          name: cls?.display_name ?? "—", grade: cls?.grade_number ?? 0, section: cls?.section ?? null,
          student_count: counts.get(c.class_id) ?? 0,
        };
      }).sort((a, b) => a.grade - b.grade || (a.section ?? "").localeCompare(b.section ?? "", "ro"));
      // sălile unei reguli apar în ordinea listei de săli
      const roomOrder = new Map(rooms.map((r, i) => [r.id, i]));
      const ruleRooms = [...(ruleRoomsRes.data ?? [])].sort((a, b) => (roomOrder.get(a.draft_room_id) ?? 0) - (roomOrder.get(b.draft_room_id) ?? 0));
      const roomRules: RoomRule[] = (rulesRes.data ?? []).map((r) => ({
        id: r.id, subject: r.subject, lesson_kind: r.lesson_kind as LessonKind, is_strict: r.is_strict,
        room_ids: ruleRooms.filter((x) => x.rule_id === r.id && !x.is_reserve).map((x) => x.draft_room_id),
        reserve_room_ids: ruleRooms.filter((x) => x.rule_id === r.id && x.is_reserve).map((x) => x.draft_room_id),
      }));
      return { draft: draftRes.data, rooms, classes, teachers, allocations, roomRules };
    },
  });

  const refresh = () => qc.invalidateQueries({ queryKey });
  const onError = (e: { code?: string; message?: string }) => { toast.error(labErrorMessage(e)); refresh(); };

  const updateRoom = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Omit<SetupRoom, "id">> }) => {
      const { error } = await supabase.from("timetable_draft_rooms").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh, onError,
  });

  const updateClass = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: { shift?: number; is_floating?: boolean; base_room_id?: string | null } }) => {
      const { error } = await supabase.from("timetable_draft_classes").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh, onError,
  });

  const addRoom = useMutation({
    mutationFn: async (name: string) => {
      const n = name.trim();
      if (!n) throw new Error("Numele este obligatoriu");
      const { source_room_id: _s, ...seed } = seedRoom({ id: null, name: n }, true);
      const { error } = await supabase.from("timetable_draft_rooms").insert({ ...seed, draft_id: draftId! });
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setNewRoom(null); toast.success("Sală adăugată în variantă"); },
    onError,
  });

  const deleteRoom = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("timetable_draft_rooms").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { refresh(); setRoomToDelete(null); toast.success("Sală scoasă din variantă"); },
    onError,
  });

  // odată ce varianta are încadrări, orele unui profesor sunt cele din încadrări
  const teachersWithHours = useMemo<SetupTeacher[]>(() => {
    if (!data) return [];
    if (!data.allocations.length) return data.teachers;
    const hours = hoursByTeacher(data.allocations);
    return data.teachers.map((t) => ({ ...t, weekly_hours: hours.get(t.id) ?? 0 }));
  }, [data]);
  const issues = useMemo(() => (data ? [
    ...checkSetup(data.rooms, data.classes), ...checkTeachers(teachersWithHours),
    ...checkAllocations(data.allocations, data.classes, teachersWithHours.map((t) => ({ id: t.id, name: t.name, is_placeholder: !!t.is_placeholder }))),
    ...(data.allocations.length ? checkRoomRules(data.roomRules, data.rooms, data.allocations, data.classes) : []),
  ] : []), [data, teachersWithHours]);

  if (!validId || (!isLoading && !isError && !data)) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" asChild><Link to="/admin/schedules/laborator"><ArrowLeft className="mr-2 h-4 w-4" />Înapoi la variante</Link></Button>
        <p className="py-8 text-center text-sm text-muted-foreground">Varianta nu a fost găsită.</p>
      </div>
    );
  }
  if (isLoading) return <p className="py-8 text-center text-sm text-muted-foreground">Se încarcă…</p>;
  if (isError || !data) return <p className="py-8 text-center text-sm text-destructive">Varianta nu a putut fi încărcată.</p>;

  const { draft, rooms, classes, allocations, roomRules } = data;
  const teachers = teachersWithHours;
  const baseClassesOf = (roomId: string) => classes.filter((c) => c.base_room_id === roomId);
  const errors = issues.filter((i) => i.level === "error");
  const warnings = issues.filter((i) => i.level === "warning");

  return (
    <div className="space-y-4">
      <Button variant="ghost" asChild><Link to="/admin/schedules/laborator"><ArrowLeft className="mr-2 h-4 w-4" />Înapoi la variante</Link></Button>
      <div>
        <h1 className="font-display text-2xl font-semibold">{draft.name}</h1>
        <p className="text-sm text-muted-foreground">Variantă de lucru · clase din {draft.academic_year} · nu modifică orarul real</p>
      </div>

      {tab !== "audit" && tab !== "generare" && <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {issues.length === 0
              ? <><CheckCircle2 className="h-4 w-4 text-primary" />Sălile, clasele, profesorii, încadrările și regulile de săli sunt în regulă</>
              : <><AlertTriangle className="h-4 w-4 text-destructive" />De lămurit: {errors.length} probleme, {warnings.length} avertizări</>}
          </CardTitle>
        </CardHeader>
        {issues.length > 0 && (
          <CardContent>
            <ul className="space-y-1 text-sm" data-testid="lab-issues">
              {errors.map((i) => <li key={i.text} className="text-destructive">{i.text}</li>)}
              {warnings.map((i) => <li key={i.text} className="text-muted-foreground">{i.text}</li>)}
            </ul>
          </CardContent>
        )}
      </Card>}

      <Tabs value={tab} onValueChange={(v) => setParams((p) => { const n = new URLSearchParams(p); n.set("tab", v); return n; }, { replace: true })}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="sali">Săli ({rooms.length})</TabsTrigger>
          <TabsTrigger value="clase">Clase ({classes.length})</TabsTrigger>
          <TabsTrigger value="profesori">Profesori ({teachers.length})</TabsTrigger>
          <TabsTrigger value="incadrari">Încadrări ({allocations.length})</TabsTrigger>
          <TabsTrigger value="reguli">Reguli săli ({roomRules.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit & Diagnoză</TabsTrigger>
          <TabsTrigger value="generare">Generare</TabsTrigger>
        </TabsList>

        <TabsContent value="audit"><AuditTab draftId={draft.id} input={{ rooms, classes, teachers, allocations, roomRules }} /></TabsContent>
        <TabsContent value="generare"><GeneratorTab draftId={draft.id} input={{ rooms, classes, teachers, allocations, roomRules }} /></TabsContent>

        <TabsContent value="sali" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              La sport, generatorul va prefera o singură clasă pe oră și nu va depăși numărul ales aici.
            </p>
            <Button variant="outline" onClick={() => setNewRoom("")}><Plus className="mr-2 h-4 w-4" />Sală nouă</Button>
          </div>
          {rooms.map((r) => {
            const base = baseClassesOf(r.id);
            return (
              <Card key={r.id} data-testid={`room-${r.name}`} className={r.use_in_timetable ? "" : "opacity-60"}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{r.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {base.length
                          ? `Sală de bază: ${base.map((c) => `${c.name} (${SHIFT_LABELS[c.shift].toLowerCase()})`).join(", ")}`
                          : "Nu este sală de bază"}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" title="Scoate sala din variantă" onClick={() => setRoomToDelete(r)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1">
                      <Label htmlFor={`type-${r.id}`}>Tip</Label>
                      <Select value={r.room_type} onValueChange={(v) => updateRoom.mutate({
                        id: r.id, patch: { room_type: v as RoomType, ...(v !== "sport" ? { max_simultaneous_classes: 1 } : {}) },
                      })}>
                        <SelectTrigger id={`type-${r.id}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {ROOM_TYPES.map((t) => <SelectItem key={t} value={t}>{ROOM_TYPE_LABELS[t]}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`cap-${r.id}`}>Locuri</Label>
                      <Input id={`cap-${r.id}`} type="number" inputMode="numeric" min={1} max={500} placeholder="necompletat"
                        key={`${r.id}-${r.capacity ?? ""}`} defaultValue={r.capacity ?? ""}
                        onBlur={(e) => {
                          const raw = e.target.value.trim();
                          const next = raw === "" ? null : Math.round(Number(raw));
                          if (next !== null && (!Number.isFinite(next) || next < 1 || next > 500)) {
                            toast.error("Numărul de locuri trebuie să fie între 1 și 500");
                            e.target.value = r.capacity == null ? "" : String(r.capacity);
                            return;
                          }
                          if (next !== r.capacity) updateRoom.mutate({ id: r.id, patch: { capacity: next } });
                        }} />
                    </div>
                    {r.room_type === "sport" && (
                      <div className="space-y-1">
                        <Label htmlFor={`max-${r.id}`}>Clase în același timp (cel mult)</Label>
                        <Select value={String(r.max_simultaneous_classes)}
                          onValueChange={(v) => updateRoom.mutate({ id: r.id, patch: { max_simultaneous_classes: Number(v) } })}>
                          <SelectTrigger id={`max-${r.id}`}><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {[1, 2, 3, 4].map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="flex items-center gap-2 sm:pt-6">
                      <Switch id={`float-${r.id}`} checked={r.allows_floating}
                        onCheckedChange={(v) => updateRoom.mutate({ id: r.id, patch: { allows_floating: v } })} />
                      <Label htmlFor={`float-${r.id}`}>Primește clase fără sală proprie</Label>
                    </div>
                    <div className="flex items-center gap-2 sm:pt-6">
                      <Switch id={`use-${r.id}`} checked={r.use_in_timetable}
                        onCheckedChange={(v) => updateRoom.mutate({ id: r.id, patch: { use_in_timetable: v } })} />
                      <Label htmlFor={`use-${r.id}`}>Folosită în orar</Label>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="clase" className="space-y-4">
          {[1, 2].map((shift) => {
            const inShift = classes.filter((c) => c.shift === shift);
            const floating = inShift.filter((c) => c.is_floating).length;
            return (
              <section key={shift} className="space-y-3">
                <h2 className="font-display text-lg font-semibold">
                  {SHIFT_LABELS[shift]} · {inShift.length} clase{floating ? ` · ${floating} fără sală proprie` : ""}
                </h2>
                {inShift.length === 0 && <p className="text-sm text-muted-foreground">Nicio clasă în acest schimb.</p>}
                {inShift.map((c) => {
                  const takenBy = new Map(inShift.filter((o) => o.id !== c.id && o.base_room_id).map((o) => [o.base_room_id!, o.name]));
                  return (
                    <Card key={c.id} data-testid={`class-${c.name}`}>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium">{c.name}</p>
                          <Badge variant="secondary">{c.student_count} elevi</Badge>
                          {c.is_floating && <Badge variant="outline">Fără sală proprie</Badge>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-3">
                          <div className="space-y-1">
                            <Label htmlFor={`shift-${c.id}`}>Schimb</Label>
                            <Select value={String(c.shift)} onValueChange={(v) => updateClass.mutate({ id: c.id, patch: { shift: Number(v) } })}>
                              <SelectTrigger id={`shift-${c.id}`}><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="1">{SHIFT_LABELS[1]}</SelectItem>
                                <SelectItem value="2">{SHIFT_LABELS[2]}</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor={`base-${c.id}`}>Sală de bază</Label>
                            <Select value={c.base_room_id ?? NONE} disabled={c.is_floating}
                              onValueChange={(v) => updateClass.mutate({ id: c.id, patch: { base_room_id: v === NONE ? null : v } })}>
                              <SelectTrigger id={`base-${c.id}`}><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE}>Fără sală de bază</SelectItem>
                                {rooms.filter((r) => r.use_in_timetable || r.id === c.base_room_id).map((r) => (
                                  <SelectItem key={r.id} value={r.id} disabled={takenBy.has(r.id)}>
                                    {r.name}{takenBy.has(r.id) ? ` — ${takenBy.get(r.id)}` : r.capacity != null ? ` · ${r.capacity} locuri` : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="flex items-center gap-2 sm:pt-6">
                            <Switch id={`floating-${c.id}`} checked={c.is_floating}
                              onCheckedChange={(v) => updateClass.mutate({ id: c.id, patch: v ? { is_floating: true, base_room_id: null } : { is_floating: false } })} />
                            <Label htmlFor={`floating-${c.id}`}>Fără sală proprie</Label>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </section>
            );
          })}
        </TabsContent>

        <TabsContent value="profesori">
          <TeachersTab draftId={draft.id} queryKey={queryKey} teachers={teachers} hoursFromAllocations={allocations.length > 0}
            onChanged={refresh} onError={onError} />
        </TabsContent>

        <TabsContent value="incadrari">
          <AllocationsTab draftId={draft.id} draftYear={draft.academic_year} queryKey={queryKey} classes={classes} teachers={teachers}
            rooms={rooms} roomRules={roomRules} allocations={allocations} onChanged={refresh} onError={onError} />
        </TabsContent>

        <TabsContent value="reguli">
          <RoomRulesTab draftId={draft.id} rooms={rooms} rules={roomRules} allocations={allocations} onChanged={refresh} onError={onError} />
        </TabsContent>
      </Tabs>

      <Dialog open={newRoom !== null} onOpenChange={(o) => !o && setNewRoom(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Sală nouă în variantă</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="lab-room-name">Denumire</Label>
            <Input id="lab-room-name" value={newRoom ?? ""} onChange={(e) => setNewRoom(e.target.value)} placeholder="ex. Sala 13" />
            {newRoom?.trim() && (
              <p className="text-sm text-muted-foreground">Tip propus: {ROOM_TYPE_LABELS[inferRoomType(newRoom)]}. Se adaugă doar aici, nu și în lista sălilor din liceu.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewRoom(null)}>Anulează</Button>
            <Button onClick={() => addRoom.mutate(newRoom ?? "")} disabled={addRoom.isPending}>Adaugă</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!roomToDelete} onOpenChange={(o) => !o && setRoomToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Scoți sala „{roomToDelete?.name}” din variantă?</AlertDialogTitle>
            <AlertDialogDescription>
              Clasele care o aveau ca sală de bază rămân fără sală de bază. Sala din liceu nu este ștearsă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={() => roomToDelete && deleteRoom.mutate(roomToDelete.id)}>Scoate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
