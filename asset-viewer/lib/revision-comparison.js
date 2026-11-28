import {calendarVariance,isSummary} from "./programme-register.js";
const fields=[["name","Activity name"],["kind","Row type"],["milestone","Milestone"],["duration","Remaining duration"],["start","Start"],["finish","Finish"],["baselineStart","BL1 start"],["baselineFinish","BL1 finish"],["startRaw","Start source text"],["finishRaw","Finish source text"],["baselineStartRaw","BL1 start source text"],["baselineFinishRaw","BL1 finish source text"]];
const str=v=>String(v??"");
function group(rows){
 const map=new Map(),unmatched=[];
 for(const r of rows){
  if(isSummary(r))continue;
  const id=str(r.id).trim();
  if(!id){unmatched.push(r);continue;}
  if(!map.has(id))map.set(id,[]);
  map.get(id).push(r);
 }
 return {map,unmatched};
}
export function compareProgrammes(before,after,links=[]){
 const a=group(before),b=group(after),oldLinks=new Map();
 for(const l of links){if(l.removed_at)continue;if(!oldLinks.has(l.row_no))oldLinks.set(l.row_no,[]);oldLinks.get(l.row_no).push(l);}
 const rows=[];
 for(const id of [...new Set([...a.map.keys(),...b.map.keys()])].sort()){
  const old=a.map.get(id)||[],next=b.map.get(id)||[];
  const affected=old.flatMap(r=>oldLinks.get(r.rowNo)||[]);
  if(old.length>1||next.length>1){rows.push({id,state:"ambiguous",before:old,after:next,changes:[],links:affected});continue;}
  const x=old[0],y=next[0],changes=x&&y?fields.filter(([key])=>str(x[key])!==str(y[key])).map(([key,label])=>({key,label,before:str(x[key]),after:str(y[key])})):[];
  rows.push({id,state:!x?"added":!y?"removed":changes.length?"changed":"unchanged",before:old,after:next,changes,links:affected,startVariance:calendarVariance(y?.start,x?.start),finishVariance:calendarVariance(y?.finish,x?.finish)});
 }
 for(const [side,items] of [["before",a.unmatched],["after",b.unmatched]])for(const [i,row] of items.entries())rows.push({id:"(missing ID)",key:side+"-"+i,state:"ambiguous",before:side==="before"?[row]:[],after:side==="after"?[row]:[],changes:[],links:side==="before"?oldLinks.get(row.rowNo)||[]:[]});
 return rows;
}
const ink=(d,i)=>Math.min(d[i],d[i+1],d[i+2])<200;
export function compareDrawingPixels(before,after,{threshold=45,tile=32}={}){
 const w=before.width,h=before.height;
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>8000000||w!==after.width||h!==after.height||before.data.length!==w*h*4||after.data.length!==w*h*4)throw Error("Aligned renders must have identical dimensions within the comparison budget.");
 if(!Number.isInteger(tile)||tile<16||tile>128||!Number.isFinite(threshold)||threshold<15||threshold>100)throw Error("Invalid comparison settings.");
 const nx=Math.ceil(w/tile),ny=Math.ceil(h/tile),tiles=new Uint32Array(nx*ny),out=new Uint8ClampedArray(w*h*4);
 const counts={added:0,removed:0,modified:0};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,a=before.data,b=after.data;
  const delta=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
  const old=ink(a,i),next=ink(b,i);
  let colour;
  if(delta>=threshold&&(old||next)){
   const kind=!old?"added":!next?"removed":"modified";counts[kind]++;tiles[Math.floor(y/tile)*nx+Math.floor(x/tile)]++;
   colour=kind==="added"?[0,125,58]:kind==="removed"?[201,33,48]:[190,104,0];
  }else {const v=next?Math.round(200+Math.min(b[i],b[i+1],b[i+2])*.20):255;colour=[v,v,v];}
  out.set([...colour,255],i);
 }
 return {width:w,height:h,data:out,counts,tiles,nx,ny,tile};
}
export function intersectsChanged(result,region){
 if(!region||![region.left,region.right,region.top,region.bottom].every(Number.isFinite)||region.left<0||region.top<0||region.right>1||region.bottom>1||region.right<=region.left||region.bottom<=region.top)return false;
 const x0=Math.floor(region.left*result.width/result.tile),x1=Math.min(result.nx-1,Math.floor(region.right*result.width/result.tile)),y0=Math.floor(region.top*result.height/result.tile),y1=Math.min(result.ny-1,Math.floor(region.bottom*result.height/result.tile));
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(result.tiles[y*result.nx+x]>0)return true;
 return false;
}
export function savedCalloffs(snapshot){
 const p=snapshot?.payload;if(!p||!Array.isArray(p.extracted))return [];
 const overrides=p.records?.overrides||{},manual=p.records?.manual||{};
 return [...p.extracted.map(a=>({...a,...overrides["auto:"+a.label],id:"auto:"+a.label})),...Object.entries(manual).map(([id,a])=>({...a,id}))].filter(a=>!a.dismissed);
}
export function affectedCalloffs(snapshot,diff){
 return savedCalloffs(snapshot).filter(a=>{
  if(a.highlight&&intersectsChanged(diff,a.highlight))return true;
  if(!Number.isFinite(a.x)||!Number.isFinite(a.y))return false;
  // A location-only call-off has no authoritative extent. Inspect its neighbouring tile.
  const px=diff.tile/diff.width,py=diff.tile/diff.height;
  return intersectsChanged(diff,{left:Math.max(0,a.x-px),right:Math.min(1,a.x+px),top:Math.max(0,a.y-py),bottom:Math.min(1,a.y+py)});
 });
}
