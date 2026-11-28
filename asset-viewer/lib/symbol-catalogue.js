import {findSymbolMatches} from "./symbol-match.js";
export const MAX_TEMPLATES=24;
export const MAX_PIXELS=16384;
export const ENGINE_VERSION="shape-batch-2";
export function validateTemplate(t){
 if(!t||typeof t!=="object"||typeof t.id!=="string"||t.id.length>100||typeof t.type!=="string"||!["signal","whistle_board","speed_board","notice_board","points","track_circuit","axle_counter","treadle","wheel_sensor","aws","tpws","level_crossing_equipment","location_case","pole","telephone","other"].includes(t.type)||typeof t.ref!=="string"||t.ref.length>250||!Number.isInteger(t.width)||!Number.isInteger(t.height)||t.width<4||t.height<4||t.width*t.height>MAX_PIXELS||!Array.isArray(t.mask)||t.mask.length!==t.width*t.height||!t.mask.every(x=>x===0||x===1)||!t.mask.includes(1)||!t.mask.includes(0))throw Error("Invalid symbol template.");
 if(!Number.isInteger(t.minSize)||!Number.isInteger(t.maxSize)||t.minSize<8||t.maxSize>100||t.minSize>t.maxSize||!Number.isFinite(t.threshold)||t.threshold<.8||t.threshold>.97)throw Error("Invalid recognition settings.");
 return {id:t.id,type:t.type,ref:t.ref,width:t.width,height:t.height,mask:t.mask,minSize:t.minSize,maxSize:t.maxSize,threshold:t.threshold};
}
export function makeTemplate(image,{id,type,ref,minSize,maxSize,threshold}){
 const scale=Math.min(1,Math.sqrt(MAX_PIXELS/(image.width*image.height)));
 const width=Math.max(4,Math.floor(image.width*scale)),height=Math.max(4,Math.floor(image.height*scale)),mask=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const sx=Math.min(image.width-1,Math.floor((x+.5)*image.width/width)),sy=Math.min(image.height-1,Math.floor((y+.5)*image.height/height)),i=(sy*image.width+sx)*4;
  mask.push(image.data[i+3]>127&&Math.min(image.data[i],image.data[i+1],image.data[i+2])<195?1:0);
 }
 return validateTemplate({id,type,ref,minSize,maxSize,threshold,width,height,mask});
}
export function parseCatalogue(text){
 if(typeof text!=="string"||text.length>1000000)throw Error("Catalogue exceeds 1 MB.");
 const value=JSON.parse(text);
 if(value.version!==1||!Array.isArray(value.templates)||value.templates.length>MAX_TEMPLATES)throw Error("Unsupported catalogue or too many templates.");
 const templates=value.templates.map(validateTemplate);
 if(new Set(templates.map(t=>t.id)).size!==templates.length)throw Error("Duplicate template IDs.");
 return templates;
}
function imageFor(t){
 const data=new Uint8ClampedArray(t.width*t.height*4);
 for(let i=0;i<t.mask.length;i++){const v=t.mask[i]?0:255;data.set([v,v,v,255],i*4);}
 return {data,width:t.width,height:t.height};
}
export async function scanCatalogue(target,templates,{region,signal,vectorBoxes,onProgress=()=>{}}={}){
 if(!templates.length||templates.length>MAX_TEMPLATES)throw Error("Choose between 1 and 24 templates.");
 const matches=[],methods=new Set();let truncated=false,anchors=0,allInk=0;
 for(let i=0;i<templates.length;i++){
  if(signal?.aborted)throw Error("Search cancelled.");
  const t=validateTemplate(templates[i]);
  const result=await findSymbolMatches(target,imageFor(t),{minSize:t.minSize,maxSize:t.maxSize,threshold:t.threshold,region,signal,vectorBoxes,onProgress:p=>onProgress((i+p)/templates.length)});
  truncated ||= result.truncated;methods.add(result.method);anchors+=result.anchors;allInk+=result.allInk;
  matches.push(...result.matches.map(m=>({...m,type:t.type,ref:t.ref,templateId:t.id})));
 }
 // Same-family alternatives are duplicates; differing families remain visible for review.
 const kept=[];
 for(const m of matches.sort((a,b)=>b.score-a.score)){
  if(kept.some(k=>k.type===m.type&&Math.abs(k.x-m.x)<Math.max(k.width,m.width)*.65&&Math.abs(k.y-m.y)<Math.max(k.height,m.height)*.65))continue;
  if(kept.length>=150){truncated=true;break;}
  kept.push(m);
 }
 onProgress(1);return {matches:kept,truncated,engine:ENGINE_VERSION,method:methods.size>1?"mixed":Array.from(methods)[0],anchors,allInk};
}
