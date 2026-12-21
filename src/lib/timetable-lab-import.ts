import * as XLSX from "xlsx";
import { applySubjectAlias, SUBJECT_ALIASES } from "@/lib/schedule-aliases";
import type { AllocationRow } from "@/lib/timetable-lab-allocations";

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
export interface ExtractedAllocation { class_name: string; teacher_name: string; subject: string; weekly_hours: number | null; is_group: boolean; link_key: string; note: string }
export interface ImportRow extends ExtractedAllocation { id: string; included: boolean; classId: string; teacherId: string; reviewed: boolean }
export type ImportColumn = "class_name" | "teacher_name" | "subject" | "weekly_hours" | "is_group" | "link_key";
export const COLUMN_LABELS: Record<ImportColumn, string> = { class_name: "Clasa", teacher_name: "Profesor", subject: "Disciplina", weekly_hours: "Ore pe săptămână", is_group: "Pe grupe", link_key: "Cod cuplaj" };
export const normalizeImport = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const roman: Record<string, number> = { v:5, vi:6, vii:7, viii:8, ix:9, x:10, xi:11, xii:12 };
export function classImportKey(s: string): string {
  const clean = s.toLowerCase().replace(/clasa|a\s+(?=[ivx])/g, "").replace(/-a\b/g, "").replace(/[^a-z0-9]/g, "");
  const m = /^(viii|vii|vi|v|xii|xi|ix|x)([a-z]?)$/.exec(clean);
  return m ? `${roman[m[1]]}${m[2]}` : clean;
}
export function canonicalImportSubject(s: string): string {
  const key = normalizeImport(s);
  const alias = Object.entries(SUBJECT_ALIASES).find(([a,v]) => normalizeImport(a)===key || normalizeImport(v)===key);
  return alias?.[1] ?? applySubjectAlias(s.trim());
}
export function suggestColumns(headers: string[]): Record<ImportColumn, number> {
  const aliases: Record<ImportColumn, string[]> = { class_name:["clasa","class"],teacher_name:["profesor","cadru didactic","nume profesor","teacher"],subject:["disciplina","materia","materie","subject"],weekly_hours:["ore","ore pe saptamana","nr ore","numar ore"],is_group:["pe grupe","grupa","laborator"],link_key:["cuplaj","cod cuplaj"] };
  return Object.fromEntries(Object.entries(aliases).map(([key,values]) => [key,headers.findIndex(h => values.some(v => normalizeImport(h)===normalizeImport(v)))])) as Record<ImportColumn, number>;
}
export function workbookSheets(buffer: ArrayBuffer): Record<string, string[][]> {
  const wb = XLSX.read(buffer, { type:"array", cellDates:false });
  return Object.fromEntries(wb.SheetNames.map(name => [name,XLSX.utils.sheet_to_json<string[]>(wb.Sheets[name],{header:1,raw:false,defval:"",blankrows:false}).map(r=>r.map(String))]));
}
export function tableAllocations(table: string[][], header: number, columns: Record<ImportColumn,number>): ExtractedAllocation[] {
  if (["class_name","subject","weekly_hours"].some(k=>columns[k as ImportColumn]<0)) throw new Error("Alege coloanele pentru clasă, disciplină și ore.");
  const data = table.slice(header+1).filter(r=>r.some(v=>v.trim()));
  if (data.length>MAX_IMPORT_ROWS) throw new Error("Importă cel mult 1000 de rânduri într-o singură etapă.");
  return data.map(r=> {
    const get=(k:ImportColumn)=>r[columns[k]]?.trim()??"";
    const hours=get("weekly_hours");
    return {class_name:get("class_name"),teacher_name:get("teacher_name"),subject:get("subject"),weekly_hours:hours?Number(hours.replace(",",".")):null,
      is_group:/^(da|true|1|grupa|laborator)$/i.test(get("is_group")),link_key:get("link_key"),note:""};
  });
}
export function prepareImportRows(rows: ExtractedAllocation[], classes: {id:string;name:string}[], teachers:{id:string;name:string}[]): ImportRow[] {
  return rows.map((r,i)=> {
    const c=classes.filter(c=>classImportKey(c.name)===classImportKey(r.class_name));
    const t=teachers.filter(t=>normalizeImport(t.name)===normalizeImport(r.teacher_name));
    return {...r,subject:canonicalImportSubject(r.subject),id:`import-${i}`,included:true,classId:c.length===1?c[0].id:"",teacherId:t.length===1?t[0].id:"",reviewed:false};
  });
}
export function importRowIssues(row:ImportRow, rows:ImportRow[], knownSubjects:string[], existing:AllocationRow[], replace:boolean): string[] {
  if (!row.included) return [];
  const issues:string[]=[];
  if (!row.classId) issues.push("Alege clasa.");
  if (!row.subject.trim() || row.subject.length>200) issues.push("Completează disciplina (maximum 200 de caractere).");
  if (!Number.isInteger(row.weekly_hours) || row.weekly_hours<1 || row.weekly_hours>20) issues.push("Orele trebuie să fie un număr întreg între 1 și 20.");
  const included=rows.filter(r=>r.included);
  const same=(r:ImportRow)=>r.classId===row.classId && normalizeImport(r.subject)===normalizeImport(row.subject) && r.teacherId===row.teacherId && r.is_group===row.is_group;
  if(included.some(r=>r.id!==row.id && same(r))) issues.push("Rând duplicat în import.");
  if(!replace && existing.some(a=>a.draft_class_id===row.classId && normalizeImport(a.subject)===normalizeImport(row.subject) && (a.draft_teacher_id??"")===row.teacherId && a.is_group===row.is_group)) issues.push("Încadrarea există deja în variantă.");
  if(row.link_key.trim()) {
    const partners=included.filter(r=>r.link_key.trim()===row.link_key.trim());
    if(partners.length<2) issues.push("Codul de cuplaj trebuie să apară la cel puțin două rânduri.");
    if(partners.some(r=>r.weekly_hours!==row.weekly_hours)) issues.push("Orele cuplate trebuie să aibă același număr de ore.");
  }
  const unknown = !knownSubjects.some(s=>normalizeImport(s)===normalizeImport(row.subject));
  if(!row.reviewed && (unknown || !row.teacherId || row.note)) issues.push("Confirmă verificarea disciplinei noi, profesorului lipsă sau observației AI.");
  return issues;
}
export function importPayload(rows:ImportRow[]) {
  return rows.filter(r=>r.included).map(r=>({draft_class_id:r.classId,subject:canonicalImportSubject(r.subject),weekly_hours:r.weekly_hours,draft_teacher_id:r.teacherId||null,is_group:r.is_group,link_key:r.link_key.trim()||null}));
}
