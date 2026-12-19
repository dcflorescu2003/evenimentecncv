import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { Download, Plus, Search, Trash2, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DAYS, PERIODS } from "@/lib/schedule-periods";
import { daysLabel, FULL_NORM_HOURS, suggestedTeachingDays, teacherDayPlan, type SetupTeacher } from "@/lib/timetable-lab";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import TeacherPickerDialog from "@/components/timetable-lab/TeacherPickerDialog";

const AUTO = "auto";
const ANY = "any";
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

type Patch = Partial<Pick<SetupTeacher, "weekly_hours" | "max_days" | "available_days" | "first_period" | "last_period">>;

interface Props {
  draftId: string;
  /** cheia interogării variantei, pentru a arăta imediat schimbarea făcută */
  queryKey: QueryKey;
  teachers: SetupTeacher[];
  /** când varianta are încadrări, orele profesorilor se calculează din ele și nu se mai scriu de mână */
  hoursFromAllocations: boolean;
  onChanged: () => void;
  onError: (e: { code?: string; message?: string }) => void;
}

export default function TeachersTab({ draftId, queryKey, teachers, hoursFromAllocations, onChanged, onError }: Props) {
  const [newPost, setNewPost] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [assigning, setAssigning] = useState<SetupTeacher | null>(null);
  const [postToDelete, setPostToDelete] = useState<SetupTeacher | null>(null);
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";

  const qc = useQueryClient();
  const update = useMutation({
    // schimbarea apare pe loc, ca două apăsări rapide să pornească de la starea deja schimbată
    onMutate: async ({ id, patch }: { id: string; patch: Patch }) => {
      await qc.cancelQueries({ queryKey });
      qc.setQueryData(queryKey, (old: { teachers: SetupTeacher[] } | null | undefined) =>
        old ? { ...old, teachers: old.teachers.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : old);
    },
    mutationFn: async ({ id, patch }: { id: string; patch: Patch }) => {
      const { error } = await supabase.from("timetable_draft_teachers").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: onChanged, onError,
  });

  const seed = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("seed_timetable_draft_teachers", { p_draft_id: draftId });
      if (error) throw error;
      return data ?? 0;
    },
    onSuccess: (added) => {
      onChanged();
      toast.success(added > 0 ? `${added} profesori preluați din orarul existent` : "Nu sunt profesori noi de preluat din orar");
    },
    onError,
  });

  const addPost = useMutation({
    mutationFn: async (name: string) => {
      const n = name.trim();
      if (!n) throw new Error("Denumirea este obligatorie");
      const { error } = await supabase.from("timetable_draft_teachers").insert({ draft_id: draftId, placeholder_name: n });
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); setNewPost(null); toast.success("Post adăugat; îi poți da ore din fila Încadrări"); },
    onError,
  });

  const addPerson = useMutation({
    mutationFn: async (profileId: string) => {
      const { error } = await supabase.from("timetable_draft_teachers").insert({ draft_id: draftId, teacher_id: profileId });
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); setPicking(false); toast.success("Profesor adăugat în variantă"); },
    onError,
  });

  const assign = useMutation({
    mutationFn: async ({ postId, profileId }: { postId: string; profileId: string }) => {
      const { error } = await supabase.rpc("assign_timetable_draft_placeholder", { p_placeholder_id: postId, p_teacher_id: profileId });
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); setAssigning(null); toast.success("Orele postului au trecut la persoana aleasă"); },
    onError,
  });

  const deletePost = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("timetable_draft_teachers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); setPostToDelete(null); toast.success("Post șters"); },
    onError,
  });

  const shown = useMemo(() => {
    const needle = fold(q.trim());
    return needle ? teachers.filter((t) => fold(t.name).includes(needle)) : teachers;
  }, [teachers, q]);

  const full = teachers.filter((t) => t.weekly_hours >= FULL_NORM_HOURS).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Cine are cel puțin {FULL_NORM_HOURS} de ore este considerat disponibil toate cele 5 zile. Celorlalți generatorul le va grupa orele
        în cât mai puține zile. Schimbă doar unde știi că programul este altul.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Caută profesor" aria-label="Caută profesor" value={q}
            onChange={(e) => setParams((p) => {
              const n = new URLSearchParams(p);
              if (e.target.value) n.set("q", e.target.value); else n.delete("q");
              return n;
            }, { replace: true })} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button variant="outline" onClick={() => setNewPost("")}><Plus className="mr-2 h-4 w-4" />Profesor suplinitor nou</Button>
          <Button variant="outline" onClick={() => setPicking(true)}><UserPlus className="mr-2 h-4 w-4" />Adaugă profesor</Button>
          <Button variant="outline" onClick={() => seed.mutate()} disabled={seed.isPending}>
            <Download className="mr-2 h-4 w-4" />Preia profesorii din orarul existent
          </Button>
        </div>
      </div>

      {teachers.length > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="teachers-summary">
          {teachers.length} profesori · {full} cu cel puțin {FULL_NORM_HOURS} de ore · {teachers.length - full} cu mai puține ore
        </p>
      )}
      {teachers.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Varianta nu are încă profesori. Preia-i din orarul existent, cu orele pe care le au acum.
        </p>
      )}
      {teachers.length > 0 && shown.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">Niciun profesor găsit.</p>
      )}

      {shown.map((t) => {
        const suggested = suggestedTeachingDays(t.weekly_hours);
        const plan = teacherDayPlan(t);
        const custom = t.max_days != null || t.available_days.length < 5 || t.first_period != null || t.last_period != null;
        return (
          <Card key={t.id} data-testid={`teacher-${t.name}`}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">{t.name}</p>
                <Badge variant="secondary">Ore grupate în {daysLabel(plan)}</Badge>
                {custom && <Badge variant="outline">Program stabilit de mână</Badge>}
                {t.is_placeholder && (
                  <>
                    <Badge variant="outline">Post fără persoană</Badge>
                    <Button variant="outline" size="sm" className="sm:ml-auto" onClick={() => setAssigning(t)}>
                      <UserCheck className="mr-2 h-4 w-4" />Atribuie persoana
                    </Button>
                    <Button variant="ghost" size="icon" title="Șterge postul" aria-label={`Șterge postul ${t.name}`} onClick={() => setPostToDelete(t)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label htmlFor={`hours-${t.id}`}>{hoursFromAllocations ? "Ore din încadrări" : "Ore pe săptămână"}</Label>
                  <Input id={`hours-${t.id}`} type="number" inputMode="numeric" min={0} max={60} disabled={hoursFromAllocations}
                    key={`${t.id}-${t.weekly_hours}`} defaultValue={t.weekly_hours}
                    onBlur={(e) => {
                      const next = Math.round(Number(e.target.value.trim()));
                      if (e.target.value.trim() === "" || !Number.isFinite(next) || next < 0 || next > 60) {
                        toast.error("Numărul de ore trebuie să fie între 0 și 60");
                        e.target.value = String(t.weekly_hours);
                        return;
                      }
                      if (next !== t.weekly_hours) update.mutate({ id: t.id, patch: { weekly_hours: next } });
                    }} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`days-${t.id}`}>În câte zile</Label>
                  <Select value={t.max_days == null ? AUTO : String(t.max_days)}
                    onValueChange={(v) => update.mutate({ id: t.id, patch: { max_days: v === AUTO ? null : Number(v) } })}>
                    <SelectTrigger id={`days-${t.id}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={AUTO}>Automat ({daysLabel(suggested)})</SelectItem>
                      {[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>Cel mult {n} {n === 1 ? "zi" : "zile"}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`from-${t.id}`}>De la ora</Label>
                  <Select value={t.first_period == null ? ANY : String(t.first_period)}
                    onValueChange={(v) => update.mutate({ id: t.id, patch: { first_period: v === ANY ? null : Number(v) } })}>
                    <SelectTrigger id={`from-${t.id}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Oricând</SelectItem>
                      {PERIODS.filter((p) => t.last_period == null || p.period <= t.last_period).map((p) => (
                        <SelectItem key={p.period} value={String(p.period)}>Ora {p.period} ({p.start})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`to-${t.id}`}>Până la ora</Label>
                  <Select value={t.last_period == null ? ANY : String(t.last_period)}
                    onValueChange={(v) => update.mutate({ id: t.id, patch: { last_period: v === ANY ? null : Number(v) } })}>
                    <SelectTrigger id={`to-${t.id}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY}>Oricând</SelectItem>
                      {PERIODS.filter((p) => t.first_period == null || p.period >= t.first_period).map((p) => (
                        <SelectItem key={p.period} value={String(p.period)}>Ora {p.period} ({p.end})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">Zile în care poate veni</p>
                <ToggleGroup type="multiple" variant="outline" className="flex-wrap justify-start" aria-label={`Zile în care poate veni ${t.name}`}
                  value={t.available_days.map(String)}
                  onValueChange={(v) => {
                    if (v.length === 0) { toast.error("Trebuie să rămână cel puțin o zi"); return; }
                    update.mutate({ id: t.id, patch: { available_days: v.map(Number).sort((a, b) => a - b) } });
                  }}>
                  {DAYS.map((d) => <ToggleGroupItem key={d.value} value={String(d.value)} aria-label={d.label}>{d.label}</ToggleGroupItem>)}
                </ToggleGroup>
              </div>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={newPost !== null} onOpenChange={(o) => !o && setNewPost(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Profesor suplinitor nou</DialogTitle>
            <DialogDescription>
              Un post fără persoană, pentru orele care nu au încă profesor. Când apare persoana, îi atribui postul și orele trec la ea.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="lab-post-name">Denumire</Label>
            <Input id="lab-post-name" value={newPost ?? ""} onChange={(e) => setNewPost(e.target.value)} placeholder="ex. Suplinitor Matematică" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewPost(null)}>Anulează</Button>
            <Button onClick={() => addPost.mutate(newPost ?? "")} disabled={addPost.isPending}>Adaugă</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TeacherPickerDialog open={picking} title="Adaugă profesor în variantă"
        description="Caută o persoană din liceu care nu apare încă în această variantă."
        pending={addPerson.isPending} onClose={() => setPicking(false)} onPick={(id) => addPerson.mutate(id)} />

      <TeacherPickerDialog open={!!assigning} title={`Atribuie postul „${assigning?.name ?? ""}”`}
        description="Toate orele postului trec la persoana aleasă. Dacă persoana este deja în variantă, orele se adaugă la ale ei."
        pending={assign.isPending} onClose={() => setAssigning(null)}
        onPick={(id) => assigning && assign.mutate({ postId: assigning.id, profileId: id })} />

      <AlertDialog open={!!postToDelete} onOpenChange={(o) => !o && setPostToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi postul „{postToDelete?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>Orele lui rămân în încadrări, dar fără profesor.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction onClick={() => postToDelete && deletePost.mutate(postToDelete.id)}>Șterge</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
