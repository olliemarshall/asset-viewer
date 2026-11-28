// Review-only register. No scheduling inference, working-calendar calculations or persistence.
export function calendarVariance(current,baseline){
 const parse=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const n=Date.parse(v+"T00:00:00Z");return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:null;};
 const a=parse(current),b=parse(baseline);
 return a===null||b===null?null:(a-b)/86400000;
}
export const isSummary=r=>r.kind==="Summary / WBS";
export const isMilestone=r=>["Start milestone","Finish milestone"].includes(r.kind);
export function buildProgrammeRegister(activities){
 const stack=[],result=[];let priorPage=null,priorLayout=null;
 for(const [index,source] of activities.entries()){
  const row={...source,key:"row-"+index,index,ancestors:[],wbsPath:"",depth:0,startVariance:calendarVariance(source.start,source.baselineStart),finishVariance:calendarVariance(source.finish,source.baselineFinish)};
  const known=Number.isFinite(source.indentUnits)&&source.layout==="Primavera P6";
  if(!known||priorLayout!==null&&priorLayout!==source.layout)stack.length=0;
  // A missing page can conceal a change of hierarchy. Do not carry it across.
  if(priorPage!==null&&source.page>priorPage+1)stack.length=0;
  if(known){
   const indent=source.indentUnits;
   if(isSummary(source)){
    // Ignore slight PDF origin jitter between siblings; levels are inferred,
    // not official WBS IDs. Use source order, not alphabetical sorting.
    while(stack.length&&indent<=stack.at(-1).indent+.35)stack.pop();
   }else{
    while(stack.length&&indent<stack.at(-1).indent-.35)stack.pop();
   }
   row.ancestors=stack.map(x=>x.key);row.depth=stack.length;row.wbsPath=stack.map(x=>x.name).join(" / ");
   if(isSummary(source))stack.push({key:row.key,name:row.name,indent});
  }
  priorPage=source.page;priorLayout=source.layout??null;result.push(row);
 }
 return result;
}
export function programmeMetrics(rows){
 const leaf=rows.filter(r=>!isSummary(r)),milestones=leaf.filter(isMilestone);
 const later=r=>r.startVariance>0||r.finishVariance>0;
 return {activities:leaf.length,milestones:milestones.length,summaries:rows.length-leaf.length,later:leaf.filter(later).length,earlier:leaf.filter(r=>!later(r)&&(r.startVariance<0||r.finishVariance<0)).length,noBaseline:leaf.filter(r=>r.startVariance===null&&r.finishVariance===null).length};
}
export function filterProgramme(rows,{search="",kind="all",variance="all",collapsed=[]}={}){
 const term=search.trim().toLowerCase(),closed=new Set(collapsed);
 const matches=rows.filter(r=>(!term||[r.id,r.name,r.wbsPath,r.milestone].some(v=>String(v??"").toLowerCase().includes(term)))&&(kind==="all"||kind==="summary"&&isSummary(r)||kind==="milestone"&&isMilestone(r)||kind==="activity"&&!isSummary(r)&&!isMilestone(r))&&(variance==="all"||!isSummary(r)&&(variance==="later"&&(r.startVariance>0||r.finishVariance>0)||variance==="missing"&&r.startVariance===null&&r.finishVariance===null||variance==="earlier"&&!(r.startVariance>0||r.finishVariance>0)&&(r.startVariance<0||r.finishVariance<0))));
 const filtering=!!term||kind!=="all"||variance!=="all";
 if(!filtering)return matches.filter(r=>!r.ancestors.some(k=>closed.has(k)));
 const keys=new Set(matches.flatMap(r=>[r.key,...r.ancestors]));
 return rows.filter(r=>keys.has(r.key));
}
