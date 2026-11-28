"use client";
import {useEffect,useState} from "react";
import {DESIGN_STAGES,CHECK_STAGES,DISCIPLINES,appendSubmission} from "../lib/deliverables";
export default function DeliverableForm({db,project,draft,setDraft,disabled}){
 const [team,setTeam]=useState([]),[rosterError,setRosterError]=useState(""),[entry,setEntry]=useState({reference:"",date:"",note:""}),[error,setError]=useState("");
 const d=draft.details||{};
 useEffect(()=>{let live=true;db.from("project_engineers").select("user_id,display_name,designation,active").eq("project_id",project.id).order("display_name").then(r=>{if(live){if(r.error)setRosterError(r.error.message);else setTeam((r.data||[]).filter(t=>t.active&&t.designation!=="Project Management"));}});return()=>{live=false;};},[db,project.id]);
 const update=(k,v)=>setDraft(x=>({...x,details:{...x.details,[k]:v}}));
 const top=(k,v)=>setDraft(x=>({...x,[k]:v}));
 const owner=team.find(t=>t.user_id===d.owner_account);
 const field=(k,label,type="text",max=200)=><label key={k}>{label}<input type={type} maxLength={max} disabled={disabled} value={d[k]||""} onChange={e=>update(k,e.target.value)}/></label>;
 const select=(k,label,options)=><label key={k}>{label}<select value={d[k]||""} disabled={disabled} onChange={e=>update(k,e.target.value)}><option value="">Not recorded</option>{d[k]&&!options.includes(d[k])&&<option value={d[k]}>{d[k]}</option>}{options.map(v=><option key={v}>{v}</option>)}</select></label>;
 const evidence=(k,label)=><label key={k}>{label}<textarea rows={2} maxLength={4000} disabled={disabled} value={d[k]||""} onChange={e=>update(k,e.target.value)}/></label>;
 function add(){setError("");try{const next=appendSubmission(d,entry);setDraft(x=>({...x,details:next}));setEntry({reference:"",date:"",note:""});}catch(e){setError(e.message);}}
 return <><h3>Deliverable identification</h3><div className="swFormGrid">
 <label>Document / deliverable number<input required maxLength={100} disabled={disabled} value={draft.reference} onChange={e=>top("reference",e.target.value)}/></label><label>Title<input required maxLength={250} disabled={disabled} value={draft.title} onChange={e=>top("title",e.target.value)}/></label>
 {field("revision","Deliverable revision","text",100)}{select("discipline","Submission discipline",DISCIPLINES)}
 <label>Named project engineer<select disabled={disabled||!!rosterError} value={d.owner_account||""} onChange={e=>{const t=team.find(t=>t.user_id===e.target.value);setDraft(x=>({...x,owner:t?.display_name||"",details:{...x.details,owner_account:t?.user_id||""}}));}}><option value="">Not linked to an account</option>{d.owner_account&&!owner&&<option value={d.owner_account}>Previously selected · unavailable</option>}{team.map(t=><option key={t.user_id} value={t.user_id}>{t.display_name} · {t.designation}</option>)}</select></label>
 <label>Responsible person (recorded)<input disabled={disabled||!!d.owner_account} maxLength={200} value={draft.owner||""} onChange={e=>top("owner",e.target.value)}/></label>
 {field("planned_submission","Planned submission","date")}{field("planned_acceptance","Planned acceptance","date")}
 <label>Tracker action due<input type="date" disabled={disabled} value={draft.due_date||""} onChange={e=>top("due_date",e.target.value)}/></label><label>Record status<select disabled={disabled} value={draft.status} onChange={e=>top("status",e.target.value)}>{["draft","open","in_review","closed","withdrawn"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}</select></label>
 </div>{rosterError&&<p className="error">Roster unavailable: {rosterError}</p>}
 <p className="note">A named owner is a tracker reference, not an appointment, workflow assignment or approval. Check eligibility and competence separately.</p>
 <h3>Design and assurance progress</h3><div className="swFormGrid">{select("design_stage","Design progress",DESIGN_STAGES)}{select("idc_stage","IDC progress",CHECK_STAGES)}{select("idr_stage","IDR progress",CHECK_STAGES)}</div>
 {evidence("scope","CR-T / baseline scope")}{evidence("idc","IDC / IDR evidence references")}{evidence("review","Review evidence")}{evidence("approval","Technical approval evidence")}{evidence("acceptance","Technical acceptance / DRN evidence reference")}
 <h3>Submission history</h3><p className="note">Add actual submissions for the stated deliverable revision. Entries are saved together with the record and tracked by the existing record version and audit trail; this is not an immutable submission ledger.</p>
 <div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr><th>Revision</th><th>Transmittal</th><th>Actual submission</th><th>Note</th></tr></thead><tbody>{(Array.isArray(d.submissions)?d.submissions:[]).map((s,i)=><tr key={i}><td>{s.revision}</td><td>{s.reference}</td><td>{s.date}</td><td>{s.note}</td></tr>)}</tbody></table></div>
 <div className="swFormGrid"><label>Actual transmittal reference<input maxLength={200} disabled={disabled} value={entry.reference} onChange={e=>setEntry(x=>({...x,reference:e.target.value}))}/></label><label>Actual submission date<input type="date" disabled={disabled} value={entry.date} onChange={e=>setEntry(x=>({...x,date:e.target.value}))}/></label><label>Submission note<input maxLength={1000} disabled={disabled} value={entry.note} onChange={e=>setEntry(x=>({...x,note:e.target.value}))}/></label></div><button type="button" disabled={disabled} onClick={add}>Add submission to draft</button>{error&&<p className="error">{error}</p>}
 <h3>DRN preparation fields</h3><div className="swFormGrid">{[["word_pm","Project Manager"],["word_contractor","Principal Contractor"],["word_cem","CEM name"],["word_cre","CRE name"],["word_phase","Project phase"],["word_transmittal","Submission / transmittal number"],["word_drn","DRN number"],["word_return_required","Date return required"]].map(([k,l])=>field(k,l,k==="word_return_required"?"date":"text"))}</div>
 <p className="note">Only enter verified source facts. A DRN draft is not formal acceptance and no category, reviewer decision or signature will be generated.</p>
 </>;
}
