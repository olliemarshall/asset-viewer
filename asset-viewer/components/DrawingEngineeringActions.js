"use client";
import {useEffect,useRef,useState} from "react";
import {assertCurrentCalloff,buildDrawingRecord,meetingTypes} from "../lib/drawing-actions";
import {check,allRows} from "../lib/master-assets";
const blank=()=>({comment:"",owner:"",raised:"",due_date:"",status:"open"});
const refFor=p=>p+"-"+crypto.randomUUID().slice(0,8);
export default function DrawingEngineeringActions({store,calloff,version,dirty,disabled,meeting,setMeeting}){
 const {db,project,drawing,canEdit}=store;
 const [rows,setRows]=useState([]),[mode,setMode]=useState(""),[entry,setEntry]=useState(blank),[reference,setReference]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[notice,setNotice]=useState(""),[error,setError]=useState("");
 const lock=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
 async function refresh(){setLoading(true);try{const data=await allRows(()=>db.from("assurance_records").select("id,kind,reference,title,status,owner,due_date,project_id,details").eq("project_id",project.id).eq("details->>sw_drawing_id",drawing.id).eq("details->>sw_calloff_id",calloff.id).order("id"));if(live.current)setRows(data);}catch(e){if(live.current)setError(e.message);}finally{if(live.current)setLoading(false);}}
 useEffect(()=>{refresh();},[drawing.id,calloff.id]);
 const allowed=canEdit&&!dirty&&version>0&&!disabled&&!busy;
 function begin(next){if(!allowed)return;if(entry.comment.trim()&&!window.confirm("Discard this unsaved record?"))return;setMode(next);setEntry(blank());setReference(next==="tq"?refFor("TQ"):"");setError("");setNotice("");}
 const put=(k,v)=>setEntry(e=>({...e,[k]:v}));
 const meet=(k,v)=>setMeeting(m=>({...m,[k]:v}));
 async function save(e){e.preventDefault();if(!allowed||lock.current||!mode)return;lock.current=true;setBusy(true);setError("");setNotice("");
 try{const snap=check(await db.from("drawing_calloff_sets").select("version,payload").eq("drawing_id",drawing.id).maybeSingle());assertCurrentCalloff(snap,calloff.id,version);
 const payload=buildDrawingRecord({mode,project,drawing,calloff,version,meeting,entry,reference:mode==="tq"?reference:refFor(meeting.meetingRef.trim().slice(0,65))});
 const saved=check(await db.from("assurance_records").insert(payload).select("id,reference").single());if(live.current){setNotice(saved.reference+" saved to project register.");setEntry(blank());setMode("");await refresh();}
 }catch(e){if(live.current)setError(e.message);}finally{lock.current=false;if(live.current)setBusy(false);}}
 return <section className="drawingActions"><div className="drawingActionHeading"><strong>Engineering records</strong><button type="button" disabled={loading||busy} onClick={()=>{setError("");refresh();}}>Refresh</button></div>
 {canEdit&&<div className="drawingQuickActions"><button type="button" disabled={!allowed} onClick={()=>begin("minute")}>＋ IDC / IDR minute</button><button type="button" disabled={!allowed} onClick={()=>begin("tq")}>＋ TQ</button><button type="button" disabled={!allowed} onClick={()=>begin("action")}>＋ IDC action</button></div>}
 {canEdit&&(dirty||!version)&&<p className="note">Save call-offs to enable engineering records.</p>}
 {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="note" role="status">{notice}</p>}
 {mode&&<form className="drawingActionForm" onSubmit={save}><fieldset disabled={!allowed}>
 <div className="drawingActionHeading"><strong>{mode==="tq"?"Draft TQ":mode==="action"?"New IDC action":"New IDC / IDR minute"}</strong><button type="button" onClick={()=>{if(!entry.comment.trim()||window.confirm("Discard unsaved record?")){setMode("");setEntry(blank());}}}>Cancel</button></div>
 <p className="note">{project.reference} · {drawing.reference} · Rev {drawing.revision} · {calloff.label}</p>
 {mode==="tq"?<label>Reference<input required maxLength={100} value={reference} onChange={e=>setReference(e.target.value)}/></label>:<>
 <div className="drawingActionFields"><label>Meeting type<select value={meeting.meetingType} onChange={e=>meet("meetingType",e.target.value)}>{meetingTypes.map(t=><option key={t}>{t}</option>)}</select></label><label>Date<input required type="date" value={meeting.meetingDate} onChange={e=>meet("meetingDate",e.target.value)}/></label></div>
 <label>Meeting reference<input required maxLength={70} value={meeting.meetingRef} onChange={e=>meet("meetingRef",e.target.value)}/></label>
 <details><summary>Meeting details</summary><label>Attendees<input maxLength={1000} value={meeting.attendees} onChange={e=>meet("attendees",e.target.value)}/></label><label>Raised by<input maxLength={200} value={entry.raised} onChange={e=>put("raised",e.target.value)}/></label></details></>}
 <label>{mode==="tq"?"Query":"Comment / action"}<textarea autoFocus required maxLength={8000} rows={3} value={entry.comment} onChange={e=>put("comment",e.target.value)}/></label>
 <label>Owner (name)<input required={mode==="action"} maxLength={200} value={entry.owner} onChange={e=>put("owner",e.target.value)}/></label>
 <div className="drawingActionFields"><label>Due date<input type="date" value={entry.due_date} onChange={e=>put("due_date",e.target.value)}/></label>{mode==="minute"&&<label>Status<select value={entry.status} onChange={e=>put("status",e.target.value)}>{["open","note","deferred"].map(t=><option key={t}>{t}</option>)}</select></label>}</div>
 <button className="swPrimary" disabled={!allowed}>{busy?"Saving…":"Save to register"}</button><p className="note">Working record. Owner is a tracker name, not an account assignment.</p>
 </fieldset></form>}
 <details><summary>Linked records ({rows.length})</summary>{loading?<p className="note">Loading…</p>:rows.length?rows.map(rec=><div className="drawingRecordRow" key={rec.id}><button type="button" disabled={disabled||busy||!store.onOpenRecord} onClick={()=>store.onOpenRecord(rec)}>{rec.reference} · {rec.status}</button><span>{rec.title}</span>{rec.details.sw_calloff_version!==version&&<small className="note">Source call-off v{rec.details.sw_calloff_version}; current v{version}</small>}</div>):<p className="note">No linked records.</p>}</details>
 </section>;
}
