import {parseP6Page} from "./primavera-p6.js";
// Conservative parser for horizontal, text-layer programme tables. No inferred dates.
const aliases={id:/^(activity id|task id|id|activity code)$/i,name:/^(activity name|task name|activity description|description|activity|task)$/i,start:/^(start|start date|planned start|baseline start)$/i,finish:/^(finish|finish date|end date|planned finish|baseline finish)$/i,duration:/^(original duration|remaining duration|duration)$/i};
const ignoredHeaders=/^(total float|free float|float|% complete|percent complete|activity % complete|physical % complete|predecessors?|successors?|resource names?|resources?|calendar|wbs|wbs code|status|activity status|actual start|actual finish|remaining duration|baseline duration|constraint|notes|remarks|responsible manager)$/i;
export const programmeFields=["id","name","duration","start","finish"];
const months=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
export function parseDate(raw,{shortYear=false}={}){
 const s=String(raw||"").trim().replace(/\s+A$/i,"").replace(/\*$/,"").trim();let y,m,d;
 let a=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(a){[,y,m,d]=a.map(Number);}
 else if((a=s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[\s/-](\d{2}|\d{4})$/))){d=Number(a[1]);m=months.indexOf(a[2].toLowerCase())+1;y=Number(a[3]);if(a[3].length===2){if(!shortYear)return null;y+=2000;}}
 else if((a=s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/))){d=Number(a[1]);m=Number(a[2]);y=Number(a[3]);}
 else return null;
 if(y<1900||y>2200||m<1||m>12||d<1||d>31)return null;
 const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.toISOString().slice(0,10):null;
}
export function groupLines(items){
 const sorted=items.filter(i=>typeof i.text==="string"&&i.text.trim()&&Number.isFinite(i.x)&&Number.isFinite(i.y)).slice().sort((a,b)=>a.y-b.y||a.x-b.x);
 const rows=[];for(const i of sorted){const last=rows.at(-1);if(last&&Math.abs(i.y-last.y)<=Math.max(.65,Math.min(1.6,(i.height||8)*.18)))last.cells.push(i);else rows.push({y:i.y,cells:[i]});}
 return rows.map(r=>({...r,cells:r.cells.sort((a,b)=>a.x-b.x).filter((c,i,all)=>!i||Math.abs(c.x-all[i-1].x)>.3||c.text!==all[i-1].text)}));
}
function header(line){
 const hits=[];const cells=line.cells;
 for(let i=0;i<cells.length;i++){
  for(let n=Math.min(3,cells.length-i);n>=1;n--){
   const group=cells.slice(i,i+n);
   if(group.slice(1).some((c,j)=>c.x-(group[j].x+(group[j].width||0))>12))continue;
   const label=group.map(c=>c.text.trim()).join(" ").replace(/\s+/g," ");
   const key=Object.keys(aliases).find(k=>aliases[k].test(label))||(ignoredHeaders.test(label)?"ignore":null);
   if(key){hits.push({key,x:group[0].x,label});i+=n-1;break;}
  }
 }
 const required=["name","start","finish"];if(!required.every(k=>hits.some(h=>h.key===k)))return null;
 const recognised=hits.filter(h=>h.key!=="ignore");if(new Set(recognised.map(h=>h.key)).size!==recognised.length)return null;
 return hits.sort((a,b)=>a.x-b.x);
}
export function parseProgrammePages(pages,{calibration=null,shortYear=true}={}){
 const activities=[],warnings=[],layouts=new Set();
 for(const page of pages){
  const lines=groupLines(page.items||[]);let columns=null,found=0;
  const custom=calibration?.page===page.page?calibration:null;
  if(!custom){const p6=parseP6Page(page);if(p6){activities.push(...p6.activities);warnings.push(...p6.warnings);layouts.add(p6.layout);if(activities.length>10000)throw Error("Programme exceeds 10,000 candidate rows; split PDF.");continue;}}
  layouts.add("Generic table");
  if(!lines.length){warnings.push({page:page.page,line:"",reason:"No horizontal searchable text; OCR not available"});continue;}
  for(const [lineIndex,line] of lines.entries()){
   if(custom&&lineIndex<=custom.headerIndex){if(lineIndex===custom.headerIndex)columns=validateCalibration(custom,line);continue;}
   const h=header(line);if(h){columns=h;continue;}
   const raw=line.cells.map(c=>c.text).join(" | ");
   if(!columns)continue;
   const values={};for(const cell of line.cells){
    // Choose left-aligned column anchor, allowing a small PDF coordinate tolerance.
    const col=columns.filter(c=>c.x<=cell.x+3).at(-1);if(!col||col.key==="ignore")continue;
    values[col.key]=[values[col.key],cell.text.trim()].filter(Boolean).join(" ");
   }
   // A P6-style row may combine description, duration and dates in a single
   // PDF text run. Recover only a bounded, unambiguous trailing pattern.
   const recovered=recoverScheduleTail(line,columns,values,shortYear);
   const startRaw=recovered.start||"",finishRaw=recovered.finish||"",name=recovered.name||"";
   if(!name||(!startRaw&&!finishRaw)){warnings.push({page:page.page,line:raw,reason:"Unmapped or undated row; inspect source"});continue;}
   if(line.cells.some(c=>/[\r\n]/.test(c.text))){warnings.push({page:page.page,line:raw,reason:"PDF contains a multi-line text run; individual row positions cannot be verified"});continue;}
   const start=parseDate(startRaw,{shortYear}),finish=parseDate(finishRaw,{shortYear}),flags=[...recovered.flags];
   if(!start&&!finish){warnings.push({page:page.page,line:raw,reason:"Neither schedule date could be assigned reliably; not exported as an activity"});continue;}
   if(!/[A-Za-z]/.test(name)||/^\d+(?:\.\d+)?\s*[dhwm](?:\s+\d+(?:\.\d+)?\s*[dhwm])*$/i.test(name)||/^\d{1,2}[-/]\w+[-/]\d{2,4}(?:\s+A)?$/i.test(name)){warnings.push({page:page.page,line:raw,reason:"No reliable activity description; review source"});continue;}
   if(!start)flags.push("Start missing or unsupported format");if(!finish)flags.push("Finish missing or unsupported format");
   if(start&&finish&&finish<start)flags.push("Finish earlier than start");
   if(!recovered.id)flags.push("No activity ID extracted (may be a summary row)");
   if(!recovered.duration)flags.push("Duration not extracted");
   if(shortYear&&[startRaw,finishRaw].some(v=>/[-\s][A-Za-z]{3}[-\s]\d{2}(?:\s+A|\*)?$/i.test(v)))flags.push("Two-digit year interpreted as 20xx; verify");
   activities.push({page:page.page,sourceY:Math.round(line.y*100)/100,id:recovered.id||"",name,start:start||"",finish:finish||"",startRaw,finishRaw,duration:recovered.duration||"",review:flags.join("; ")||"Verify against source",raw});found++;
   if(activities.length>10000)throw Error("Programme exceeds 10,000 candidate rows; split PDF.");
  }
  if(!columns)warnings.push({page:page.page,line:"",reason:"No supported activity/start/finish header found"});
  else if(!found)warnings.push({page:page.page,line:"",reason:"No activity rows recovered below header"});
 }
 const counts=new Map();for(const a of activities)if(a.id)counts.set(a.id,(counts.get(a.id)||0)+1);
 for(const a of activities)if(a.id&&counts.get(a.id)>1)a.review+="; Duplicate activity ID — review";
 return {activities,warnings,layouts:[...layouts]};
}

// A user selects the actual visible header cells; never invent coordinates from flattened text.
export function validateCalibration(calibration,line){
 if(!line||!calibration||!Number.isInteger(calibration.headerIndex)||calibration.headerIndex<0)throw Error("Choose a header row.");
 const keys=["id","name","duration","start","finish","ignore"],out=[];
 for(const key of keys){
  const n=calibration.fields?.[key];
  if(n===undefined||n===null||n==="")continue;
  const index=Number(n),cell=line.cells[index];if(!Number.isInteger(index)||!cell)throw Error("Choose a valid column for "+key+".");
  if(out.some(c=>Math.abs(c.x-cell.x)<.5))throw Error("Each column must have a distinct position.");
  out.push({key,x:cell.x,label:cell.text});
 }
 if(!["name","start","finish"].every(k=>out.some(c=>c.key===k)))throw Error("Select activity, start and finish columns.");
 if(out.find(c=>c.key==="ignore")?.x<=Math.max(...out.filter(c=>c.key!=="ignore").map(c=>c.x)))throw Error("The right-hand ignore boundary must follow all selected fields.");
 return out.sort((a,b)=>a.x-b.x);
}

// Separate schedule tokens semantically when PDF.js combines adjacent columns.
// Preserve the original row; a single date without a reliable column remains
// ambiguous (especially for milestones) and is not arbitrarily assigned.
export function recoverScheduleTail(line,columns,values,shortYear=true){
 const result={...values,flags:[]};
 const idPattern=/^(?=[A-Za-z0-9._/-]*\d)[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/;
 const dateToken=/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[-/ ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[-/ ]\d{2,4}|\d{1,2}[/.]\d{1,2}[/.]\d{4})(?:\s+A\b|\*)?/gi;
 const durationToken=/\b\d+(?:\.\d+)?\s*(?:d|h|w|m)(?:\s+\d+(?:\.\d+)?\s*(?:d|h|w|m))*\b/i;
 const nameColumn=columns.find(c=>c.key==="name"),idColumn=columns.find(c=>c.key==="id");
 const core=columns.filter(c=>c.key!=="ignore"),boundary=columns.filter(c=>c.key==="ignore"&&c.x>Math.max(...core.map(k=>k.x))).sort((a,b)=>a.x-b.x)[0]?.x??Infinity;
 const rowText=line.cells.filter(c=>c.x<boundary-1).map(c=>c.text.trim()).join(" ");
 // Prefer clean, independently mapped dates. Only recover a two-date sequence
 // if exactly two date tokens exist and the header orders start before finish.
 const dateMatches=[...rowText.matchAll(dateToken)];
 const startOk=parseDate(result.start,{shortYear}),finishOk=parseDate(result.finish,{shortYear});
 if((!startOk||!finishOk)&&dateMatches.length===2&&columns.find(c=>c.key==="start").x<columns.find(c=>c.key==="finish").x){
  const a=dateMatches[0][0],b=dateMatches[1][0];
  if(parseDate(a,{shortYear})&&parseDate(b,{shortYear})&&(!startOk||startOk===parseDate(a,{shortYear}))&&(!finishOk||finishOk===parseDate(b,{shortYear}))){
   result.start=a;result.finish=b;result.flags.push("Dates recovered from combined row; verify column association");
  }
 }
 // Only remove trailing scheduling metadata if a duration or a date is
 // actually present at the end of the activity-name run.
 let name=String(result.name||"").trim();
 const suffixDates=[...name.matchAll(dateToken)];
 if(suffixDates.length){
  const first=suffixDates[0],tail=name.slice(first.index).replace(dateToken,"").replace(/[\s*|]+/g,"");
  if(!tail){name=name.slice(0,first.index).trim();result.flags.push("Combined activity/date text separated");}
 }
 const dur=name.match(new RegExp(durationToken.source+"$","i"));
 if(dur){if(!result.duration||!new RegExp("^"+durationToken.source+"$","i").test(result.duration))result.duration=dur[0].trim();name=name.slice(0,dur.index).trim();result.flags.push("Duration recovered from activity text");}
 // Summary names often align to the ID column. Do not label them as IDs.
 if(result.id&&!idPattern.test(result.id.trim())){
  const summary=result.id.trim();
  if(!name||/^\d+(?:\.\d+)?\s*[dhwm]$/i.test(name)){name=summary;result.id="";result.flags.push("Possible summary / WBS row");}
  else {result.flags.push("Unusual activity ID; verify");}
 }
 result.name=name;
 return result;
}
