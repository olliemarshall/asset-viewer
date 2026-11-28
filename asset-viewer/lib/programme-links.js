import {allRows,check} from "./master-assets.js";
import {calendarVariance} from "./programme-register.js";
import {validDay} from "./assurance-tracking.js";
export const linksForProject=(db,pid)=>allRows(()=>db.from("programme_deliverable_links").select("*").eq("project_id",pid).is("removed_at",null).order("id"));
export const deliverablesForProject=(db,pid)=>allRows(()=>db.from("assurance_records").select("id,project_id,reference,title,status,owner,due_date,details,version,kind").eq("project_id",pid).eq("kind","deliverable").order("id"));
export const linkedSourceRows=(db,pid,revision)=>allRows(()=>db.from("programme_activity_rows").select("revision_id,row_no,activity_id,name,kind,start_date,finish_date").eq("project_id",pid).eq("revision_id",revision).order("row_no"));
export async function linkDeliverable(db,pid,row,options){
 return check(await db.rpc("link_programme_deliverable",{pid,rid:row.revisionId,source_row:row.rowNo,did:options.deliverableId||null,link_purpose:options.purpose,basis:options.basis,new_reference:options.reference||null,new_title:options.title||null,copy_date:!!options.copyDate}));
}
export async function unlinkDeliverable(db,pid,id){check(await db.rpc("remove_programme_deliverable_link",{pid,lid:id}));}
export const targetDate=(link,row)=>link.date_basis==="start"?row?.start||row?.start_date||"":row?.finish||row?.finish_date||"";
const has=v=>typeof v==="string"&&!!v.trim();
export function readiness(link,row,record,currentId,today){
 const d=record?.details||{},target=targetDate(link,row),planned=link.purpose==="acceptance"?d.planned_acceptance:d.planned_submission;
 const indicators=[
  ["Deliverable revision recorded",has(d.revision)],
  ["Responsible person recorded",has(record?.owner)],
  ["Design progress recorded complete",d.design_stage==="Design complete"],
  ["IDC requirement recorded",d.idc_stage==="Not required"||d.idc_stage==="Evidence recorded"&&has(d.idc)],
  ["IDR requirement recorded",d.idr_stage==="Not required"||d.idr_stage==="Evidence recorded"&&has(d.idc)]
 ];
 if(link.purpose==="acceptance")indicators.push(["Submission recorded for current deliverable revision",has(d.revision)&&Array.isArray(d.submissions)&&d.submissions.some(s=>s.revision===d.revision&&has(s.reference)&&validDay(s.date))],["Acceptance evidence reference recorded",has(d.acceptance)]);
 const stale=link.revision_id!==currentId;
 const mismatch=calendarVariance(planned,target);
 const missing=indicators.filter(([,ok])=>!ok).map(([label])=>label);
 const unavailable=!record||record.status==="withdrawn"||!row;
 const due=validDay(target)&&target<=today;
 return {target,planned:validDay(planned)?planned:"",mismatch,stale,missing,unavailable,due,indicators,attention:unavailable||stale||missing.length>0||mismatch!==0};
}
