"use client";
import {useEffect,useRef,useState} from "react";
import {loadPdfDocument} from "../lib/pdf-engine";
import {CAPABILITIES,ENGINE_VERSION,validateLocalFile,extractEvidence,evidenceCsv,checkAbort} from "../lib/private-intelligence";
export default function PrivateIntelligence({project}){
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[error,setError]=useState("");
 const current=useRef(null);
 useEffect(()=>()=>{current.current?.abort();current.current=null;},[]);
 async function inspect(file){
  if(!file||current.current)return;
  setError("");setResult(null);setBusy(true);setProgress("Opening local PDF…");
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
    if(current.current===controller)setResult({name:file.name,fingerprint,rows});
   }finally{controller.signal.removeEventListener("abort",abort);}
  }catch(e){if(current.current===controller)setError(controller.signal.aborted?"Processing cancelled.":e.message);}
  finally{if(session)await session.close();if(current.current===controller){current.current=null;setBusy(false);setProgress("");}}
 }
 function clear(){current.current?.abort();setResult(null);setError("");}
 function download(){if(!result||!window.confirm("Export extracted document text to this device? The downloaded file may contain confidential information."))return;
  const url=URL.createObjectURL(new Blob([evidenceCsv(result.rows,result)],{type:"text/csv;charset=utf-8"}));
  Object.assign(document.createElement("a"),{href:url,download:"schemeworks-pdf-evidence.csv"}).click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="assuranceWorkspace">
 <div className="swSectionHeader"><div><h2>Private intelligence</h2><p className="note">{project.name} · {ENGINE_VERSION}</p></div><span className="swStatus active">Browser processing</span></div>
 <div className="workspaceNotice"><strong>Development environment — test documents only</strong><p>This workbench processes selected local PDFs in your browser. It does not send the selected PDF or extracted text to an AI provider, save it to a project register or use it for model training. Existing shared workspace storage and hosting are separate. This is not an enterprise security certification.</p></div>
 <div className="managementCards">{Object.entries(CAPABILITIES).map(([id,c])=><div key={id} className="managementCard"><span>{c.label}</span><strong style={{fontSize:"1rem"}}>{c.enabled?"Local processing":id==="remote_ai"?"Blocked":"Not available"}</strong></div>)}</div>
 <section className="swFormPanel"><div className="swSectionHeader"><h3>Local PDF evidence extractor</h3><button disabled={busy||!result} onClick={clear}>Clear session</button></div>
 <p className="note">Select a permitted test PDF (25 MiB, 100 pages maximum). Extracted text stays in this panel's memory until cleared or you leave the page. No OCR, programme table interpretation or AI classification yet. Browser extensions, downloaded exports and device security remain outside this control.</p>
 <label className="field">Select PDF<input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value="";inspect(file);}}/></label>
 {busy&&<div className="chips"><span role="status">{progress}</span><button onClick={clear}>Cancel</button></div>}
 {error&&<p className="error" role="alert">{error}</p>}
 {result&&<><div className="swSectionHeader"><div><strong>{result.name}</strong><p className="note">{result.rows.length} pages · {result.rows.filter(r=>r.text).length} with text</p></div><button className="swPrimary" onClick={download}>Export evidence CSV</button></div><p className="note" style={{overflowWrap:"anywhere"}}>SHA-256: {result.fingerprint}</p><div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr><th>Page</th><th>Review status</th><th>Extracted text</th></tr></thead><tbody>{result.rows.map(r=><tr key={r.page}><td>{r.page}</td><td>{r.status}</td><td><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",maxHeight:"12rem",overflow:"auto"}}>{r.text.slice(0,4000)}{r.text.length>4000?"\n[Preview limited; CSV includes full extracted text]":""}</pre></td></tr>)}</tbody></table></div></>}
 </section>
 <section className="swFormPanel"><h3>Processing boundaries</h3><p>External AI adapters are not installed or configurable. Future integrations must enforce organisation-scoped policy on the server, approved processing locations, no cross-client retrieval or training, documented retention and audit events before receiving confidential documents.</p><p className="note">Do not upload production client information until the deployment, supplier terms, access controls and independent security testing are approved.</p></section>
 </section>;
}
