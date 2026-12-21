import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { canonicalImportSubject, classImportKey, importPayload, importRowIssues, matrixAllocations, matrixLayout, prepareImportRows, suggestColumns, tableAllocations, workbookSheets, type ImportRow } from "@/lib/timetable-lab-import";

const classes=[{id:"c1",name:"IX A"},{id:"c2",name:"IX B"}];
const teachers=[{id:"t1",name:"Țena Otilia"}];
const make=(patch:Partial<ImportRow>={}):ImportRow=>({id:"1",included:true,classId:"c1",teacherId:"t1",subject:"TIC",weekly_hours:2,is_group:false,link_key:"",note:"",class_name:"IX A",teacher_name:"Țena Otilia",reviewed:false,...patch});
describe("import încadrări",()=>{
 it("citește un Excel cu foile și coloanele sale",()=>{const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([["Clasa","Profesor","Disciplina","Ore"],["IX A","Tena Otilia","Ti",2]]),"Încadrări");const sheets=workbookSheets(XLSX.write(wb,{type:"array",bookType:"xlsx"}));const rows=tableAllocations(sheets["Încadrări"],0,suggestColumns(sheets["Încadrări"][0]));expect(rows).toHaveLength(1);expect(rows[0].weekly_hours).toBe(2);expect(prepareImportRows(rows,classes,teachers)[0]).toMatchObject({classId:"c1",teacherId:"t1",subject:"TIC"});});
 it("recunoaște clase romane și numerice și nume fără diacritice",()=>{expect(classImportKey("Clasa a IX-a A")).toBe("9a");expect(classImportKey("9 A")).toBe(classImportKey("IX A"));expect(canonicalImportSubject("mate")).toBe("Matematică");});
 it("nu ghicește profesorul când numele este ambiguu",()=>{const rows=prepareImportRows([make()],classes,[...teachers,{id:"t2",name:"Tena Otilia"}]);expect(rows[0].teacherId).toBe("");});
 it("cere confirmarea unui opțional nedefinit",()=>{const row=make({subject:"Astronomie"});expect(importRowIssues(row,[row],["TIC"],[],false)).toContain("Confirmă verificarea disciplinei noi, profesorului lipsă sau observației AI.");expect(importRowIssues({...row,reviewed:true},[{...row,reviewed:true}],["TIC"],[],false)).toEqual([]);});
 it("permite profesor lipsă doar după confirmare",()=>{const row=make({teacherId:""});expect(importRowIssues(row,[row],["TIC"],[],false)).toHaveLength(1);expect(importPayload([{...row,reviewed:true}])[0].draft_teacher_id).toBeNull();});
 it("nu acceptă ore fracționare sau lipsă",()=>{for(const n of [null,0,1.5,21]){const row=make({weekly_hours:n});expect(importRowIssues(row,[row],["TIC"],[],false)).toContain("Orele trebuie să fie un număr întreg între 1 și 20.");}});
 it("nu pierde rândurile care au clasă lipsă",()=>{const row=make({classId:""});expect(importRowIssues(row,[row],["TIC"],[],false)).toContain("Alege clasa.");});
 it("cuplajele au parteneri și ore egale",()=>{const a=make({link_key:"L1"}), b=make({id:"2",classId:"c2",link_key:"L1",weekly_hours:3});expect(importRowIssues(a,[a],["TIC"],[],false)).toContain("Codul de cuplaj trebuie să apară la cel puțin două rânduri.");expect(importRowIssues(a,[a,b],["TIC"],[],false)).toContain("Orele cuplate trebuie să aibă același număr de ore.");expect(importRowIssues(a,[a,{...b,weekly_hours:2}],["TIC"],[],false)).toEqual([]);});
 it("exclude rândurile nebifate și semnalează duplicatele",()=>{const a=make(),b=make({id:"2"});expect(importRowIssues(a,[a,b],["TIC"],[],false)).toContain("Rând duplicat în import.");expect(importPayload([a,{...b,included:false}])).toHaveLength(1);});
 it("nu trunchiază tabele peste 1000 de rânduri",()=>{expect(()=>tableAllocations([["Clasa","Disciplina","Ore"],...Array(1001).fill(["IX A","TIC","2"])],0,suggestColumns(["Clasa","Disciplina","Ore"]))).toThrow("1000");});
 it("nu confundă secțiunea A cu terminația ordinală",()=>{expect(classImportKey("IX-A")).toBe("9a");expect(classImportKey("9-A")).toBe("9a");});
 it("dezvoltă matricea cu clase pe coloane și păstrează T/L/O separat",()=>{
   const table=[["Încadrare"],["Nr ore","Nume","","IX",""],["","","","A","B"],["","","","I","I"],["8","Profesor Test","Tic","1","1"],["","","T","2",""],["","","L","2","2"],["","","O","1",""]];
   expect(matrixLayout(table)?.classes).toEqual([{column:3,name:"IX A"},{column:4,name:"IX B"}]);
   const result=matrixAllocations(table);expect(result.rows).toHaveLength(6);
   expect(result.rows.filter(r=>r.is_group)).toHaveLength(2);
   expect(result.rows.find(r=>r.subject==="Opțional de definit")?.weekly_hours).toBe(1);
   expect(result.rows.every(r=>r.teacher_name==="Profesor Test")).toBe(true);
   expect(result.warnings.join(" ")).toContain("9 ore, dar prima coloană declară 8");
 });
 it("un opțional necunoscut trebuie denumit, nu doar bifat",()=>{const row=make({subject:"Opțional de definit",reviewed:true});expect(importRowIssues(row,[row],[],[],false)).toContain("Completează denumirea reală a opționalului.");});
});