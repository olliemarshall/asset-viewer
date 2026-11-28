import {calloffExists} from "./master-assets.js";
import {validDay} from "./assurance-tracking.js";
export const meetingTypes=["IDC","IDR","Combined IDCR"];
const clip=(v,n)=>String(v??"").trim().slice(0,n);
export function buildDrawingRecord({mode,project,drawing,calloff,version,meeting,entry,reference}){
 if(!["minute","action","tq"].includes(mode)||!project?.id||!drawing?.id||!calloff?.id||!Number.isInteger(version)||version<1)throw Error("Save the call-off first.");
 const comment=clip(entry.comment,8000),owner=clip(entry.owner,200),due=entry.due_date||null;
 if(!comment)throw Error("Enter a comment.");
 if(due&&!validDay(due))throw Error("Invalid due date.");
 if(mode==="action"&&!owner)throw Error("An IDC action requires an owner.");
 const ref=clip(reference,100);if(!ref)throw Error("Enter a record reference.");
 const source={sw_drawing_id:drawing.id,sw_source_scheme_id:drawing.scheme_id,sw_drawing_ref:drawing.reference,sw_drawing_revision:drawing.revision,sw_drawing_title:drawing.title,sw_drawing_fingerprint:drawing.fingerprint,sw_calloff_id:calloff.id,sw_calloff_version:version,sw_asset_reference:clip(calloff.label,250),sw_asset_type:calloff.type,sw_source_page:1,sw_source_x:calloff.x,sw_source_y:calloff.y};
 const common={project_id:project.id,reference:ref,title:comment.slice(0,250),owner,due_date:due};
 if(mode==="tq")return {...common,kind:"tq",status:"draft",details:{...source,question:comment,word_doc_ref:source.sw_drawing_ref+" · Rev "+source.sw_drawing_revision,word_doc_title:source.sw_drawing_title}};
 const mr=clip(meeting.meetingRef,70);
 if(!meetingTypes.includes(meeting.meetingType)||!mr||!validDay(meeting.meetingDate))throw Error("Enter meeting type, reference and date.");
 const status=mode==="action"?"open":entry.status;
 if(!["open","note","deferred"].includes(status))throw Error("Invalid minute status.");
 return {...common,kind:"idc",status,details:{...source,idc_minute:true,idc_action_only:mode==="action",idc_meeting_type:meeting.meetingType,idc_meeting_ref:mr,idc_meeting_date:meeting.meetingDate,idc_drawing_ref:drawing.reference,idc_revision:drawing.revision,idc_attendees:clip(meeting.attendees,1000),idc_project_ref:project.reference,idc_sheet:"Asset "+source.sw_asset_reference.slice(0,244),idc_raised_by:clip(entry.raised,200),issue:comment,resolution:"",deliverable:[drawing.reference,drawing.revision,"Asset "+source.sw_asset_reference].join(" / "),meeting:mr+" · "+meeting.meetingDate}};
}
export function assertCurrentCalloff(snapshot,id,version){if(!snapshot||snapshot.version!==version||!calloffExists(snapshot.payload,id))throw Error("Saved call-off changed or is missing. Reopen the drawing.");}
export function hasDrawingContext(r){const d=r?.details;return !!(d&&typeof d.sw_drawing_id==="string"&&typeof d.sw_source_scheme_id==="string"&&typeof d.sw_calloff_id==="string"&&Number.isInteger(d.sw_calloff_version)&&d.sw_calloff_version>0);}
