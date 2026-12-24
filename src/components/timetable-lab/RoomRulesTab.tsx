import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { applySubjectAlias } from "@/lib/schedule-aliases";
import type { SetupRoom } from "@/lib/timetable-lab";
import { sumHours, type AllocationRow } from "@/lib/timetable-lab-allocations";
import {
  GENERAL_ROOM_PREFERENCES, LESSON_KIND_LABELS, LESSON_KINDS, proposeDefaultRoomRules, roomRuleFor,
  type LessonKind, type RoomRule, type RoomRuleDraft,
} from "@/lib/timetable-lab-room-rules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Pick = "main" | "reserve";
interface Editing { id: string | null; subject: string; lesson_kind: LessonKind; is_strict: boolean; picks: Record<string, Pick> }

interface Props {
  draftId: string;
  rooms: SetupRoom[];
  rules: RoomRule[];
  allocations: AllocationRow[];
  onChanged: () => void;
  onError: (e: { code?: string; message?: string }) => void;
}

export default function RoomRulesTab({ draftId, rooms, rules, allocations, onChanged, onError }: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const roomById = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const subjects = useMemo(() => [...new Set(allocations.map((a) => a.subject))].sort((a, b) => a.localeCompare(b, "ro")), [allocations]);
  const defaults = useMemo(() => proposeDefaultRoomRules(rooms, rules), [rooms, rules]);
  const names = (ids: string[]) => ids.map((id) => roomById.get(id)?.name).filter(Boolean).join(", ");

  const saveRule = async (id: string | null, rule: RoomRuleDraft) => {
    const { error } = await supabase.rpc("save_timetable_draft_room_rule", {
      p_draft_id: draftId, p_rule_id: id as never, p_subject: rule.subject, p_lesson_kind: rule.lesson_kind,
      p_is_strict: rule.is_strict, p_room_ids: rule.room_ids, p_reserve_room_ids: rule.reserve_room_ids,
    });
    if (error) throw error;
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!editing) return;
      const subject = applySubjectAlias(editing.subject.trim());
      if (!subject) throw new Error("Disciplina este obligatorie");
      const of = (kind: Pick) => Object.entries(editing.picks).filter(([, v]) => v === kind).map(([id]) => id);
      if (!of("main").length) throw new Error("Alege cel puțin o sală principală.");
      await saveRule(editing.id, {
        subject, lesson_kind: editing.lesson_kind, is_strict: editing.is_strict, room_ids: of("main"), reserve_room_ids: of("reserve"),
      });
    },
    onSuccess: () => { onChanged(); setEditing(null); toast.success("Regulă salvată"); },
    onError,
  });

  const addDefaults = useMutation({
    mutationFn: async () => { for (const rule of defaults) await saveRule(null, rule); },
    onSuccess: () => { onChanged(); toast.success("Regulile obișnuite au fost adăugate"); },
    onError,
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("timetable_draft_room_rules").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { onChanged(); toast.success("Regulă ștearsă"); },
    onError,
  });

  const edit = (rule: RoomRule) => setEditing({
    id: rule.id, subject: rule.subject, lesson_kind: rule.lesson_kind, is_strict: rule.is_strict,
    picks: Object.fromEntries([...rule.room_ids.map((id) => [id, "main"]), ...rule.reserve_room_ids.map((id) => [id, "reserve"])]) as Record<string, Pick>,
  });
  const sorted = [...rules].sort((a, b) => a.subject.localeCompare(b.subject, "ro") || a.lesson_kind.localeCompare(b.lesson_kind));
  const pickable = rooms.filter((r) => r.use_in_timetable || (editing && r.id in editing.picks));

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        O regulă spune în ce săli se țin orele unei discipline. Disciplinele fără regulă folosesc sala clasei sau preferințele generale de mai jos. Sălile de rezervă sunt
        folosite doar când cele principale sunt ocupate.
      </p>
      <Card data-testid="general-room-preferences"><CardContent className="space-y-2 p-4">
        <p className="font-medium">Preferințe generale ale liceului</p>
        {GENERAL_ROOM_PREFERENCES.map(text => <p key={text} className="text-sm">{text}</p>)}
        <p className="text-sm text-muted-foreground">Se aplică automat la generare și optimizare, în toate variantele, dacă sala este folosită în orar și are suficiente locuri pentru o clasă întreagă. Nu sunt obligatorii și nu înlocuiesc regulile explicite. Mutările manuale rămân libere.</p>
      </CardContent></Card>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        {defaults.length > 0 && (
          <Button variant="outline" onClick={() => addDefaults.mutate()} disabled={addDefaults.isPending}>
            <Sparkles className="mr-2 h-4 w-4" />Adaugă regulile obișnuite ({defaults.length})
          </Button>
        )}
        <Button variant="outline" onClick={() => setEditing({ id: null, subject: "", lesson_kind: "any", is_strict: true, picks: {} })}>
          <Plus className="mr-2 h-4 w-4" />Regulă nouă
        </Button>
      </div>
      {defaults.length > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="room-rule-defaults">
          Regulile obișnuite: {defaults.map((d) => `${d.subject}${d.lesson_kind === "any" ? "" : ` (${LESSON_KIND_LABELS[d.lesson_kind].toLowerCase()})`}`).join(", ")}.
        </p>
      )}
      {sorted.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">Varianta nu are încă reguli explicite de săli; preferințele generale se aplică automat.</p>
      )}
      {sorted.map((rule) => {
        const applies = allocations.filter((a) => roomRuleFor(a, rules)?.id === rule.id);
        return (
          <Card key={rule.id} data-testid="room-rule">
            <CardContent className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <p className="font-medium">{rule.subject}</p>
                  <Badge variant="outline">{LESSON_KIND_LABELS[rule.lesson_kind]}</Badge>
                  <Badge variant={rule.is_strict ? "default" : "secondary"}>
                    {rule.is_strict ? "Doar în aceste săli" : "De preferat, altfel în sala clasei"}
                  </Badge>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" title="Schimbă regula" aria-label={`Schimbă regula pentru ${rule.subject}`} onClick={() => edit(rule)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Șterge regula" aria-label={`Șterge regula pentru ${rule.subject}`}
                    disabled={remove.isPending} onClick={() => remove.mutate(rule.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
              <p className="text-sm">Săli: {names(rule.room_ids) || "—"}</p>
              {rule.reserve_room_ids.length > 0 && <p className="text-sm">Rezervă: {names(rule.reserve_room_ids)}</p>}
              <p className="text-sm text-muted-foreground">
                {applies.length
                  ? `Se aplică la ${applies.length} ${applies.length === 1 ? "încadrare" : "încadrări"}, ${sumHours(applies)} ore pe săptămână.`
                  : "Nu se aplică încă niciunei încadrări."}
              </p>
            </CardContent>
          </Card>
        );
      })}

      <Dialog open={!!editing} onOpenChange={(o) => !o && !save.isPending && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Schimbă regula de săli" : "Regulă nouă de săli"}</DialogTitle>
            <DialogDescription>Se aplică doar în această variantă de lucru.</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="rule-subject">Disciplina</Label>
                <Input id="rule-subject" list="rule-subjects" value={editing.subject} placeholder="ex. TIC"
                  onChange={(e) => setEditing({ ...editing, subject: e.target.value })} />
                <datalist id="rule-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
              <div className="space-y-1">
                <Label htmlFor="rule-kind">Se aplică la</Label>
                <Select value={editing.lesson_kind} onValueChange={(v) => setEditing({ ...editing, lesson_kind: v as LessonKind })}>
                  <SelectTrigger id="rule-kind"><SelectValue /></SelectTrigger>
                  <SelectContent>{LESSON_KINDS.map((k) => <SelectItem key={k} value={k}>{LESSON_KIND_LABELS[k]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <RadioGroup value={editing.is_strict ? "strict" : "soft"} className="space-y-2"
                onValueChange={(v) => setEditing({ ...editing, is_strict: v === "strict" })}>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="strict" id="rule-strict" className="mt-1" />
                  <Label htmlFor="rule-strict" className="font-normal leading-snug">
                    <span className="font-medium">Doar în aceste săli</span><br />Niciodată în sala clasei.
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="soft" id="rule-soft" className="mt-1" />
                  <Label htmlFor="rule-soft" className="font-normal leading-snug">
                    <span className="font-medium">De preferat în aceste săli</span><br />Dacă nu se poate, ora rămâne în sala clasei.
                  </Label>
                </div>
              </RadioGroup>
              <div className="space-y-1">
                <p className="text-sm font-medium">Săli</p>
                <div className="max-h-64 space-y-1 overflow-y-auto" data-testid="rule-rooms">
                  {pickable.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1">
                      <span className="min-w-0 text-sm">{r.name}{r.use_in_timetable ? "" : " (scoasă din orar)"}</span>
                      <ToggleGroup type="single" size="sm" variant="outline" aria-label={`Sala ${r.name} în regulă`}
                        value={editing.picks[r.id] ?? ""}
                        onValueChange={(v) => {
                          const picks = { ...editing.picks };
                          if (v) picks[r.id] = v as Pick; else delete picks[r.id];
                          setEditing({ ...editing, picks });
                        }}>
                        <ToggleGroupItem value="main">Principală</ToggleGroupItem>
                        <ToggleGroupItem value="reserve">Rezervă</ToggleGroupItem>
                      </ToggleGroup>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={save.isPending}>Anulează</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>Salvează</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
