import { useState } from "react";
import { Search } from "lucide-react";
import { matchesSearch } from "@/lib/search";
import { couplingCandidates, type AllocationRow } from "@/lib/timetable-lab-allocations";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SHOWN = 60;

interface Props {
  /** disciplina de la care pornește cuplajul */
  row: AllocationRow;
  allocations: AllocationRow[];
  className: (draftClassId: string) => string;
  classOrder: (draftClassId: string) => number;
  teacherName: (draftTeacherId: string | null) => string;
  pending: boolean;
  onClose: () => void;
  onConfirm: (ids: string[]) => void;
}

/** Alege orele care se țin în același timp cu o disciplină (cuplaj între clase sau între grupe). */
export default function CouplingDialog({ row, allocations, className, classOrder, teacherName, pending, onClose, onConfirm }: Props) {
  const [term, setTerm] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const candidates = couplingCandidates(row, allocations);
  const otherHours = allocations.filter((a) => a.id !== row.id && a.weekly_hours !== row.weekly_hours).length;
  const label = (a: AllocationRow) => `${className(a.draft_class_id)} · ${a.subject}`;
  const found = candidates
    .filter((a) => matchesSearch(term, `${className(a.draft_class_id)} ${a.subject} ${teacherName(a.draft_teacher_id)}`))
    .sort((a, b) => classOrder(a.draft_class_id) - classOrder(b.draft_class_id) || a.subject.localeCompare(b.subject, "ro") || a.id.localeCompare(b.id));
  // cele bifate rămân vizibile chiar dacă nu se mai potrivesc cu căutarea
  const shown = [...candidates.filter((a) => picked.includes(a.id) && !found.includes(a)), ...found].slice(0, SHOWN);
  const partnersOf = (a: AllocationRow) => (a.link_id ? allocations.filter((o) => o.link_id === a.link_id && o.id !== a.id).length : 0);
  const toggle = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cuplează {label(row)}</DialogTitle>
          <DialogDescription>
            Orele cuplate se țin în același timp și se numără o singură dată la profesor și la clasă. Dacă aceeași clasă apare de două
            ori, orele ei devin ore pe grupe.
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Caută clasă, disciplină sau profesor" aria-label="Caută disciplina de cuplat"
            value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto" data-testid="coupling-candidates">
          {shown.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nicio disciplină găsită.</p>}
          {shown.map((a) => {
            const partners = partnersOf(a);
            return (
              <div key={a.id} className="flex items-start gap-2 rounded-md border p-2">
                <Checkbox id={`cp-${a.id}`} className="mt-0.5" checked={picked.includes(a.id)}
                  onCheckedChange={(v) => toggle(a.id, v === true)} />
                <Label htmlFor={`cp-${a.id}`} className="min-w-0 flex-1 font-normal leading-snug">
                  <span className="font-medium">{label(a)}</span>{a.is_group ? " · pe grupe" : ""}
                  <br />
                  <span className="text-muted-foreground">
                    {teacherName(a.draft_teacher_id)}
                    {partners > 0 ? ` · deja cuplată cu ${partners === 1 ? "o altă oră" : `alte ${partners} ore`}, care vin împreună cu ea` : ""}
                  </span>
                </Label>
              </div>
            );
          })}
          {found.length > shown.length && (
            <p className="py-2 text-center text-sm text-muted-foreground">Sunt și altele. Caută după clasă sau disciplină.</p>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Apar doar disciplinele cu {row.weekly_hours} {row.weekly_hours === 1 ? "oră" : "ore"} pe săptămână, ca {row.subject}.
          {otherHours > 0 ? " Pentru una cu alt număr de ore, potrivește întâi orele." : ""}
        </p>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>Anulează</Button>
          <Button onClick={() => onConfirm([row.id, ...picked])} disabled={pending || picked.length === 0}>
            {pending ? "Se cuplează…" : `Cuplează${picked.length ? ` (${picked.length})` : ""}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
