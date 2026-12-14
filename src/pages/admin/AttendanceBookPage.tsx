import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { ArrowLeft, FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSchoolTimetable } from "@/hooks/useSchoolTimetable";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { BOOK_WEEKDAYS, buildDayRows, monthWorkdays, weekdayOf, type BookOrder } from "@/lib/attendance-book";
import { bucharestToday, displayMonday, weekSlotFor } from "@/lib/duty-schedule";
import { downloadFileMobileSafe } from "@/lib/download";
import { ensureUnicodeFont, PDF_FONT } from "@/lib/pdf-font";
import { PERIODS } from "@/lib/schedule-periods";

const MONTHS = ["Ianuarie", "Februarie", "Martie", "Aprilie", "Mai", "Iunie", "Iulie", "August", "Septembrie", "Octombrie", "Noiembrie", "Decembrie"];

export default function AttendanceBookPage() {
  const today = bucharestToday();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [order, setOrder] = useState<BookOrder>("teacher");
  const [withDuty, setWithDuty] = useState(false);
  const [busy, setBusy] = useState(false);
  const timetable = useSchoolTimetable();
  const days = useMemo(() => monthWorkdays(year, month), [year, month]);

  const duty = useQuery({
    queryKey: ["attendance_book_duty"],
    enabled: withDuty,
    queryFn: async () => {
      const [{ data: s, error: e1 }, { data: rows, error: e2 }] = await Promise.all([
        supabase.from("duty_settings").select("anchor_monday").maybeSingle(),
        supabase.from("duty_schedule").select("week_slot, weekday, shift, position, teacher_id"),
      ]);
      if (e1 || e2) throw e1 ?? e2;
      const ids = [...new Set((rows ?? []).map((r) => r.teacher_id).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data, error } = await supabase.from("profiles").select("id, first_name, last_name").in("id", ids);
        if (error) throw error;
        for (const p of data ?? []) names.set(p.id, `${p.last_name} ${p.first_name}`);
      }
      return { anchor: s?.anchor_monday ?? "2026-11-09", rows: rows ?? [], names };
    },
  });

  const changeMonth = (y: number, m: number) => { setYear(y); setMonth(m); setExcluded(new Set()); };
  const toggle = (d: string) => setExcluded((prev) => { const n = new Set(prev); n.has(d) ? n.delete(d) : n.add(d); return n; });

  const dutyNames = (d: string): string[] => {
    if (!withDuty || !duty.data) return ["", ""];
    const slot = weekSlotFor(displayMonday(d), duty.data.anchor);
    const wd = weekdayOf(d);
    const found = duty.data.rows.filter((r) => r.week_slot === slot && r.weekday === wd && r.teacher_id)
      .sort((a, b) => (a.shift === b.shift ? a.position - b.position : a.shift === "morning" ? -1 : 1))
      .map((r) => duty.data!.names.get(r.teacher_id!) ?? "");
    const unique = [...new Set(found.filter(Boolean))];
    return [unique.slice(0, Math.ceil(unique.length / 2)).join(", "), unique.slice(Math.ceil(unique.length / 2)).join(", ")];
  };

  const generate = async () => {
    const selected = days.filter((d) => !excluded.has(d));
    if (!selected.length) return toast.error("Selectează cel puțin o zi.");
    if (!timetable.data) return;
    if (withDuty && !duty.data) return toast.error("Programul de serviciu nu s-a încărcat încă.");
    setBusy(true);
    try {
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      await ensureUnicodeFont(doc);
      selected.forEach((d, i) => {
        if (i > 0) doc.addPage();
        const wd = weekdayOf(d);
        doc.setFont(PDF_FONT, "bold"); doc.setFontSize(18);
        doc.text(BOOK_WEEKDAYS[wd - 1], 105, 18, { align: "center" });
        doc.setFont(PDF_FONT, "normal"); doc.setFontSize(11);
        doc.text([`Ziua ${Number(d.slice(8))}`, `Luna ${Number(d.slice(5, 7))}`, `Anul ${d.slice(0, 4)}`], 14, 28);
        const rows = buildDayRows(timetable.data.parts, wd, order).map((r) => [String(r.period), r.className, r.subject, r.teacher, ""]);
        const [d1, d2] = dutyNames(d);
        rows.push(["", "", "Profesor de serviciu,", d1, ""], ["", "", "Profesor de serviciu,", d2, ""], ["", "", "Director,", "", ""]);
        autoTable(doc, {
          startY: 44,
          head: [["ORA", "CLASA", "DISCIPLINA", "NUMELE ȘI PRENUMELE", "SEMNĂTURA"]],
          body: rows,
          theme: "grid",
          styles: { font: PDF_FONT, fontSize: 9, cellPadding: 1.6, textColor: 20, lineColor: 60, lineWidth: 0.2 },
          headStyles: { fillColor: [235, 235, 235], textColor: 20, fontStyle: "bold" },
          columnStyles: { 0: { cellWidth: 14, halign: "center" }, 1: { cellWidth: 24 }, 2: { cellWidth: 45 }, 3: { cellWidth: 55 }, 4: { cellWidth: 44 } },
          didParseCell: (data) => {
            if (data.section !== "body") return;
            const period = rows[data.row.index]?.[0];
            if (period && period !== rows[data.row.index + 1]?.[0]) {
              // Emphasize the end of each period across all columns, without extra rows.
              data.cell.styles.lineWidth = { top: 0.2, right: 0.2, bottom: 0.6, left: 0.2 };
            }
          },
          willDrawCell: (data) => {
            if (data.section === "body" && data.column.index === 0 && PERIODS.some((p) => p.period === Number(data.cell.raw))) {
              // Draw both labels ourselves without changing AutoTable's row height.
              data.cell.text = [];
            }
          },
          didDrawCell: (data) => {
            if (data.section !== "body" || data.column.index !== 0) return;
            const period = PERIODS.find((p) => p.period === Number(data.cell.raw));
            if (!period) return;
            const x = data.cell.x + data.cell.width / 2;
            const y = data.cell.y + data.cell.height / 2;
            doc.setFont(PDF_FONT, "normal");
            doc.setFontSize(9);
            doc.text(String(period.period), x, y - 0.6, { align: "center" });
            doc.setFontSize(4.7);
            const interval = `${period.start} - ${period.end}`;
            const availableWidth = data.cell.width - 2;
            const width = doc.getTextWidth(interval);
            if (width > availableWidth) doc.setFontSize(4.7 * availableWidth / width);
            doc.text(interval, x, y + 1.7, { align: "center" });
            doc.setFontSize(9);
          },
        });
      });
      const base64 = doc.output("datauristring").split(",")[1];
      await downloadFileMobileSafe(`condica-${year}-${String(month).padStart(2, "0")}.pdf`, base64, "application/pdf");
    } catch (e: any) {
      toast.error(e?.message ?? "Nu s-a putut genera condica.");
    } finally { setBusy(false); }
  };

  const firstDow = days.length ? weekdayOf(days[0]) : 1;
  const years = [year - 1, year, year + 1];

  return (
    <div className="space-y-6">
      <Button variant="ghost" asChild><Link to="/admin/schedules"><ArrowLeft className="mr-2 h-4 w-4" />Înapoi la orar</Link></Button>
      <h1 className="text-2xl font-bold">Condică de prezență</h1>
      <Card>
        <CardHeader><CardTitle>Luna</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Select value={String(month)} onValueChange={(v) => changeMonth(year, Number(v))}>
              <SelectTrigger className="w-44" aria-label="Luna"><SelectValue /></SelectTrigger>
              <SelectContent>{MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}</SelectContent>
            </Select>
            <Select value={String(year)} onValueChange={(v) => changeMonth(Number(v), month)}>
              <SelectTrigger className="w-28" aria-label="Anul"><SelectValue /></SelectTrigger>
              <SelectContent>{years.map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground">Debifează zilele libere și vacanțele. Zilele bifate apar în condică.</p>
          <div className="grid max-w-md grid-cols-5 gap-2">
            {BOOK_WEEKDAYS.map((w) => <div key={w} className="text-center text-xs font-semibold text-muted-foreground">{w.slice(0, 3)}</div>)}
            {Array.from({ length: firstDow - 1 }).map((_, i) => <div key={`e${i}`} />)}
            {days.map((d) => {
              const on = !excluded.has(d);
              return (
                <button key={d} type="button" onClick={() => toggle(d)} aria-pressed={on} aria-label={`Ziua ${Number(d.slice(8))}`}
                  className={`flex h-11 items-center justify-center gap-1 rounded-md border text-sm ${on ? "border-primary bg-primary/10 font-semibold" : "text-muted-foreground line-through"}`}>
                  {Number(d.slice(8))}
                </button>
              );
            })}
          </div>
          <p className="text-sm">{days.length - excluded.size} zile selectate</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Opțiuni</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <RadioGroup value={order} onValueChange={(v) => setOrder(v as BookOrder)} className="space-y-2">
            <div className="flex items-center gap-2"><RadioGroupItem value="subject" id="o-subj" /><Label htmlFor="o-subj">Pe discipline</Label></div>
            <div className="flex items-center gap-2"><RadioGroupItem value="teacher" id="o-teach" /><Label htmlFor="o-teach">Alfabetic după profesor</Label></div>
          </RadioGroup>
          <div className="flex items-center gap-2">
            <Checkbox id="duty" checked={withDuty} onCheckedChange={(v) => setWithDuty(v === true)} />
            <Label htmlFor="duty">Completează profesorii de serviciu</Label>
          </div>
          <Button onClick={generate} disabled={busy || timetable.isLoading || !!timetable.error}>
            {busy || timetable.isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />}
            Generează PDF
          </Button>
          {timetable.error && <p className="text-sm text-destructive">Orarul nu s-a putut încărca.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
