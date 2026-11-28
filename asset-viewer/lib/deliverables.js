export const DESIGN_STAGES=["Not started","In design","Design complete"];
export const CHECK_STAGES=["Not required","Not started","In progress","Evidence recorded"];
export const DISCIPLINES=["Signalling","Track","E&P","Civils","Telecoms","Other"];
export const DELIVERABLE_FIELDS=[["revision","Deliverable revision"],["discipline","Discipline"],["scope","CR-T / baseline scope"],["design_stage","Design progress"],["idc_stage","IDC progress"],["idr_stage","IDR progress"],["idc","IDC / IDR evidence references"],["review","Review evidence"],["approval","Technical approval evidence"],["acceptance","Technical acceptance / DRN evidence reference"],["planned_submission","Planned submission"],["planned_acceptance","Planned acceptance"],["word_pm","Project Manager"],["word_contractor","Principal Contractor"],["word_cem","CEM"],["word_cre","CRE"],["word_phase","Project phase"],["word_transmittal","Document transmittal / submission number"],["word_drn","DRN number"],["word_return_required","Date return required"]];
export function appendSubmission(details,entry){
 const existing=Array.isArray(details.submissions)?details.submissions:[];
 const next={revision:String(details.revision||"").trim(),reference:String(entry.reference||"").trim(),date:String(entry.date||""),note:String(entry.note||"").trim()};
 if(!next.revision||!next.reference||!/^\d{4}-\d{2}-\d{2}$/.test(next.date)||!Number.isFinite(Date.parse(next.date))||new Date(next.date+"T00:00:00Z").toISOString().slice(0,10)!==next.date)throw Error("Record the deliverable revision, actual submission date and transmittal reference.");
 if(next.reference.length>200||next.revision.length>100||next.note.length>1000||existing.length>=50)throw Error("Submission history or field limit reached.");
 if(existing.some(e=>e.reference===next.reference&&e.revision===next.revision&&e.date===next.date))throw Error("This submission is already recorded.");
 return {...details,submissions:[...existing,next],word_transmittal:next.reference};
}
export function deliverableFlags(record,today){
 const d=record.details||{},active=!["closed","withdrawn"].includes(record.status);
 const submissions=Array.isArray(d.submissions)?d.submissions:[];
 const submitted=!!d.revision&&submissions.some(s=>s.revision===d.revision);
 return {submitted,submissionLate:active&&!submitted&&!!d.planned_submission&&d.planned_submission<today,acceptanceDue:active&&!!d.planned_acceptance&&d.planned_acceptance<today&&!d.acceptance?.trim(),missingOwner:active&&!record.owner,acceptanceRecorded:!!d.acceptance?.trim()};
}
export function drnCells(project,record){
 const d=record.details||{};
 // Exact F0044 Issue 9 blank cells only. Do not populate receiver/signature/category/closeout.
 return [[0,0,1,project.reference],[0,0,3,project.name],[0,1,1,d.word_pm],[0,1,3,d.word_contractor],[0,2,1,record.owner],[0,2,3,d.word_cem],[0,3,1,d.discipline],[0,3,3,d.word_cre],[0,4,1,record.reference],[0,4,3,d.revision],[0,5,1,record.title],[0,5,3,d.word_phase],[0,7,1,d.word_transmittal],[0,8,3,d.word_return_required],[0,9,2,d.word_drn]].map(([t,r,c,v])=>[t,r,c,typeof v==="string"?v.trim():""]).filter(x=>x[3]);
}
