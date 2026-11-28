// Conservative parser for horizontal, text-layer programme tables. No inferred dates.
const aliases={id:/^(activity id|task id|id|activity code)$/i,name:/^(activity name|task name|activity description|description|activity|task)$/i,start:/^(start|start date|planned start|baseline start)$/i,finish:/^(finish|finish date|end date|planned finish|baseline finish)$/i,duration:/^(original duration|remaining duration|duration)$/i};
const months=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
export function parseDate(raw){
 const s=String(raw||"").trim();let y,m,d;
 let a=s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(a){[,y,m,d]=a.map(Number);}
 else if((a=s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[\s/-](\d{2}|\d{4})$/))){d=Number(a[1]);m=months.indexOf(a[2].toLowerCase())+1;y=Number(a[3]);if(a[3].length===2)return null;}
 else if((a=s.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/))){d=Number(a[1]);m=Number(a[2]);y=Number(a[3]);}
 else return null;
 if(y<1900||y>2200||m<1||m>12||d<1||d>31)return null;
 const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.toISOString().slice(0,10):null;
}
export function groupLines(items){
 const sorted=items.filter(i=>typeof i.text==="string"&&i.text.trim()&&Number.isFinite(i.x)&&Number.isFinite(i.y)).slice().sort((a,b)=>a.y-b.y||a.x-b.x);
 const rows=[];for(const i of sorted){const last=rows.at(-1);if(last&&Math.abs(i.y-last.y)<=Math.max(1,Math.min(3,(i.height||8)*.25)))last.cells.push(i);else rows.push({y:i.y,cells:[i]});}
 return rows.map(r=>({...r,cells:r.cells.sort((a,b)=>a.x-b.x)}));
}
function header(line){
 const hits=[];const cells=line.cells;
 for(let i=0;i<cells.length;i++){
  for(let n=Math.min(3,cells.length-i);n>=1;n--){
   const group=cells.slice(i,i+n);
   if(group.slice(1).some((c,j)=>c.x-(group[j].x+(group[j].width||0))>12))continue;
   const label=group.map(c=>c.text.trim()).join(" ").replace(/\s+/g," ");
   const key=Object.keys(aliases).find(k=>aliases[k].test(label));
   if(key){hits.push({key,x:group[0].x,label});i+=n-1;break;}
  }
 }
 const required=["name","start","finish"];if(!required.every(k=>hits.some(h=>h.key===k)))return null;
 if(new Set(hits.map(h=>h.key)).size!==hits.length)return null;
 return hits.sort((a,b)=>a.x-b.x);
}
export function parseProgrammePages(pages){
 const activities=[],warnings=[];
 for(const page of pages){
  const lines=groupLines(page.items||[]);let columns=null,found=0;
  if(!lines.length){warnings.push({page:page.page,line:"",reason:"No horizontal searchable text; OCR not available"});continue;}
  for(const line of lines){
   const h=header(line);if(h){columns=h;continue;}
   const raw=line.cells.map(c=>c.text).join(" | ");
   if(!columns)continue;
   const values={};for(const cell of line.cells){
    // Choose left-aligned column anchor, allowing a small PDF coordinate tolerance.
    const col=columns.filter(c=>c.x<=cell.x+3).at(-1);if(!col)continue;
    values[col.key]=[values[col.key],cell.text.trim()].filter(Boolean).join(" ");
   }
   const startRaw=values.start||"",finishRaw=values.finish||"",name=values.name||"";
   if(!name||(!startRaw&&!finishRaw)){warnings.push({page:page.page,line:raw,reason:"Unmapped or undated row; inspect source"});continue;}
   const start=parseDate(startRaw),finish=parseDate(finishRaw),flags=[];
   if(!start)flags.push("Start missing or unsupported format");if(!finish)flags.push("Finish missing or unsupported format");
   if(start&&finish&&finish<start)flags.push("Finish earlier than start");
   if(!values.id)flags.push("No activity ID extracted");
   if(!values.duration)flags.push("Duration not extracted");
   activities.push({page:page.page,sourceY:Math.round(line.y*100)/100,id:values.id||"",name,start:start||"",finish:finish||"",startRaw,finishRaw,duration:values.duration||"",review:flags.join("; ")||"Verify against source",raw});found++;
   if(activities.length>10000)throw Error("Programme exceeds 10,000 candidate rows; split PDF.");
  }
  if(!columns)warnings.push({page:page.page,line:"",reason:"No supported activity/start/finish header found"});
  else if(!found)warnings.push({page:page.page,line:"",reason:"No activity rows recovered below header"});
 }
 const counts=new Map();for(const a of activities)if(a.id)counts.set(a.id,(counts.get(a.id)||0)+1);
 for(const a of activities)if(a.id&&counts.get(a.id)>1)a.review+="; Duplicate activity ID — review";
 return {activities,warnings};
}
