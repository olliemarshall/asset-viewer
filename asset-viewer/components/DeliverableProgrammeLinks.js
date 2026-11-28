"use client";
import {useEffect,useState} from "react";
import {linksForProject,linkedSourceRows,readiness} from "../lib/programme-links";
import {listProgrammeRevisions} from "../lib/shared-programme";
import {localDay} from "../lib/assurance-tracking";
export default function DeliverableProgrammeLinks({db,project,record}){
 const [data,setData]=useState(null),[error,setError]=useState("");
 useEffect(()=>{let live=true;setData(null);setError("");(async()=>{
  const [all,history]=await Promise.all([linksForProject(db,project.id),listProgrammeRevisions(db,project.id)]);
  const links=all.filter(l=>l.deliverable_id===record.id),rows=[];
  for(const id of [...new Set(links.map(l=>l.revision_id))]){if(!live)return;rows.push(...await linkedSourceRows(db,project.id,id));}
  if(live)setData({links,rows,history});
 })().catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[db,project.id,record.id,record.version]);
 return <section className="swFormPanel"><h3>Linked programme activities</h3><p className="note">Create, review or remove links from the project Programme tab. Historical links must be manually reconciled after a programme revision change.</p>{error&&<p className="error">{error}</p>}{!data&&!error&&<p>Loading programme links…</p>}{data&&<><div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr>{["Revision","Activity","Purpose","Programme date","Planned date","Evidence indicators"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data.links.map(l=>{const row=data.rows.find(r=>r.revision_id===l.revision_id&&r.row_no===l.row_no),rev=data.history.revisions.find(r=>r.id===l.revision_id),v=readiness(l,row,record,data.history.current?.revision_id,localDay());return <tr key={l.id}><td>R{rev?.revision_no||"—"}{v.stale?" · Historical":" · Current"}</td><td>{row?.activity_id||"—"} · {row?.name||"Unavailable"}</td><td>{l.purpose} / {l.date_basis}</td><td>{v.target||"—"}</td><td>{v.planned||"—"}</td><td>{v.missing.join("; ")||"Listed indicators recorded"}</td></tr>;})}</tbody></table>{!data.links.length&&<p className="swEmpty">No active programme links.</p>}</div><p className="note">Dates and recorded evidence are advisory indicators, not verified approvals.</p></>}</section>;
}
