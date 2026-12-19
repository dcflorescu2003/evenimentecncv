import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { searchProfiles } from "@/lib/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface Props {
  open: boolean;
  title: string;
  description: string;
  pending: boolean;
  onClose: () => void;
  onPick: (profileId: string) => void;
}

/** Caută o persoană din liceu care predă, pentru a o adăuga în variantă sau a-i atribui un post. */
export default function TeacherPickerDialog({ open, title, description, pending, onClose, onPick }: Props) {
  const [term, setTerm] = useState("");
  const search = term.trim();
  const results = useQuery({
    queryKey: ["timetable-lab", "teacher-search", search],
    enabled: open && search.length >= 2,
    queryFn: () => searchProfiles(search, ["teacher", "homeroom_teacher", "manager", "admin"], 20),
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setTerm(""); onClose(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" autoFocus placeholder="Caută după nume" aria-label="Caută persoana după nume"
            value={term} onChange={(e) => setTerm(e.target.value)} />
        </div>
        <div className="max-h-72 space-y-1 overflow-y-auto" data-testid="teacher-picker-results">
          {search.length < 2 && <p className="py-4 text-center text-sm text-muted-foreground">Scrie cel puțin două litere.</p>}
          {search.length >= 2 && results.isLoading && <p className="py-4 text-center text-sm text-muted-foreground">Se caută…</p>}
          {results.isError && <p className="py-4 text-center text-sm text-destructive">Căutarea nu a reușit. Încearcă din nou.</p>}
          {search.length >= 2 && results.data?.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">Nicio persoană găsită.</p>}
          {search.length >= 2 && results.data?.map((p) => (
            <Button key={p.id} variant="outline" className="w-full justify-start" disabled={pending}
              onClick={() => { setTerm(""); onPick(p.id); }}>
              {[p.last_name, p.first_name].filter(Boolean).join(" ") || p.display_name}
            </Button>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => { setTerm(""); onClose(); }}>Anulează</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
