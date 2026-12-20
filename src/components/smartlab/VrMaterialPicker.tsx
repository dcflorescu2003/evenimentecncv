import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { VR_SUBJECTS } from "@/lib/smartlab";
import { Check, Search, Loader2 } from "lucide-react";

export interface VrMaterial {
  id: string;
  subject: string;
  name: string;
  media_type: string | null;
  size_label: string | null;
  preview_url: string | null;
  is_cncv?: boolean;
}

const PAGE = 60;

export function VrMaterialPicker({
  selected,
  onChange,
}: {
  selected: VrMaterial[];
  onChange: (next: VrMaterial[]) => void;
}) {
  const [params, setParams] = useSearchParams();
  const search = params.get("vr_search") ?? "";
  const filter = params.get("vr_filter");
  const subject = VR_SUBJECTS.find((s) => s === filter) ?? null;
  const cncv = filter === "CNCV";
  const requested = Number(params.get("vr_count"));
  const limit = Number.isSafeInteger(requested) && requested >= PAGE ? requested : PAGE;

  function changeFilter(key: "vr_search" | "vr_filter", value: string | null) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      next.delete("vr_count");
      return next;
    }, { replace: true });
  }

  const { data, isLoading, isError } = useQuery({
    queryKey: ["vr-materials", search, subject, cncv, limit],
    queryFn: async () => {
      const items: VrMaterial[] = [];
      let count = 0;
      do {
        let q = supabase
          .from("vr_materials")
          .select("id, subject, name, media_type, size_label, preview_url, is_cncv", { count: "exact" })
          .order("name")
          .order("id")
          .range(items.length, Math.min(items.length + PAGE, limit) - 1);
        if (subject) q = q.eq("subject", subject);
        if (cncv) q = q.eq("is_cncv", true);
        if (search.trim().length >= 2) q = q.ilike("name", `%${search.trim()}%`);
        const result = await q;
        if (result.error) throw result.error;
        count = result.count ?? 0;
        items.push(...(result.data ?? []) as VrMaterial[]);
        if (!result.data?.length) break;
      } while (items.length < limit && items.length < count);
      return { items, count };
    },
  });

  const selectedIds = useMemo(() => new Set(selected.map((m) => m.id)), [selected]);

  function toggle(m: VrMaterial) {
    if (selectedIds.has(m.id)) onChange(selected.filter((x) => x.id !== m.id));
    else onChange([...selected, m]);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => changeFilter("vr_search", e.target.value)}
            placeholder="Caută material (min. 2 litere)"
            className="pl-9"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          size="sm"
          variant={!subject && !cncv ? "secondary" : "ghost"}
          onClick={() => changeFilter("vr_filter", null)}
        >
          Toate
        </Button>
        <Button
          type="button"
          size="sm"
          variant={cncv ? "default" : "ghost"}
          onClick={() => changeFilter("vr_filter", "CNCV")}
        >
          CNCV
        </Button>
        {VR_SUBJECTS.map((s) => (
          <Button
            key={s}
            type="button"
            size="sm"
            variant={subject === s ? "secondary" : "ghost"}
            onClick={() => changeFilter("vr_filter", s)}
          >
            {s}
          </Button>
        ))}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1 rounded-md border bg-muted/40 p-2">
          {selected.map((m) => (
            <Badge
              key={m.id}
              variant="secondary"
              className="cursor-pointer"
              onClick={() => toggle(m)}
              title="Elimină"
            >
              {m.name} ×
            </Badge>
          ))}
        </div>
      )}

      <ScrollArea className="h-[320px] rounded-md border">
        {isLoading ? (
          <div className="flex h-32 items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : isError ? (
          <p role="alert" className="p-4 text-sm text-destructive">Nu am putut încărca materialele. Încearcă din nou.</p>
        ) : (data?.items ?? []).length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Niciun material găsit.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-3 lg:grid-cols-4">
            {(data?.items ?? []).map((m) => {
              const isSel = selectedIds.has(m.id);
              return (
                <button
                  type="button"
                  key={m.id}
                  aria-pressed={isSel}
                  onClick={() => toggle(m)}
                  className={`group overflow-hidden rounded-md border text-left transition-colors ${
                    isSel ? "border-primary ring-2 ring-primary/30" : "hover:border-primary/40"
                  }`}
                >
                  <div className="relative aspect-video bg-muted">
                    {m.preview_url && (
                      <img
                        src={m.preview_url}
                        alt={m.name}
                        loading="lazy"
                        className={`h-full w-full ${m.is_cncv ? "object-contain" : "object-cover"}`}
                      />
                    )}
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-sm border ${isSel ? "border-primary bg-primary text-primary-foreground" : "border-primary bg-background"}`}
                    >
                      {isSel && <Check className="h-3 w-3" />}
                    </span>
                  </div>
                  <div className="space-y-0.5 p-2">
                    {m.is_cncv && <Badge className="text-[10px]">CNCV</Badge>}
                    <p className="line-clamp-2 text-xs font-medium">{m.name}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {m.subject}
                      {m.media_type ? ` · ${m.media_type}` : ""}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
        {!isError && (data?.items.length ?? 0) < (data?.count ?? 0) && (
          <div className="p-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => setParams((previous) => {
                const next = new URLSearchParams(previous);
                next.set("vr_count", String(limit + PAGE));
                return next;
              }, { replace: true })}
            >
              Încarcă mai multe
            </Button>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
