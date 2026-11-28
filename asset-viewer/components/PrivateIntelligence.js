"use client";
import {useEffect,useRef,useState} from "react";
import {loadPdfDocument} from "../lib/pdf-engine";
import {parseProgrammePages,groupLines} from "../lib/programme-extract";
import {programmeWorkbook} from "../lib/programme-xlsx";
import ProgrammeRegister from "./ProgrammeRegister";
import {CAPABILITIES,ENGINE_VERSION,validateLocalFile,extractEvidence,evidenceCsv,checkAbort,requireLocalCapability} from "../lib/private-intelligence";
export default function PrivateIntelligence({project,onPublish}){
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState("");
 const current=useRef(null);
 const [reference,setReference]=useState(""),[reviewNote,setReviewNote]=useState(""),[attested,setAttested]=useState(false),[publishing,setPublishing]=useState(false);
 const [exporting,setExporting]=useState(false),[programme,setProgramme]=useState(null);
 const [calibration,setCalibration]=useState(null),[pageChoice,setPageChoice]=useState(1),[headerChoice,setHeaderChoice]=useState(""),[fieldChoice,setFieldChoice]=useState({});
 const lines=result?groupLines(result.rows.find(r=>r.page===pageChoice)?.items||[]):[];
 const headerLine=headerChoice!==""?lines[Number(headerChoice)]:null;
 useEffect(()=>()=>{current.current?.abort();current.current=null;},[]);
 async function inspect(file){
  if(!file||current.current)return;
  setError("");setResult(null);setProgramme(null);setReference("");setReviewNote("");setAttested(false);setCalibration(null);setPageChoice(1);setHeaderChoice("");setFieldChoice({});setBusy(true);setProgress("Opening local PDF…");
  const controller=new AbortController();current.current=controller;let session;
  try{
   validateLocalFile(file);const bytes=await file.arrayBuffer();checkAbort(controller.signal);
   const fingerprint=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
   checkAbort(controller.signal);
   session=await loadPdfDocument(bytes);checkAbort(controller.signal);
   const abort=()=>{session.close();};
   controller.signal.addEventListener("abort",abort,{once:true});
   try{
    const rows=await extractEvidence(session.pdf,{signal:controller.signal,onProgress:(page,total)=>{if(current.current===controller&&!controller.signal.aborted)setProgress("Reading page "+page+" of "+total);}});
    checkAbort(controller.signal);
    if(current.current===controller){setResult({name:file.name,fingerprint,rows});try{requireLocalCapability("programme");setProgramme(parseProgrammePages(rows));}catch(e){setError(e.message);}}
   }finally{controller.signal.removeEventListener("abort",abort);}
  }catch(e){if(current.current===controller)setError(controller.signal.aborted?"Processing cancelled.":e.message);}
  finally{if(session)await session.close();if(current.current===controller){current.current=null;setBusy(false);setProgress("");}}
 }
 function clear(){current.current?.abort();setResult(null);setProgramme(null);setCalibration(null);setHeaderChoice("");setFieldChoice({});setError("");}
 function analyse(custom=null){setAttested(false);if(!result)return;setError("");try{requireLocalCapability("programme");setProgramme(parseProgrammePages(result.rows,{calibration:custom}));setCalibration(custom);}catch(e){setError(e.message);}}
 async function publish(){if(!onPublish||!result||!programme?.activities.length||!attested||!reference.trim()||!reviewNote.trim()||publishing)return;if(!window.confirm("Share extracted programme fields with authorised project members? The PDF and raw evidence are not uploaded. This creates an immutable revision, not formal programme acceptance."))return;setPublishing(true);setError("");try{await onPublish(result,programme,reference.trim(),reviewNote.trim());}catch(e){setError(e.message);}finally{setPublishing(false);}}
 async function exportProgramme(){if(!result||!programme||exporting||!window.confirm("Export unverified programme candidates to this device? The workbook may contain confidential information."))return;setExporting(true);setError("");try{const bytes=await programmeWorkbook(programme,result);const url=URL.createObjectURL(new Blob([bytes],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));Object.assign(document.createElement("a"),{href:url,download:"schemeworks-programme-review.xlsx"}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(e.message);}finally{setExporting(false);}}
 function download(){if(!result||!window.confirm("Export extracted document text to this device? The downloaded file may contain confidential information."))return;
  const url=URL.createObjectURL(new Blob([evidenceCsv(result.rows,result)],{type:"text/csv;charset=utf-8"}));
  Object.assign(document.createElement("a"),{href:url,download:"schemeworks-pdf-evidence.csv"}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="assuranceWorkspace">
 <div className="swSectionHeader"><div><h2>Private intelligence</h2><p className="note">{project.name} · {ENGINE_VERSION}</p></div><span className="swStatus active">Browser processing</span></div>
 <div className="workspaceNotice"><strong>Development environment — test documents only</strong><p>This workbench processes selected local PDFs in your browser. It does not send the selected PDF or extracted text to an AI provider or use it for model training. Structured programme fields are shared only when you explicitly import a reviewed revision through Project programme. Existing shared workspace storage and hosting are separate. This is not an enterprise security certification.</p></div>
 <div className="managementCards">{Object.entries(CAPABILITIES).map(([id,c])=><div key={id} className="managementCard"><span>{c.label}</span><strong style={{fontSize:"1rem"}}>{c.enabled?"Local processing":id==="remote_ai"?"Blocked":"Not available"}</strong></div>)}</div>
 <section className="swFormPanel"><div className="swSectionHeader"><h3>Programme PDF to Excel</h3><button disabled={busy||exporting||publishing||!result} onClick={clear}>Clear session</button></div>
 <p className="note">Select a permitted test PDF (25 MiB, 100 pages maximum). Extracted text stays in this panel's memory until cleared or you leave the page. Programme extraction supports recognised text-layer table headers; no OCR or AI classification. Browser extensions, downloaded exports and device security remain outside this control.</p>
 <label className="field">Select PDF<input type="file" accept=".pdf,application/pdf" disabled={busy||exporting||publishing} onChange={e=>{const file=e.target.files?.[0];e.target.value="";inspect(file);}}/></label>
 {busy&&<div className="chips"><span role="status">{progress}</span><button onClick={clear}>Cancel</button></div>}
 {error&&<p className="error" role="alert">{error}</p>}
 {result&&<><div className="swSectionHeader"><div><strong>{result.name}</strong><p className="note">{result.rows.length} pages · {result.rows.filter(r=>r.text).length} with text</p></div><div className="chips"><button disabled={exporting||publishing} onClick={()=>analyse(null)}>Re-run automatic extraction</button></div></div><details><summary>Raw PDF evidence (diagnostics only)</summary><p className="note" style={{overflowWrap:"anywhere"}}>SHA-256: {result.fingerprint}</p><button onClick={download}>Export evidence CSV</button><div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr><th>Page</th><th>Review status</th><th>Extracted text</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.page}><td>{r.page}</td><td>{r.status}</td><td><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:"12rem",overflow:"auto"}}>{r.text.slice(0,4000)}{r.text.length>4000?"\n[Preview limited; CSV includes full extracted text]":""}</pre></td></tr>)}</tbody></table></div></details></>}
 </section>
 {result&&<details className="swFormPanel"><summary>Adjust column mapping (if activities are missing or combined)</summary><p className="note">Choose the page and the row containing column headings. Assign actual text positions to fields. This mapping applies only to that page; other pages use automatic detection. If the source has flattened several rows into one text item, mapping cannot recover the missing geometry.</p><div className="swFormGrid"><label>Page<select value={pageChoice} onChange={e=>{setPageChoice(Number(e.target.value));setHeaderChoice("");setFieldChoice({});}}>{result.rows.map(r=><option key={r.page} value={r.page}>{r.page}</option>)}</select></label><label>Header row<select value={headerChoice} onChange={e=>{setHeaderChoice(e.target.value);setFieldChoice({});}}><option value="">Choose row</option>{lines.slice(0,200).map((line,i)=><option key={i} value={i}>{i+1} · {line.cells.map(c=>c.text).join(" | ").slice(0,220)}</option>)}</select></label></div>{headerLine&&<><div className="swFormGrid">{[["id","Activity ID"],["name","Activity name *"],["duration","Duration"],["start","Start *"],["finish","Finish *"],["ignore","Ignore columns from (optional right boundary)"]].map(([k,label])=><label key={k}>{label}<select value={fieldChoice[k]??""} onChange={e=>setFieldChoice(f=>({...f,[k]:e.target.value}))}><option value="">Not selected</option>{headerLine.cells.map((c,i)=><option key={i} value={i}>{c.text.slice(0,100)} · x {Math.round(c.x)}</option>)}</select></label>)}</div><button className="swPrimary" disabled={exporting} onClick={()=>analyse({page:pageChoice,headerIndex:Number(headerChoice),fields:fieldChoice})}>Apply page mapping</button></>}{calibration&&<p className="note">Custom mapping applied to page {calibration.page}.</p>}</details>}
 {programme&&<ProgrammeRegister key={result?.fingerprint+":"+JSON.stringify(calibration)} programme={programme} onExport={exportProgramme} exporting={exporting||publishing}/>}
 {onPublish&&programme?.activities.length>0&&<section className="swFormPanel"><h3>Import reviewed snapshot into project</h3><p className="note">Check every candidate and warning against the original PDF before importing. If corrections are required, stop and use a corrected source or column mapping. Only structured fields and warning count are shared; the original PDF and raw evidence stay local.</p><label className="field">Programme reference / revision<input value={reference} maxLength={120} disabled={publishing} onChange={e=>{setReference(e.target.value);setAttested(false);}}/></label><label className="field">Review note (include how warnings were resolved)<textarea value={reviewNote} maxLength={2000} disabled={publishing} onChange={e=>{setReviewNote(e.target.value);setAttested(false);}}/></label><label><input type="checkbox" checked={attested} disabled={publishing} onChange={e=>setAttested(e.target.checked)}/> I have reviewed the extraction against the original and am authorised to share these fields with project members.</label><div><button className="swPrimary" disabled={publishing||exporting||!attested||!reference.trim()||!reviewNote.trim()} onClick={publish}>{publishing?"Importing…":"Import immutable revision"}</button></div></section>}
 <section className="swFormPanel"><h3>Processing boundaries</h3><p>External AI adapters are not installed or configurable. Future integrations must enforce organisation-scoped policy on the server, approved processing locations, no cross-client retrieval or training, documented retention and audit events before receiving confidential documents.</p><p className="note">Do not upload production client information until the deployment, supplier terms, access controls and independent security testing are approved.</p></section>
 </section>;
}
