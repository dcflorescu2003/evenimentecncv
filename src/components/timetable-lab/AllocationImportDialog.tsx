import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, ChevronsUpDown, Upload, Sparkles } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { SUBJECT_ALIASES } from "@/lib/schedule-aliases";
import type { SetupTeacher } from "@/lib/timetable-lab";
import type { AllocationRow } from "@/lib/timetable-lab-allocations";
import { COLUMN_LABELS, MAX_IMPORT_BYTES, matrixLayout, matrixAllocations, canonicalImportSubject, importPayload, importRowIssues, prepareImportRows, suggestColumns, tableAllocations, workbookSheets, type ImportColumn, type ImportRow, type ExtractedAllocation } from "@/lib/timetable-lab-import";
import type { LabClass } from "./AllocationsTab";
import TeacherPickerDialog from "./TeacherPickerDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function Choice({value,items,label,onChange,empty="Alege…"}:{value:string;items:{id:string;name:string}[];label:string;onChange:(id:string)=>void;empty?:string}) {
  const [open,setOpen]=useState(false);
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button variant="outline" role="combobox" aria-label={label} aria-expanded={open} className="w-full justify-between min-w-0"><span className="truncate">{items.find(i=>i.id===value)?.name??empty}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0"/></Button></PopoverTrigger><PopoverContent className="w-72 p-0"><Command><CommandInput placeholder="Caută…"/><CommandList><CommandEmpty>Niciun rezultat.</CommandEmpty><CommandGroup>{items.map(i=><CommandItem key={i.id} value={i.name} onSelect={()=>{onChange(i.id);setOpen(false);}}><Check className={`mr-2 h-4 w-4 ${i.id===value?"opacity-100":"opacity-0"}`}/>{i.name}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>;
}
const extractionSchema=z.object({rows:z.array(z.object({class_name:z.string(),teacher_name:z.string(),subject:z.string(),weekly_hours:z.number().nullable(),is_group:z.boolean(),link_key:z.string(),note:z.string()})).max(1000),warnings:z.array(z.string())});
const imageData=(file:File)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Imaginea nu poate fi citită."));reader.readAsDataURL(file);});
interface Props {draftId:string;classes:LabClass[];teachers:SetupTeacher[];allocations:AllocationRow[];onClose:()=>void;onChanged:()=>void}
export default function AllocationImportDialog({draftId,classes,teachers,allocations,onClose,onChanged}:Props) {
  const [sheets,setSheets]=useState<Record<string,string[][]>>({});
  const [sheet,setSheet]=useState(""); const [header,setHeader]=useState(0);
  const [columns,setColumns]=useState<Record<ImportColumn,number>>(suggestColumns([]));
  const [images,setImages]=useState<File[]>([]); const [fileName,setFileName]=useState("");
  const [rows,setRows]=useState<ImportRow[]>([]); const [warnings,setWarnings]=useState<string[]>([]);
  const [warningsReviewed,setWarningsReviewed]=useState(false); const [replace,setReplace]=useState(false);
  const [replaceConfirmed,setReplaceConfirmed]=useState(false); const [status,setStatus]=useState(""); const [error,setError]=useState("");
  const [pickingTeacher,setPickingTeacher]=useState(false);
  const table=sheets[sheet]??[];
  const headers=table[header]??[];
  const matrix=useMemo(()=>matrixLayout(table),[table]);
  const knownSubjects=useMemo(()=>[...Object.values(SUBJECT_ALIASES),...allocations.map(a=>a.subject)],[allocations]);
  const included=rows.filter(r=>r.included);
  const issues=rows.map(r=>importRowIssues(r,rows,knownSubjects,allocations,replace));
  const problemCount=issues.filter(i=>i.length).length;
  const patch=(id:string,change:Partial<ImportRow>)=>setRows(old=>old.map(r=>r.id===id?{...r,...change}:r));
  const loadRows=(raw:ExtractedAllocation[],notes:string[]=[])=>{setRows(prepareImportRows(raw,classes,teachers));setWarnings(notes);setWarningsReviewed(false);setReplaceConfirmed(false);setError("");};
  const chooseSheet=(name:string,h=0)=>{setSheet(name);setHeader(h);setColumns(suggestColumns(sheets[name]?.[h]??[]));setRows([]);};
  const readFiles=useMutation({mutationFn:async(files:File[])=>{
    if(!files.length) return;
    if(files.some(f=>f.size>MAX_IMPORT_BYTES) || files.reduce((n,f)=>n+f.size,0)>MAX_IMPORT_BYTES) throw new Error("Fișierele trebuie să aibă cel mult 10 MB în total.");
    const excel=files.filter(f=>/\.(xlsx|xls|csv)$/i.test(f.name));
    if(excel.length){
      if(files.length!==1) throw new Error("Încarcă un singur fișier Excel odată.");
      const loaded=workbookSheets(await files[0].arrayBuffer()); const first=Object.keys(loaded)[0];
      if(!first) throw new Error("Fișierul nu conține foi de calcul.");
      setSheets(loaded);setSheet(first);setHeader(0);setColumns(suggestColumns(loaded[first][0]??[]));setImages([]);
    }else{
      if(files.length>6 || files.some(f=>!/^image\/(png|jpeg|webp)$/.test(f.type))) throw new Error("Alege cel mult 6 fotografii JPG, PNG sau WEBP.");
      setImages(files);setSheets({});setSheet("");
    }
    setFileName(files.map(f=>f.name).join(", "));setRows([]);setWarnings([]);setError("");
  },onError:e=>setError(e.message)});
  const analyze=useMutation({mutationFn:async()=>{
    setError("");setStatus("Se pregătește documentul…");
    const {data:{session}}=await supabase.auth.getSession(); if(!session) throw new Error("Autentifică-te din nou.");
    const text=table.length?JSON.stringify(table):undefined;
    if(text && text.length>150000) throw new Error("Foaia este prea mare pentru analiză. Împarte-o în fișiere mai mici.");
    const response=await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/extract-timetable-allocations`,{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({draftId,text,images:images.length?await Promise.all(images.map(imageData)):undefined})});
    if(!response.ok){const body=await response.json();throw new Error(body.error??"Analiza nu a putut porni.");}
    const reader=response.body?.getReader(); if(!reader) throw new Error("Răspunsul analizei lipsește.");
    const decoder=new TextDecoder(); let buffer=""; let result:z.infer<typeof extractionSchema>|null=null;
    const consume=(line:string)=>{if(!line.trim())return;const event=JSON.parse(line);if(event.error)throw new Error(event.error);if(event.status)setStatus(event.status);if(event.result)result=extractionSchema.parse(event.result);};
    try{while(true){const {done,value}=await reader.read();buffer+=decoder.decode(value,{stream:!done});const lines=buffer.split("\n");buffer=lines.pop()??"";lines.forEach(consume);if(done)break;}consume(buffer);}finally{reader.releaseLock();}
    if(!result) throw new Error("Analiza nu s-a încheiat. Nu se salvează rezultate parțiale.");
    return result;
  },onSuccess:r=>loadRows(r.rows.map(row=>({class_name:row.class_name??"",teacher_name:row.teacher_name??"",subject:row.subject??"",weekly_hours:row.weekly_hours??null,is_group:row.is_group??false,link_key:row.link_key??"",note:row.note??""})),r.warnings),onError:e=>setError(e.message),onSettled:()=>setStatus("")});
  const save=useMutation({mutationFn:async()=>{
    if(!included.length || problemCount || (warnings.length && !warningsReviewed) || (replace && allocations.length>0 && !replaceConfirmed)) throw new Error("Rezolvă și confirmă observațiile înainte de salvare.");
    const {data,error}=await supabase.rpc("import_timetable_draft_allocations",{p_draft_id:draftId,p_rows:importPayload(rows),p_replace:replace});if(error)throw error;return data;
  },onSuccess:n=>{onChanged();toast.success(`${n} încadrări importate`);onClose();},onError:e=>setError(e.message)});
  const addTeacher=useMutation({mutationFn:async(id:string)=>{const {error}=await supabase.from("timetable_draft_teachers").upsert({draft_id:draftId,teacher_id:id},{onConflict:"draft_id,teacher_id",ignoreDuplicates:true});if(error)throw error;},onSuccess:()=>{onChanged();setPickingTeacher(false);toast.success("Profesor adăugat în variantă. Alege-l în rândurile importate.");},onError:e=>setError(e.message)});
  const busy=readFiles.isPending||analyze.isPending||save.isPending;
  return <Dialog open onOpenChange={o=>!o&&!busy&&onClose()}><DialogContent className="max-w-5xl max-h-[90dvh] overflow-y-auto"><DialogHeader><DialogTitle>Import încadrări</DialogTitle><DialogDescription>Excel sau fotografii de pe hârtie. Verifici totul înainte de salvare; orarul real nu se modifică.</DialogDescription></DialogHeader>
    <div className="space-y-4">
      <div className="space-y-2"><Label htmlFor="allocation-files">Fișier Excel sau fotografii (maximum 10 MB în total)</Label><Input id="allocation-files" type="file" accept=".xlsx,.xls,.csv,image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{readFiles.mutate(Array.from(e.target.files??[]));e.target.value="";}}/><p className="text-xs text-muted-foreground break-all">{fileName||"Excel: un rând pe încadrare sau analiză AI pentru tabele cu clase pe coloane. Fotografii: JPG, PNG, WEBP."}</p></div>
      {Object.keys(sheets).length>0&&<div className="space-y-3 rounded-lg border p-3"><div className="grid gap-3 sm:grid-cols-2"><div><Label htmlFor="import-sheet">Foaia</Label><Select value={sheet} onValueChange={v=>chooseSheet(v)} disabled={busy}><SelectTrigger id="import-sheet"><SelectValue/></SelectTrigger><SelectContent>{Object.keys(sheets).map(n=><SelectItem key={n} value={n}>{n}</SelectItem>)}</SelectContent></Select></div><div><Label htmlFor="import-header">Rândul cu denumirile coloanelor</Label><Input id="import-header" type="number" min={1} max={table.length} value={header+1} disabled={busy||!table.length} onChange={e=>{const n=Number(e.target.value)-1;if(Number.isInteger(n)&&n>=0&&n<table.length)chooseSheet(sheet,n);}}/></div></div>
        {!table.length&&<p className="text-sm text-muted-foreground">Foaia este goală. Alege altă foaie.</p>}
        {table.length>0&&<div className="grid gap-3 sm:grid-cols-3">{(Object.keys(COLUMN_LABELS) as ImportColumn[]).map(k=><div key={k}><Label htmlFor={`column-${k}`}>{COLUMN_LABELS[k]}</Label><Select disabled={busy} value={String(columns[k])} onValueChange={v=>{setColumns({...columns,[k]:Number(v)});setRows([]);}}><SelectTrigger id={`column-${k}`}><SelectValue/></SelectTrigger><SelectContent><SelectItem value="-1">Nu există coloană</SelectItem>{headers.map((h,i)=><SelectItem key={i} value={String(i)}>{i+1}: {h||"Fără titlu"}</SelectItem>)}</SelectContent></Select></div>)}</div>}
        {matrix&&<div className="space-y-2 rounded-lg border p-3"><p className="text-sm">Format recunoscut: profesori pe rânduri, {matrix.classes.length} clase pe coloane. T = teorie, L = laborator, O = opțional de definit. Se citește doar foaia aleasă; cuplajele se verifică separat.</p><Button variant="outline" disabled={busy} onClick={()=>{try{const result=matrixAllocations(table);loadRows(result.rows,result.warnings);}catch(e){setError((e as Error).message);}}}>Citește matricea pe clase</Button></div>}
        <p className="text-xs text-muted-foreground">Primul rând de date: {(table[header+1]??[]).join(" · ")}</p><Button variant="outline" disabled={busy||!table.length} onClick={()=>{try{loadRows(tableAllocations(table,header,columns));}catch(e){setError((e as Error).message);}}}><Upload className="mr-2 h-4 w-4"/>Citește coloanele alese</Button>
      </div>}
      {(table.length>0||images.length>0)&&<div className="space-y-2"><p className="text-sm text-muted-foreground">La apăsarea butonului, documentul ales este trimis către recunoașterea AI din Lovable Cloud. Analiza consumă credite AI și poate greși; nu salvează automat.</p><Button variant="outline" disabled={busy} onClick={()=>analyze.mutate()}><Sparkles className="mr-2 h-4 w-4"/>{analyze.isPending?status||"Se analizează…":"Analizează documentul cu AI"}</Button></div>}
      {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
      {warnings.length>0&&<div className="space-y-2 rounded-lg border p-3"><p className="font-medium">Observații de verificat</p>{warnings.map((w,i)=><p key={i} className="text-sm">{w}</p>)}<div className="flex items-center gap-2"><Checkbox id="warnings-reviewed" checked={warningsReviewed} onCheckedChange={v=>setWarningsReviewed(v===true)}/><Label htmlFor="warnings-reviewed">Am verificat observațiile generale</Label></div></div>}
      {rows.length>0&&<><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">{included.length} rânduri selectate · {problemCount} cu probleme</p><Button variant="outline" disabled={busy} onClick={()=>setPickingTeacher(true)}>Adaugă profesor în variantă</Button></div><p className="text-sm text-muted-foreground">Un profesor nerecunoscut nu este creat automat. Alege persoana sau un post din variantă; poți confirma explicit și „Fără profesor”. Pentru un opțional nou, corectează denumirea și confirmă verificarea. Același cod cuplaj înseamnă ore ținute simultan.</p>
        <div className="space-y-3">{rows.map((r,i)=><div key={r.id} data-testid="import-allocation-row" className={`space-y-3 rounded-lg border p-3 ${!r.included?"opacity-60":""}`}><div className="flex items-center gap-2"><Checkbox id={`include-${r.id}`} checked={r.included} disabled={busy} onCheckedChange={v=>patch(r.id,{included:v===true})}/><Label htmlFor={`include-${r.id}`}>Rând {i+1}: {r.class_name||"Clasă neclară"} · {r.teacher_name||"Profesor lipsă"}</Label></div><div className="grid gap-3 sm:grid-cols-3"><div><Label>Clasa</Label><Choice label={`Clasa rândului ${i+1}`} value={r.classId} items={classes} onChange={classId=>patch(r.id,{classId})}/></div><div><Label htmlFor={`subject-${r.id}`}>Disciplina</Label><Input id={`subject-${r.id}`} disabled={busy} value={r.subject} onChange={e=>patch(r.id,{subject:e.target.value,reviewed:false})} onBlur={()=>patch(r.id,{subject:canonicalImportSubject(r.subject)})}/></div><div><Label>Profesor</Label><Choice label={`Profesorul rândului ${i+1}`} value={r.teacherId} items={[{id:"",name:"Fără profesor"},...teachers]} onChange={teacherId=>patch(r.id,{teacherId,reviewed:false})}/></div><div><Label htmlFor={`hours-${r.id}`}>Ore pe săptămână</Label><Input id={`hours-${r.id}`} disabled={busy} type="number" min={1} max={20} value={r.weekly_hours??""} onChange={e=>patch(r.id,{weekly_hours:e.target.value?Number(e.target.value):null})}/></div><div><Label htmlFor={`link-${r.id}`}>Cod cuplaj (opțional)</Label><Input id={`link-${r.id}`} disabled={busy} value={r.link_key} onChange={e=>patch(r.id,{link_key:e.target.value})}/></div><div className="flex items-center gap-2"><Checkbox id={`group-${r.id}`} checked={r.is_group} disabled={busy} onCheckedChange={v=>patch(r.id,{is_group:v===true})}/><Label htmlFor={`group-${r.id}`}>Vine doar o grupă</Label></div></div>{r.note&&<p className="text-sm">Observație: {r.note}</p>}{r.included&&issues[i].map((issue,j)=><p key={j} className="text-sm text-destructive">{issue}</p>)}<div className="flex items-center gap-2"><Checkbox id={`review-${r.id}`} checked={r.reviewed} disabled={busy} onCheckedChange={v=>patch(r.id,{reviewed:v===true})}/><Label htmlFor={`review-${r.id}`} className="font-normal">Am verificat disciplina, profesorul și observația acestui rând</Label></div></div>)}</div>
        <div className="space-y-2 rounded-lg border p-3"><div className="flex items-center gap-2"><Checkbox id="import-replace" checked={replace} disabled={busy} onCheckedChange={v=>{setReplace(v===true);setReplaceConfirmed(false);}}/><Label htmlFor="import-replace">Înlocuiește toate încadrările variantei (implicit: adaugă)</Label></div>{replace&&allocations.length>0&&<div className="flex items-start gap-2"><Checkbox id="replace-confirmed" checked={replaceConfirmed} disabled={busy} onCheckedChange={v=>setReplaceConfirmed(v===true)}/><Label htmlFor="replace-confirmed" className="text-destructive">Confirm înlocuirea celor {allocations.length} încadrări existente și a cuplajelor lor</Label></div>}</div>
      </>}
    </div><DialogFooter><Button variant="outline" disabled={busy} onClick={onClose}>Anulează</Button><Button disabled={busy||!included.length||problemCount>0||(warnings.length>0&&!warningsReviewed)||(replace&&allocations.length>0&&!replaceConfirmed)} onClick={()=>save.mutate()}>{save.isPending?"Se salvează…":`Importă ${included.length} încadrări`}</Button></DialogFooter>
    {pickingTeacher&&<TeacherPickerDialog open title="Adaugă profesor în variantă" description="Profesorul va fi disponibil pentru rândurile importului." pending={addTeacher.isPending} onClose={()=>setPickingTeacher(false)} onPick={id=>addTeacher.mutate(id)}/>}
  </DialogContent></Dialog>;
}
