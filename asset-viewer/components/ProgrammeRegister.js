"use client";
import {useMemo,useState} from "react";
import {buildProgrammeRegister,programmeMetrics,filterProgramme,isSummary} from "../lib/programme-register";
const delta=v=>v===null?"—":v>0?"+"+v+"d":v+"d";
export default function ProgrammeRegister({programme,onExport,exporting,shared=false,onChooseActivity}){
 const rows=useMemo(()=>buildProgrammeRegister(programme.activities),[programme]);
 const m=programmeMetrics(rows);
 const [search,setSearch]=useState(""),[kind,setKind]=useState("all"),[variance,setVariance]=useState("all"),[collapsed,setCollapsed]=useState([]),[limit,setLimit]=useState(200);
 const visible=filterProgramme(rows,{search,kind,variance,collapsed});
 const toggle=key=>setCollapsed(s=>s.includes(key)?s.filter(k=>k!==key):[...s,key]);
 const filtered=!!search.trim()||kind!=="all"||variance!=="all";
 const card=(label,count,action,active)=><button type="button" className={"managementCard"+(active?" active":"")} onClick={()=>{action();setLimit(200);}}><span>{label}</span><strong>{count}</strong></button>;
 return <section className="swFormPanel programmeRegister">
 <div className="swSectionHeader"><div><h3>Programme register · {shared?"shared snapshot":"local review"}</h3><p className="note">{rows.length} candidate schedule rows · {(programme.layouts||[]).join(", ")} · not formal programme acceptance</p></div><button className="swPrimary" disabled={exporting} onClick={onExport}>{exporting?"Creating workbook…":"Export Excel (.xlsx)"}</button></div>
 <div className="managementCards">
 {card("Activity candidates",m.activities,()=>{setKind("all");setVariance("all");setSearch("");},kind==="all"&&variance==="all")}
 {card("Milestone candidates",m.milestones,()=>{setKind("milestone");setVariance("all");setSearch("");},kind==="milestone")}
 {card("WBS summaries",m.summaries,()=>{setKind("summary");setVariance("all");setSearch("");},kind==="summary")}
 {card("Later than BL1",m.later,()=>{setKind("all");setVariance("later");setSearch("");},variance==="later")}
 {card("Earlier than BL1",m.earlier,()=>{setKind("all");setVariance("earlier");setSearch("");},variance==="earlier")}
 {card("No comparable BL1",m.noBaseline,()=>{setKind("all");setVariance("missing");setSearch("");},variance==="missing")}
 </div>
 <p className="note">Variance = current date minus matching BL1 date in calendar days, not P6 working days or critical-path delay. Blank dates stay blank. Summary hierarchy is inferred from printed indentation, not authoritative WBS codes; check against P6. Milestones are counted within activity candidates.</p>
 <div className="chips">
 <input aria-label="Search programme" placeholder="Search activity, ID, WBS…" value={search} onChange={e=>{setSearch(e.target.value);setLimit(200);}}/>
 <select aria-label="Row type" value={kind} onChange={e=>{setKind(e.target.value);setLimit(200);}}><option value="all">All row types</option><option value="activity">Activities</option><option value="milestone">Milestones</option><option value="summary">Summaries</option></select>
 <select aria-label="Baseline variance" value={variance} onChange={e=>{setVariance(e.target.value);setLimit(200);}}><option value="all">All variances</option><option value="later">Later than BL1</option><option value="earlier">Earlier than BL1 only</option><option value="missing">No comparable baseline</option></select>
 <button disabled={filtered} onClick={()=>setCollapsed(rows.filter(isSummary).map(r=>r.key))}>Collapse WBS</button><button disabled={filtered} onClick={()=>setCollapsed([])}>Expand WBS</button>
 <button onClick={()=>{setKind("all");setVariance("all");setSearch("");setLimit(200);}}>Clear filters</button>
 </div>
 {filtered&&<p className="note">Matching rows and their summary ancestors are shown; expand/collapse resumes when filters are cleared.</p>}
 <div className="assuranceTableWrap"><table className="assuranceTable"><thead><tr>{["ID","Activity / WBS","Type","Milestone","Duration","Start","Finish","BL1 Start","BL1 Finish","Start Δ","Finish Δ","Page","Review",...(onChooseActivity?["Engineering"]:[])].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
 {visible.slice(0,limit).map(r=><tr key={r.key} className={isSummary(r)?"programmeSummary":""}><td>{r.id||"—"}</td><td style={{paddingLeft:8+Math.min(r.depth,12)*12}} title={r.wbsPath}>{isSummary(r)&&<button type="button" aria-label={(collapsed.includes(r.key)?"Expand ":"Collapse ")+r.name} aria-expanded={!collapsed.includes(r.key)} disabled={filtered} onClick={()=>toggle(r.key)}>{collapsed.includes(r.key)?"▸":"▾"}</button>} {r.name}</td><td>{r.kind||"Candidate"}</td><td>{r.milestone||"—"}</td><td>{r.duration||"—"}</td><td>{r.start||"—"}</td><td>{r.finish||"—"}</td><td>{r.baselineStart||"—"}</td><td>{r.baselineFinish||"—"}</td><td className={r.startVariance>0?"programmeLater":r.startVariance<0?"programmeEarlier":""}>{delta(r.startVariance)}</td><td className={r.finishVariance>0?"programmeLater":r.finishVariance<0?"programmeEarlier":""}>{delta(r.finishVariance)}</td><td>{r.page}</td><td><details><summary>Review</summary><p>{r.review}</p><p className="note">{r.raw}</p></details></td>{onChooseActivity&&<td>{!isSummary(r)&&<button onClick={()=>onChooseActivity(r)}>Links / deliverables</button>}</td>}</tr>)}
 </tbody></table>{!visible.length&&<p className="swEmpty">No matching schedule rows. Review extraction warnings or change filters.</p>}</div>
 {visible.length>limit&&<button onClick={()=>setLimit(n=>n+200)}>Show more ({visible.length-limit} remaining)</button>}
 <p className="note">Excel contains the full register, not just filtered rows. {shared?"Immutable shared snapshot; original PDF and raw warning text are not stored.":"Nothing is saved to the shared project."}</p>
 <details><summary>Extraction warnings ({programme.warningCount??programme.warnings.length})</summary>{shared&&<p className="note">Warning count recorded at import; original warning text is not stored.</p>}{programme.warnings.slice(0,100).map((w,i)=><p key={i} className="note">Page {w.page}: {w.reason}{w.line?" · "+w.line:""}</p>)}{programme.warnings.length>100&&<p className="note">All warnings are included in Excel.</p>}</details>
 </section>;
}
