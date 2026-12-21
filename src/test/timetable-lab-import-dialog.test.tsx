import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import AllocationImportDialog from "@/components/timetable-lab/AllocationImportDialog";
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc:mocks.rpc}}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
function open(){render(<QueryClientProvider client={new QueryClient({defaultOptions:{mutations:{retry:false}}})}><AllocationImportDialog draftId="draft" classes={[{id:"c",class_id:"live-c",name:"IX A",grade:9,section:"A"}]} teachers={[]} allocations={[]} onClose={vi.fn()} onChanged={vi.fn()}/></QueryClientProvider>);}
function file(sheets:Record<string,string[][]>){const wb=XLSX.utils.book_new();for(const [name,rows] of Object.entries(sheets))XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet(rows),name);const buffer=XLSX.write(wb,{type:"array",bookType:"xlsx"});const f=new File([buffer],"sample.xlsx");Object.defineProperty(f,"arrayBuffer",{value:async()=>buffer});return f;}
const upload=(f:File)=>fireEvent.change(screen.getByLabelText("Fișier Excel sau fotografii (maximum 10 MB în total)"),{target:{files:[f]}});
describe("dialog import încadrări",()=>{
 it("păstrează alegerea foii atunci când prima foaie este goală",async()=>{open();upload(file({Goala:[],Date:[["Clasa","Disciplina","Ore"],["IX A","TIC","2"]]}));await screen.findByText("Foaia este goală. Alege altă foaie.");expect(screen.getByRole("combobox",{name:"Foaia"})).toBeEnabled();expect(screen.getByRole("button",{name:"Citește coloanele alese"})).toBeDisabled();expect(mocks.rpc).not.toHaveBeenCalled();});
 it("cere verificarea profesorului lipsă înainte de import",async()=>{open();upload(file({Date:[["Clasa","Disciplina","Ore"],["IX A","TIC","2"]]}));await screen.findByText("Primul rând de date: IX A · TIC · 2");fireEvent.click(screen.getByRole("button",{name:"Citește coloanele alese"}));await screen.findByTestId("import-allocation-row");expect(screen.getByRole("button",{name:"Importă 1 încadrări"})).toBeDisabled();fireEvent.click(screen.getByLabelText("Am verificat disciplina, profesorul și observația acestui rând"));expect(screen.getByRole("button",{name:"Importă 1 încadrări"})).toBeEnabled();expect(mocks.rpc).not.toHaveBeenCalled();});
});
