import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { Check, CheckCheck, Download, Link2, Link2Off, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { applySubjectAlias } from "@/lib/schedule-aliases";
import { matchesSearch } from "@/lib/search";
import { fetchInChunks } from "@/lib/supabase-chunk";
import type { SetupRoom, SetupTeacher } from "@/lib/timetable-lab";
import {
  allAlternationWeeks, alternationProblem, buildSourceBundles, hoursByClass, hoursByTeacher, isArtsPair, ORIGIN_LABELS, previousGrade, proposeAllocations, sumHours,
  type AllocationRow, type ProposalMode, type SourceLesson,
} from "@/lib/timetable-lab-allocations";
import { describeRoomRule, roomRuleFor, type RoomRule } from "@/lib/timetable-lab-room-rules";
import CouplingDialog from "@/components/timetable-lab/CouplingDialog";
import AllocationImportDialog from "@/components/timetable-lab/AllocationImportDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const NONE = "none";
const hoursLabel = (n: number) => `${n} ${n === 1 ? "oră" : "ore"}`;

export interface LabClass { id: string; class_id: string; name: string; grade: number; section: string | null }

interface Props {
  draftId: string;
  draftYear: string;
  /** cheia interogării variantei, pentru a arăta imediat schimbarea făcută */
  queryKey: QueryKey;
  classes: LabClass[];
  teachers: SetupTeacher[];
  rooms: SetupRoom[];
  roomRules: RoomRule[];
  allocations: AllocationRow[];
  onChanged: () => void;
  onError: (e: { code?: string; message?: string }) => void;
}

type RowPatch = Partial<Pick<AllocationRow, "weekly_hours" | "is_group" | "draft_teacher_id" | "teacher_state" | "origin" | "link_id" | "alternating">>;
type Cached = { allocations: AllocationRow[] } | null | undefined;

function previousYear(year: string): string | null {
  const m = /^(\d{4})-(\d{4})$/.exec(year);
  return m ? `${Number(m[1]) - 1}-${Number(m[2]) - 1}` : null;
}

export default function AllocationsTab({ draftId, draftYear, queryKey, classes, teachers, rooms, roomRules, allocations, onChanged, onError }: Props) {
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view = params.get("vedere") === "profesori" ? "profesori" : "clase";
  const q = params.get("q") ?? "";
  const selected = classes.find((c) => c.id === params.get("clasa")) ?? classes[0];
  const setParam = (name: string, value: string | null) => setParams((p) => {
    const n = new URLSearchParams(p);
    if (value) n.set(name, value); else n.delete(name);
    return n;
  }, { replace: true });

  const [seedOpen, setSeedOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [seedYear, setSeedYear] = useState("");
  const [seedMode, setSeedMode] = useState<ProposalMode>("same");
  const [adding, setAdding] = useState<{ subject: string; hours: string; teacherId: string; isGroup: boolean } | null>(null);
  const [assigning, setAssigning] = useState<{ teacherId: string; classId: string; rowId: string } | null>(null);
  const [coupling, setCoupling] = useState<AllocationRow | null>(null);

  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const classOrder = useMemo(() => new Map(classes.map((c, i) => [c.id, i])), [classes]);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const teacherHours = useMemo(() => hoursByTeacher(allocations), [allocations]);
  const classHours = useMemo(() => hoursByClass(allocations), [allocations]);
  const subjects = useMemo(() => [...new Set(allocations.map((a) => a.subject))].sort((a, b) => a.localeCompare(b, "ro")), [allocations]);
  const suggestedCount = allocations.filter((a) => a.draft_teacher_id && a.teacher_state === "suggested").length;
  const missingCount = allocations.filter((a) => !a.draft_teacher_id).length;
  const weeks = useMemo(() => allAlternationWeeks(allocations, (id) => classOrder.get(id) ?? 0), [allocations, classOrder]);

  const years = useQuery({
    queryKey: ["timetable-lab", "timetable-years"],
    queryFn: async () => {
      const { data, error } = await supabase.from("class_schedules").select("academic_year");
      if (error) throw error;
      return [...new Set((data ?? []).map((s) => s.academic_year))];
    },
  });
  // se poate porni de la orarul anului variantei sau de la cel al anului dinainte
  const sourceYears = [draftYear, previousYear(draftYear)].filter((y): y is string => !!y && !!years.data?.includes(y));
  const chosenYear = sourceYears.includes(seedYear) ? seedYear : sourceYears[0];

  const patchRows = useMutation({
    // schimbarea apare pe loc, ca două modificări rapide să pornească de la starea deja schimbată
    onMutate: async ({ ids, patch }: { ids: string[]; patch: RowPatch }) => {
      await qc.cancelQueries({ queryKey });
      qc.setQueryData(queryKey, (old: Cached) =>
        old ? { ...old, allocations: old.allocations.map((a) => (ids.includes(a.id) ? { ...a, ...patch } : a)) } : old);
    },
    mutationFn: async ({ ids, patch }: { ids: string[]; patch: RowPatch }) => {
      const { error } = await supabase.from("timetable_draft_allocations").update(patch).in("id", ids);
      if (error) throw error;
    },
    onSuccess: onChanged, onError,
  });

  const confirmSuggestions = useMutation({
    mutationFn: async (draftClassId: string | null) => {
      let query = supabase.from("timetable_draft_allocations").update({ teacher_state: "confirmed" })
        .eq("draft_id", draftId).eq("teacher_state", "suggested");
      if (draftClassId) query = query.eq("draft_class_id", draftClassId);
      const { error } = await query;
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); toast.success("Sugestiile au fost confirmate"); },
    onError,
  });

  const linkRows = useMutation({
    mutationFn: async ({ ids, alternating }: { ids: string[]; alternating: boolean }) => {
      const { error } = await supabase.rpc(alternating ? "set_timetable_draft_alternation" : "link_timetable_draft_allocations", { p_draft_id: draftId, p_ids: ids });
      if (error) throw error;
    },
    onSuccess: (_, { alternating }) => { onChanged(); setCoupling(null); toast.success(alternating ? "Alternanță A/B salvată" : "Discipline cuplate"); },
    onError,
  });

  const removeRow = useMutation({
    mutationFn: async (row: AllocationRow) => {
      const { error } = await supabase.from("timetable_draft_allocations").delete().eq("id", row.id);
      if (error) throw error;
      // un cuplaj cu o singură oră rămasă nu mai este cuplaj; o alternanță incompletă se desface
      const left = row.link_id ? allocations.filter((a) => a.link_id === row.link_id && a.id !== row.id) : [];
      if (left.length === 1 || (row.alternating && left.length)) {
        const res = await supabase.from("timetable_draft_allocations").update({ link_id: null, alternating: false }).in("id", left.map((a) => a.id));
        if (res.error) throw res.error;
      }
    },
    onSuccess: () => { onChanged(); toast.success("Disciplină scoasă din încadrări"); },
    onError,
  });

  const addRow = useMutation({
    mutationFn: async () => {
      if (!adding || !selected) return;
      const subject = applySubjectAlias(adding.subject.trim());
      const hours = Math.round(Number(adding.hours));
      if (!subject) throw new Error("Disciplina este obligatorie");
      if (!Number.isFinite(hours) || hours < 1 || hours > 20) throw new Error("Numărul de ore trebuie să fie între 1 și 20");
      const { error } = await supabase.from("timetable_draft_allocations").insert({
        draft_id: draftId, draft_class_id: selected.id, subject, weekly_hours: hours, is_group: adding.isGroup,
        draft_teacher_id: adding.teacherId === NONE ? null : adding.teacherId, teacher_state: "confirmed", origin: "manual",
      });
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); setAdding(null); toast.success("Disciplină adăugată"); },
    onError,
  });

  const seed = useMutation({
    mutationFn: async () => {
      if (!chosenYear) throw new Error("Nu există un orar din care să fie preluate încadrările.");
      const schedules = await supabase.from("class_schedules").select("id, class_id").eq("academic_year", chosenYear);
      if (schedules.error) throw schedules.error;
      const inDraft = new Set(classes.map((c) => c.class_id));
      const classOfSchedule = new Map((schedules.data ?? []).filter((s) => inDraft.has(s.class_id)).map((s) => [s.id, s.class_id]));

      let failed: Error | null = null;
      const entries = await fetchInChunks<{ schedule_id: string; day_of_week: number; period: number; subject: string; teacher_ids: string[] }>(
        [...classOfSchedule.keys()], 50,
        async (chunk, from, to) => {
          const res = await supabase.from("schedule_entries").select("schedule_id, day_of_week, period, subject, teacher_ids")
            .in("schedule_id", chunk).order("id").range(from, to);
          if (res.error) failed = res.error;
          return res;
        },
      );
      if (failed) throw failed;
      if (!entries.length) throw new Error("Orarul ales nu are ore pentru clasele din această variantă.");

      const lessons: SourceLesson[] = entries.map((e) => ({
        class_id: classOfSchedule.get(e.schedule_id)!, day: e.day_of_week, period: e.period, subject: e.subject, teacher_ids: e.teacher_ids ?? [],
      }));
      // clasele trec dintr-un an în altul păstrându-și rândul: în orarul anului dinainte aveau nivelul de dedesubt
      const sameYear = chosenYear === draftYear;
      const rows = proposeAllocations({
        bundles: buildSourceBundles(lessons),
        sourceClasses: classes.map((c) => ({ class_id: c.class_id, grade: sameYear ? c.grade : previousGrade(c.grade), section: c.section })),
        targetClasses: classes.map((c) => ({ class_id: c.class_id, grade: c.grade, section: c.section })),
        mode: seedMode,
      });
      const { data, error } = await supabase.rpc("replace_timetable_draft_allocations", { p_draft_id: draftId, p_rows: rows as never });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: (count) => { onChanged(); setSeedOpen(false); toast.success(`${count} încadrări preluate din orar`); },
    onError,
  });

  const teacherName = (id: string | null) => (id ? teacherById.get(id)?.name ?? "—" : "Fără profesor");
  const partnersOf = (row: AllocationRow) => (row.link_id ? allocations.filter((a) => a.link_id === row.link_id && a.id !== row.id) : []);
  const describe = (a: AllocationRow) => `${classById.get(a.draft_class_id)?.name ?? "—"} · ${a.subject}${a.draft_teacher_id ? ` (${teacherName(a.draft_teacher_id)})` : ""}`;

  const unlink = (row: AllocationRow) => {
    const left = partnersOf(row);
    // o alternanță nu rămâne pe jumătate: se desface toată
    const all = row.alternating || left.length === 1 ? [row.id, ...left.map((a) => a.id)] : [row.id];
    patchRows.mutate({ ids: all, patch: { link_id: null, alternating: false } });
  };
  /** La o alternanță, profesorul unei discipline este același la ambele clase. */
  const sameTeacherRows = (row: AllocationRow) => !row.alternating ? [row.id]
    : [row.id, ...partnersOf(row).filter((a) => a.subject === row.subject).map((a) => a.id)];

  const classRows = selected
    ? allocations.filter((a) => a.draft_class_id === selected.id)
      .sort((a, b) => a.subject.localeCompare(b.subject, "ro") || Number(a.is_group) - Number(b.is_group) || a.id.localeCompare(b.id))
    : [];
  const classSuggested = classRows.filter((a) => a.draft_teacher_id && a.teacher_state === "suggested").length;

  const shownTeachers = teachers.filter((t) => matchesSearch(q, t.name));
  const unassigned = allocations.filter((a) => !a.draft_teacher_id);

  const renderRow = (row: AllocationRow, forTeacher = false) => {
            const partners = partnersOf(row);
            const suggested = !!row.draft_teacher_id && row.teacher_state === "suggested";
            const linkIds = row.link_id ? [row.id, ...partners.map((p) => p.id)] : [row.id];
            const rule = roomRuleFor(row, roomRules);
            const week = weeks.get(row.id);
            // două ore ale aceleiași clase ținute în același timp sunt neapărat ore pe grupe
            const groupLocked = !!week || partners.some((p) => p.draft_class_id === row.draft_class_id);
            const couldAlternate = !week && partners.length > 0 && isArtsPair([row, ...partners].map((a) => a.subject)) && !alternationProblem([row, ...partners]);
            return (
              <Card key={row.id} data-testid="allocation-row">
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{forTeacher ? `${classById.get(row.draft_class_id)?.name} · ` : ""}{row.subject}</p>
                    {row.is_group && <Badge variant="outline">Pe grupe</Badge>}
                    {week && <Badge variant="secondary">Alternanță A/B · Săpt. {week}</Badge>}
                    {!row.draft_teacher_id && <Badge variant="destructive">Fără profesor</Badge>}
                    {teacherById.get(row.draft_teacher_id ?? "")?.is_placeholder && <Badge variant="outline">Post fără persoană</Badge>}
                    {suggested && (
                      <Badge className={row.origin === "continuity" ? "bg-success text-success-foreground hover:bg-success"
                        : row.origin === "new_cycle" ? "bg-warning text-warning-foreground hover:bg-warning" : ""}
                        variant={row.origin === "same_level" ? "secondary" : "default"}>
                        Sugestie · {ORIGIN_LABELS[row.origin]}
                      </Badge>
                    )}
                  </div>
                  {partners.length > 0 && !week && (
                    <p className="text-sm text-muted-foreground">În același timp cu: {partners.map(describe).join("; ")}</p>
                  )}
                  {week && (["A", "B"] as const).map((w) => (
                    <p key={w} className="text-sm text-muted-foreground" data-testid={`alternation-week-${w}`}>
                      Săptămâna {w}: {[row, ...partners].filter((a) => weeks.get(a.id) === w)
                        .sort((a, b) => (classOrder.get(a.draft_class_id) ?? 0) - (classOrder.get(b.draft_class_id) ?? 0)).map(describe).join("; ")}
                    </p>
                  ))}
                  {couldAlternate && (
                    <Button variant="outline" size="sm" disabled={linkRows.isPending}
                      onClick={() => linkRows.mutate({ ids: linkIds, alternating: true })}>Transformă în alternanță A/B</Button>
                  )}
                  {rule && (
                    <p className="text-sm text-muted-foreground" data-testid="allocation-room-rule">
                      Sală: {describeRoomRule(rule, (id) => roomById.get(id)?.name)}
                    </p>
                  )}
                  <div className="grid gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:items-end">
                    <div className="space-y-1">
                      <Label htmlFor={`ah-${row.id}`}>Ore pe săptămână</Label>
                      <Input id={`ah-${row.id}`} type="number" inputMode="numeric" min={1} max={20}
                        key={`${row.id}-${row.weekly_hours}`} defaultValue={row.weekly_hours}
                        onBlur={(e) => {
                          const next = Math.round(Number(e.target.value.trim()));
                          if (e.target.value.trim() === "" || !Number.isFinite(next) || next < 1 || next > 20) {
                            toast.error("Numărul de ore trebuie să fie între 1 și 20");
                            e.target.value = String(row.weekly_hours);
                            return;
                          }
                          // orele ținute în același timp au același număr de ore
                          if (next !== row.weekly_hours) patchRows.mutate({ ids: linkIds, patch: { weekly_hours: next } });
                        }} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`at-${row.id}`}>Profesor</Label>
                      <Select value={row.draft_teacher_id ?? NONE}
                        onValueChange={(v) => patchRows.mutate({
                          ids: sameTeacherRows(row), patch: { draft_teacher_id: v === NONE ? null : v, teacher_state: "confirmed", origin: "manual" },
                        })}>
                        <SelectTrigger id={`at-${row.id}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>Fără profesor</SelectItem>
                          {teachers.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}{t.is_placeholder ? " (post)" : ""} · {hoursLabel(teacherHours.get(t.id) ?? 0)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {suggested && (
                        <Button variant="outline" onClick={() => patchRows.mutate({ ids: [row.id], patch: { teacher_state: "confirmed" } })}>
                          <Check className="mr-2 h-4 w-4" />Confirmă
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" title="Cuplează cu altă disciplină" aria-label={`Cuplează ${row.subject}`}
                        onClick={() => setCoupling(row)}>
                        <Link2 className="h-4 w-4" />
                      </Button>
                      {row.link_id && (
                        <Button variant="ghost" size="icon" title="Scoate din cuplaj" aria-label={`Scoate ${row.subject} din cuplaj`} onClick={() => unlink(row)}>
                          <Link2Off className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" title={forTeacher ? "Scoate disciplina de la profesor" : "Șterge disciplina"} aria-label={forTeacher ? `Scoate ${classById.get(row.draft_class_id)?.name} · ${row.subject} de la profesor` : `Șterge ${row.subject}`}
                        disabled={removeRow.isPending || patchRows.isPending} onClick={() => forTeacher
                          ? patchRows.mutate({ ids: sameTeacherRows(row), patch: { draft_teacher_id: null, teacher_state: "confirmed", origin: "manual" } })
                          : removeRow.mutate(row)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch id={`ag-${row.id}`} checked={row.is_group} disabled={groupLocked}
                      onCheckedChange={(v) => patchRows.mutate({ ids: [row.id], patch: { is_group: v } })} />
                    <Label htmlFor={`ag-${row.id}`} className="font-normal">
                      Vine doar o parte din clasă (grupă){week ? " — la alternanță vine toată clasa" : groupLocked ? " — cuplată cu altă oră a aceleiași clase" : ""}
                    </Label>
                  </div>
                </CardContent>
              </Card>
            );
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Încadrările spun ce discipline are fiecare clasă, câte ore pe săptămână și cu ce profesor. Orele și cuplajele se preiau din
        orarul existent; aici le potrivești pentru varianta de lucru și poți cupla de mână orele care se țin în același timp.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <ToggleGroup type="single" variant="outline" value={view} aria-label="Cum sunt afișate încadrările"
          onValueChange={(v) => v && setParam("vedere", v === "clase" ? null : v)}>
          <ToggleGroupItem value="clase">Pe clase</ToggleGroupItem>
          <ToggleGroupItem value="profesori">Pe profesori</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex flex-col gap-2 sm:flex-row">
          {suggestedCount > 0 && (
            <Button variant="outline" onClick={() => confirmSuggestions.mutate(null)} disabled={confirmSuggestions.isPending}>
              <CheckCheck className="mr-2 h-4 w-4" />Confirmă toate sugestiile ({suggestedCount})
            </Button>
          )}
          <Button variant="outline" onClick={() => setSeedOpen(true)}>
            <Download className="mr-2 h-4 w-4" />Preia încadrările din orar
          </Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}>Importă din fișier</Button>
        </div>
      </div>

      {allocations.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Varianta nu are încă încadrări. Preia-le din orarul existent, apoi schimbă doar ce este diferit.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground" data-testid="allocations-summary">
          {allocations.length} încadrări · {missingCount} fără profesor · {suggestedCount} sugestii de confirmat
        </p>
      )}

      {view === "clase" && selected && allocations.length > 0 && (
        <>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-1 sm:w-72">
              <Label htmlFor="alloc-class">Clasa</Label>
              <Select value={selected.id} onValueChange={(v) => setParam("clasa", v)}>
                <SelectTrigger id="alloc-class"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {hoursLabel(classHours.get(c.id) ?? 0)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              {classSuggested > 0 && (
                <Button variant="outline" onClick={() => confirmSuggestions.mutate(selected.id)} disabled={confirmSuggestions.isPending}>
                  <Check className="mr-2 h-4 w-4" />Confirmă sugestiile clasei ({classSuggested})
                </Button>
              )}
              <Button variant="outline" onClick={() => setAdding({ subject: "", hours: "1", teacherId: NONE, isGroup: false })}>
                <Plus className="mr-2 h-4 w-4" />Adaugă disciplină
              </Button>
            </div>
          </div>
          <p className="text-sm font-medium" data-testid="class-total">{selected.name}: {hoursLabel(sumHours(classRows))} pe săptămână</p>
          {classRows.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Clasa nu are nicio disciplină în încadrări.</p>}
          {classRows.map(row => renderRow(row))}
        </>
      )}

      {view === "profesori" && (
        <>
          <div className="relative sm:w-72">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Caută profesor" aria-label="Caută profesor" value={q}
              onChange={(e) => setParam("q", e.target.value || null)} />
          </div>
          {unassigned.length > 0 && !q.trim() && (
            <Card data-testid="alloc-unassigned">
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium">Fără profesor</p>
                  <Badge variant="destructive">{hoursLabel(sumHours(unassigned))}</Badge>
                </div>
                <AllocationLinks rows={unassigned} classById={classById} onOpen={(id) => setParams((p) => {
                  const n = new URLSearchParams(p); n.delete("vedere"); n.set("clasa", id); return n;
                }, { replace: true })} />
              </CardContent>
            </Card>
          )}
          {shownTeachers.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Niciun profesor găsit.</p>}
          {shownTeachers.map((t) => {
            const rows = allocations.filter((a) => a.draft_teacher_id === t.id);
            return (
              <Card key={t.id} data-testid={`alloc-teacher-${t.name}`}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{t.name}</p>
                    <Badge variant="secondary">{hoursLabel(teacherHours.get(t.id) ?? 0)}</Badge>
                    {t.is_placeholder && <Badge variant="outline">Post fără persoană</Badge>}
                    <Button variant="outline" size="sm" onClick={() => setAssigning({ teacherId: t.id, classId: classes[0]?.id ?? "", rowId: "" })}><Plus className="mr-2 h-4 w-4" />Adaugă clasă la {t.name}</Button>
                  </div>
                  {rows.length === 0
                    ? <p className="text-sm text-muted-foreground">Nu are ore în încadrări.</p>
                    : rows.map(row => renderRow(row, true))}
                </CardContent>
              </Card>
            );
          })}
        </>
      )}

      <Dialog open={!!assigning} onOpenChange={o => !o && setAssigning(null)}>
        <DialogContent><DialogHeader><DialogTitle>Adaugă clasă la {teacherName(assigning?.teacherId ?? null)}</DialogTitle>
          <DialogDescription>Alege o disciplină existentă în încadrările clasei. Scoaterea unei clase de la profesor păstrează disciplina și orele, fără profesor.</DialogDescription></DialogHeader>
          {assigning && <div className="space-y-3">
            <div className="space-y-1"><Label htmlFor="assign-class">Clasa disponibilă</Label><Select value={assigning.classId} onValueChange={v => setAssigning({ ...assigning, classId: v, rowId: "" })}><SelectTrigger id="assign-class"><SelectValue /></SelectTrigger><SelectContent>{classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="space-y-1"><Label htmlFor="assign-row">Disciplina de atribuit</Label><Select value={assigning.rowId} onValueChange={v => setAssigning({ ...assigning, rowId: v })}><SelectTrigger id="assign-row"><SelectValue placeholder="Alege disciplina" /></SelectTrigger><SelectContent>{allocations.filter(a => a.draft_class_id === assigning.classId && a.draft_teacher_id !== assigning.teacherId).map(a => <SelectItem key={a.id} value={a.id}>{a.subject} · {hoursLabel(a.weekly_hours)}{a.is_group ? " · grupă" : ""} · {teacherName(a.draft_teacher_id)}</SelectItem>)}</SelectContent></Select></div>
            {!allocations.some(a => a.draft_class_id === assigning.classId && a.draft_teacher_id !== assigning.teacherId) && <p className="text-sm text-muted-foreground">Nu există discipline disponibile. Poți adăuga o disciplină din vederea „Pe clase”.</p>}
            {!!allocations.find(a => a.id === assigning.rowId)?.draft_teacher_id && <p className="text-sm text-destructive">Disciplina va fi transferată de la profesorul afișat la profesorul ales.</p>}
          </div>}
          <DialogFooter><Button variant="outline" onClick={() => setAssigning(null)}>Anulează</Button><Button disabled={!assigning?.rowId || patchRows.isPending} onClick={() => { if (!assigning) return; patchRows.mutate({ ids: sameTeacherRows(allocations.find(a => a.id === assigning.rowId)!), patch: { draft_teacher_id: assigning.teacherId, teacher_state: "confirmed", origin: "manual" } }, { onSuccess: () => { setAssigning(null); toast.success("Clasa a fost atribuită profesorului"); } }); }}>Atribuie disciplina</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {coupling && (
        <CouplingDialog key={coupling.id} row={coupling} allocations={allocations}
          className={(id) => classById.get(id)?.name ?? "—"} classOrder={(id) => classOrder.get(id) ?? 0}
          teacherName={teacherName} pending={linkRows.isPending}
          onClose={() => setCoupling(null)} onConfirm={(ids, alternating) => linkRows.mutate({ ids, alternating })} />
      )}
      {importOpen && (
        <AllocationImportDialog draftId={draftId} classes={classes} teachers={teachers} allocations={allocations}
          onClose={() => setImportOpen(false)} onChanged={onChanged} />
      )}

      <Dialog open={seedOpen} onOpenChange={(o) => !o && !seed.isPending && setSeedOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Preia încadrările din orar</DialogTitle>
            <DialogDescription>
              Disciplinele, orele și cuplajele fiecărei clase se citesc din orarul ales. Orarul real nu este modificat.
            </DialogDescription>
          </DialogHeader>
          {years.isLoading && <p className="text-sm text-muted-foreground">Se încarcă…</p>}
          {!years.isLoading && sourceYears.length === 0 && (
            <p className="text-sm text-destructive">Nu există un orar pentru anul variantei sau pentru anul dinainte.</p>
          )}
          {sourceYears.length > 0 && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="seed-year">Orarul din anul</Label>
                <Select value={chosenYear} onValueChange={setSeedYear}>
                  <SelectTrigger id="seed-year"><SelectValue /></SelectTrigger>
                  <SelectContent>{sourceYears.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <RadioGroup value={seedMode} onValueChange={(v) => setSeedMode(v as ProposalMode)} className="space-y-2">
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="same" id="seed-same" className="mt-1" />
                  <Label htmlFor="seed-same" className="font-normal leading-snug">
                    <span className="font-medium">Profesorii rămân la aceleași clase</span><br />
                    Fiecare clasă păstrează profesorii din orarul ales.
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="next" id="seed-next" className="mt-1" />
                  <Label htmlFor="seed-next" className="font-normal leading-snug">
                    <span className="font-medium">An școlar nou: profesorii urcă odată cu clasele lor</span><br />
                    Cine a avut IX A este propus la X A; cine a terminat XII A este propus la IX A, iar cine a terminat VIII A la V A.
                    Profesorii apar ca sugestii, pe care le confirmi sau le schimbi.
                  </Label>
                </div>
              </RadioGroup>
              {allocations.length > 0 && (
                <p className="text-sm text-destructive">Cele {allocations.length} încadrări din această variantă vor fi înlocuite.</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSeedOpen(false)} disabled={seed.isPending}>Anulează</Button>
            <Button onClick={() => seed.mutate()} disabled={seed.isPending || sourceYears.length === 0}>
              {seed.isPending ? "Se preiau…" : "Preia"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!adding} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disciplină nouă la {selected?.name}</DialogTitle>
            <DialogDescription>Se adaugă doar în această variantă de lucru.</DialogDescription>
          </DialogHeader>
          {adding && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="new-subject">Disciplina</Label>
                <Input id="new-subject" list="lab-subjects" value={adding.subject} placeholder="ex. Matematică"
                  onChange={(e) => setAdding({ ...adding, subject: e.target.value })} />
                <datalist id="lab-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-hours">Ore pe săptămână</Label>
                <Input id="new-hours" type="number" inputMode="numeric" min={1} max={20} value={adding.hours}
                  onChange={(e) => setAdding({ ...adding, hours: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="new-teacher">Profesor</Label>
                <Select value={adding.teacherId} onValueChange={(v) => setAdding({ ...adding, teacherId: v })}>
                  <SelectTrigger id="new-teacher"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Fără profesor</SelectItem>
                    {teachers.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}{t.is_placeholder ? " (post)" : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Switch id="new-group" checked={adding.isGroup} onCheckedChange={(v) => setAdding({ ...adding, isGroup: v })} />
                <Label htmlFor="new-group">Vine doar o parte din clasă (grupă)</Label>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAdding(null)}>Anulează</Button>
            <Button onClick={() => addRow.mutate()} disabled={addRow.isPending}>Adaugă</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AllocationLinks({ rows, classById, onOpen }: {
  rows: AllocationRow[]; classById: Map<string, LabClass>; onOpen: (draftClassId: string) => void;
}) {
  const sorted = [...rows].sort((a, b) => {
    const ca = classById.get(a.draft_class_id); const cb = classById.get(b.draft_class_id);
    return (ca?.grade ?? 0) - (cb?.grade ?? 0) || (ca?.name ?? "").localeCompare(cb?.name ?? "", "ro") || a.subject.localeCompare(b.subject, "ro");
  });
  return (
    <div className="flex flex-wrap gap-2">
      {sorted.map((a) => (
        <Button key={a.id} variant="outline" size="sm" className="h-auto whitespace-normal py-1 text-left"
          onClick={() => onOpen(a.draft_class_id)}>
          {classById.get(a.draft_class_id)?.name ?? "—"} · {a.subject} · {hoursLabel(a.weekly_hours)}
          {a.teacher_state === "suggested" && a.draft_teacher_id ? " · sugestie" : ""}
        </Button>
      ))}
    </div>
  );
}
