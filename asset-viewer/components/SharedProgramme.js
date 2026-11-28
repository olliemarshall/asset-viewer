"use client";
import {useEffect,useState} from "react";
import ProgrammeRegister from "./ProgrammeRegister";
import PrivateIntelligence from "./PrivateIntelligence";
import {listProgrammeRevisions,readProgramme,designateProgramme,importProgramme} from "../lib/shared-programme";
import {programmeWorkbook} from "../lib/programme-xlsx";
export default function SharedProgramme({db,project,canEdit,admin}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[selected,setSelected]=useState(""),[snapshot,setSnapshot]=useState(null),[reload,setReload]=useState(0),[importing,setImporting]=useState(false),[exporting,setExporting]=useState(false);
 useEffect(()=>{let live=true;setLoading(true);setError("");listProgrammeRevisions(db,project.id).then(d=>{if(live){setData(d);setSelected(s=>d.revisions.some(r=>r.id===s)?s:d.current?.revision_id||d.revisions[0]?.id||"");}}).catch(e=>{if(live){setData(null);setError(e.message);}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[db,project.id,reload]);
 const revision=data?.revisions.find(r=>r.id===selected);
 useEffect(()=>{let live=true;setSnapshot(null);if(revision)readProgramme(db,project.id,revision).then(p=>{if(live)setSnapshot({id:revision.id,programme:p});}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[db,project.id,revision]);
 async function publish(result,programme,reference,note){const id=await importProgramme(db,project.id,result,programme,reference,note);setSelected(id);setImporting(false);setReload(n=>n+1);}
 async function designate(){if(!revision||busy||!window.confirm("Designate this reviewed snapshot as the current programme? This does not certify P6 schedule acceptance."))return;setBusy(true);setError("");try{await designateProgramme(db,project.id,revision.id,data.current?.revision_id);setReload(n=>n+1);}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function download(){if(!revision||snapshot?.id!==revision.id||exporting||!window.confirm("Export shared programme data to this device?"))return;setExporting(true);try{const bytes=await programmeWorkbook(snapshot.programme,{name:revision.source_name,fingerprint:revision.source_sha256});const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));Object.assign(document.createElement("a"),{href:url,download:"schemeworks-programme-r"+revision.revision_no+".xlsx"}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(e.message);}finally{setExporting(false);}}
 return <section className="assuranceWorkspace">
 <div className="swSectionHeader"><div><h2>Project programme</h2><p className="note">Immutable reviewed snapshots · project-wide access</p></div><div className="chips"><button disabled={loading||busy} onClick={()=>setReload(n=>n+1)}>Refresh</button>{canEdit&&data&&<button className="swPrimary" onClick={()=>setImporting(v=>!v)}>{importing?"Close import":"＋ Import revision"}</button>}</div></div>
 {error&&<p className="error" role="alert">{error}</p>}
 {loading&&<p>Loading programme history…</p>}
 {!loading&&!data&&<p className="note">Shared programme unavailable. The database migration must be installed and access granted. Local Private intelligence remains available.</p>}
 {importing&&canEdit&&data&&<PrivateIntelligence key={project.id} project={project} onPublish={publish}/>}
 {data&&<><div className="swSectionHeader"><h3>Revision history</h3><span className="note">{data.current?"Current programme designated":"No current programme designated"}</span></div>
 <div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr>{["Revision","Reference","Source","Rows","Warnings at import","Imported","Status"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data.revisions.map(r=><tr key={r.id}><td><button className={selected===r.id?"swPrimary":""} onClick={()=>{setSelected(r.id);setError("");}}>R{r.revision_no}</button></td><td>{r.reference}</td><td>{r.source_name}</td><td>{r.row_count}</td><td>{r.warning_count}</td><td>{new Date(r.created_at).toLocaleString()}</td><td>{data.current?.revision_id===r.id?"Current":"Historical / not designated"}</td></tr>)}</tbody></table>{!data.revisions.length&&<p className="swEmpty">No shared programme revisions yet.</p>}</div>
 {revision&&<div className="swFormPanel"><div className="swSectionHeader"><div><h3>R{revision.revision_no} · {revision.reference}</h3><p className="note">{revision.review_note}</p></div>{admin&&canEdit&&data.current?.revision_id!==revision.id&&<button disabled={busy||snapshot?.id!==revision.id} className="swPrimary" onClick={designate}>Designate current</button>}</div><p className="note" style={{overflowWrap:"anywhere"}}>Source SHA-256 (client-calculated): {revision.source_sha256}</p><p className="note">Imported by {revision.created_by} · {revision.warning_count} warnings reported at extraction. Warning text and original PDF are not stored. Current designation is not formal programme acceptance.</p></div>}
 {snapshot?.id===revision?.id&&snapshot&&<ProgrammeRegister key={snapshot.id} programme={snapshot.programme} onExport={download} exporting={exporting} shared/>}
 </>}
 </section>;
}
