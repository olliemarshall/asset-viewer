import {allRows,check} from "./master-assets.js";
export const recordKinds=["tq","rfi","variation","idc","idr","hazard","change","ecc","ecmp"];
export const relationLabels={design:"Design document",supporting_document:"Supporting document",issue:"Issue / action",evidence:"Supporting evidence"};
export async function loadRelationships(db,pid,field,id){
 if(!["deliverable_id","drawing_id","record_id"].includes(field))throw Error("Invalid relationship scope.");
 return allRows(()=>db.from("deliverable_relationships").select("*").eq("project_id",pid).eq(field,id).is("removed_at",null).order("id"));
}
export async function projectDrawingChoices(db,pid){
 const schemes=await allRows(()=>db.from("schemes").select("id,name,reference,status").eq("project_id",pid).order("id"));
 const drawings=[];
 for(let i=0;i<schemes.length;i+=40){
 const batch=schemes.slice(i,i+40);
 drawings.push(...await allRows(()=>db.from("drawings").select("id,scheme_id,title,reference,revision,upload_status,discipline").in("scheme_id",batch.map(s=>s.id)).eq("upload_status","ready").order("id")));
 }
 const map=new Map(schemes.map(s=>[s.id,s]));
 return drawings.map(d=>({...d,folder:map.get(d.scheme_id)?.name||""})).sort((a,b)=>a.reference.localeCompare(b.reference)||a.revision.localeCompare(b.revision));
}
export async function loadRelatedRecords(db,pid,ids){
 const result=[];
 for(let i=0;i<ids.length;i+=50)result.push(...check(await db.from("assurance_records").select("id,project_id,kind,reference,title,status,owner,due_date,version,details").eq("project_id",pid).in("id",ids.slice(i,i+50))));
 return result;
}
export async function addRelationship(db,pid,deliverable,target,relation,note){
 return check(await db.rpc("add_deliverable_relationship",{pid,did:deliverable.id,expected_version:deliverable.version,drawing:target.drawing||null,record:target.record||null,relationship:relation,remarks:note}));
}
export async function removeRelationship(db,pid,id){check(await db.rpc("remove_deliverable_relationship",{pid,lid:id}));}
export function relationshipState(link,deliverable,target){
 const historical=link.deliverable_revision!==String(deliverable?.details?.revision||"").trim();
 const unavailable=!deliverable||deliverable.status==="withdrawn"||!target||target.status==="withdrawn"||target.upload_status&&target.upload_status!=="ready";
 const changed=!!link.record_id&&!!target&&link.target_version!==target.version;
 const unresolved=link.relation==="issue"&&!!target&&!(["closed","withdrawn"].includes(target.status)||target.status==="note"&&target.details?.idc_minute===true);
 return {historical,unavailable:!!unavailable,changed,unresolved,attention:historical||!!unavailable||changed||unresolved};
}

export async function projectDeliveryRelationships(db,pid){
 const links=await allRows(()=>db.from("deliverable_relationships").select("*").eq("project_id",pid).is("removed_at",null).order("id"));
 const ids=[...new Set(links.map(l=>l.record_id).filter(Boolean))],drawingIds=[...new Set(links.map(l=>l.drawing_id).filter(Boolean))];
 const [records,drawings]=await Promise.all([loadRelatedRecords(db,pid,ids),(async()=>{const rows=[];for(let i=0;i<drawingIds.length;i+=50)rows.push(...check(await db.from("drawings").select("id,upload_status").in("id",drawingIds.slice(i,i+50))));return rows;})()]);
 return {links,targets:new Map([...records,...drawings].map(r=>[r.id,r]))};
}
export function deliveryRelationshipSummary(links,targets,deliverable){
 const totals={design:0,unresolved:0,changed:0,unavailable:0,historical:0};
 for(const link of links){
  if(link.deliverable_id!==deliverable?.id||link.removed_at)continue;
  const v=relationshipState(link,deliverable,targets.get(link.drawing_id||link.record_id));
  if(v.historical){totals.historical++;continue;}
  if(link.relation==="design"&&!v.unavailable)totals.design++;
  if(v.unresolved)totals.unresolved++;
  if(v.changed)totals.changed++;
  if(v.unavailable)totals.unavailable++;
 }
 return totals;
}
