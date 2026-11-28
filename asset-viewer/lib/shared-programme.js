import {allRows,check} from "./master-assets.js";
export const revisionFields="id,project_id,revision_no,reference,source_name,source_sha256,engine,warning_count,row_count,review_note,created_by,created_at";
export async function listProgrammeRevisions(db,pid){
 const [revisions,current]=await Promise.all([allRows(()=>db.from("programme_revisions").select(revisionFields).eq("project_id",pid).order("revision_no",{ascending:false})),db.from("programme_current").select("revision_id,designated_at,designated_by").eq("project_id",pid).maybeSingle()]);
 return {revisions,current:check(current)};
}
export function importRows(activities){
 if(!Array.isArray(activities)||!activities.length||activities.length>10000)throw Error("Select a programme with 1–10,000 candidate rows.");
 const fields=["id","name","kind","milestone","duration","start","finish","baselineStart","baselineFinish","page","sourceY","indentUnits","layout","startRaw","finishRaw","baselineStartRaw","baselineFinishRaw","review"];
 const rows=activities.map(a=>Object.fromEntries(fields.filter(k=>a[k]!==undefined).map(k=>[k,a[k]])));
 if(new TextEncoder().encode(JSON.stringify(rows)).length>3500000)throw Error("Programme exceeds the shared import limit; split the source.");
 return rows;
}
export async function importProgramme(db,pid,result,programme,reference,note){
 return check(await db.rpc("import_programme_revision",{pid,ref:reference,filename:result.name,sha:result.fingerprint,engine_version:"programme-register-1",warnings:programme.warnings.length,note,items:importRows(programme.activities)}));
}
export async function designateProgramme(db,pid,rid,expected){
 check(await db.rpc("designate_programme_revision",{pid,rid,expected:expected||null}));
}
export async function readProgramme(db,pid,revision){
 const rows=await allRows(()=>db.from("programme_activity_rows").select("*").eq("project_id",pid).eq("revision_id",revision.id).order("row_no"));
 if(rows.length!==revision.row_count)throw Error("Revision row count does not match; reload or check access.");
 return {layouts:[...new Set(rows.map(r=>r.layout))],warnings:[],warningCount:revision.warning_count,activities:rows.map(r=>({id:r.activity_id,name:r.name,kind:r.kind,milestone:r.milestone,duration:r.duration,start:r.start_date||"",finish:r.finish_date||"",baselineStart:r.baseline_start||"",baselineFinish:r.baseline_finish||"",page:r.page,sourceY:Number(r.source_y),indentUnits:r.indent_units===null?undefined:Number(r.indent_units),layout:r.layout,startRaw:r.start_raw,finishRaw:r.finish_raw,baselineStartRaw:r.baseline_start_raw,baselineFinishRaw:r.baseline_finish_raw,review:r.review,revisionId:r.revision_id,rowNo:r.row_no}))};
}
