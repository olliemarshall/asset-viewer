// PDF.js 6 constructPath supplies a painted path and its user-space bounding box.
// This is a bounded spatial index, NOT a CAD object model or equipment classifier.
// Clipped, grouped, rasterised and batched paths can be incomplete. Never use
// these bounds alone as evidence of a match.
const MAX_OPS=350000,MAX_BOXES=60000,MAX_DEPTH=128;
const finite=(a,n)=>a&&a.length===n&&Array.from(a).every(Number.isFinite);
export function compose(a,b){
 return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
}
function boxAt(m,b,w,h){
 if(!finite(b,4)||b[2]<b[0]||b[3]<b[1])return null;
 const points=[[b[0],b[1]],[b[0],b[3]],[b[2],b[1]],[b[2],b[3]]].map(([x,y])=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]);
 if(!points.flat().every(Number.isFinite))return null;
 const x0=Math.max(0,Math.floor(Math.min(...points.map(p=>p[0])))-1),y0=Math.max(0,Math.floor(Math.min(...points.map(p=>p[1])))-1);
 const x1=Math.min(w,Math.ceil(Math.max(...points.map(p=>p[0])))+1),y1=Math.min(h,Math.ceil(Math.max(...points.map(p=>p[1])))+1);
 return x1>x0&&y1>y0?{x0,y0,x1,y1}:null;
}
export function collectVectorBoxes(list,ops,transform,w,h){
 if(!list?.fnArray||!list?.argsArray||list.fnArray.length!==list.argsArray.length||!finite(transform,6)||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>16000000)return {boxes:[],reason:"Unsupported vector input"};
 if(list.fnArray.length>MAX_OPS)return {boxes:[],reason:"Vector operator limit exceeded"};
 if(!Number.isInteger(ops?.constructPath)||!Number.isInteger(ops?.transform))return {boxes:[],reason:"Unsupported PDF operator format"};
 let matrix=Array.from(transform),skip=0,boxes=[],ignored=0;
 const stack=[];
 const paint=new Set([ops.stroke,ops.closeStroke,ops.fill,ops.eoFill,ops.fillStroke,ops.eoFillStroke,ops.closeFillStroke,ops.closeEOFillStroke].filter(Number.isInteger));
 function push(kind,hidden=false){stack.push({kind,matrix,skip});if(hidden)skip++;return stack.length<=MAX_DEPTH;}
 function pop(kind){const old=stack.pop();if(!old||old.kind!==kind)return false;matrix=old.matrix;skip=old.skip;return true;}
 for(let i=0;i<list.fnArray.length;i++){
  const op=list.fnArray[i],args=list.argsArray[i];
  if(op===ops.save){if(!push("save"))return {boxes:[],reason:"Vector state limit exceeded"};}
  else if(op===ops.restore){if(!pop("save"))return {boxes:[],reason:"Unbalanced vector graphics state"};}
  else if(op===ops.transform){if(!finite(args,6))return {boxes:[],reason:"Unsupported vector transform"};matrix=compose(matrix,args);}
  else if(op===ops.paintFormXObjectBegin){if(!push("form"))return {boxes:[],reason:"Vector state limit exceeded"};if(args?.[0]){if(!finite(args[0],6))return {boxes:[],reason:"Unsupported form transform"};matrix=compose(matrix,args[0]);}}
  else if(op===ops.paintFormXObjectEnd){if(!pop("form"))return {boxes:[],reason:"Unbalanced vector form"};}
  else if(op===ops.beginGroup||op===ops.beginAnnotation){if(!push(op===ops.beginGroup?"group":"annotation",true))return {boxes:[],reason:"Vector state limit exceeded"};}
  else if(op===ops.endGroup||op===ops.endAnnotation){if(!pop(op===ops.endGroup?"group":"annotation"))return {boxes:[],reason:"Unbalanced vector group"};}
  else if(op===ops.constructPath&&!skip){
   if(!Array.isArray(args)||!paint.has(args[0])||!finite(args[2],4)){ignored++;continue;}
   const box=boxAt(matrix,args[2],w,h);
   // Long track lines and large frames are not compact symbol seeds.
   if(box&&Math.max(box.x1-box.x0,box.y1-box.y0)<=110){boxes.push(box);if(boxes.length>MAX_BOXES)return {boxes:[],reason:"Vector path limit exceeded"};}
  }
 }
 if(stack.length)return {boxes:[],reason:"Unbalanced vector graphics state"};
 return {boxes,ignored,reason:boxes.length?"":"No supported compact vector paths"};
}
// Seed raster anchors from neighbouring compact paths. A padded tile mask
// naturally includes multi-path symbols; full raster mode remains available.
export function vectorAnchorTiles(boxes,w,h,maxSize){
 if(!Array.isArray(boxes)||!boxes.length||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>16000000||!Number.isFinite(maxSize)||maxSize<8||maxSize>100)return null;
 const tile=8,nx=Math.ceil(w/tile),ny=Math.ceil(h/tile),bits=new Uint8Array(nx*ny),pad=Math.ceil(maxSize*.45);
 let seeds=0,marked=0;
 for(const b of boxes){
  if(!b||![b.x0,b.y0,b.x1,b.y1].every(Number.isFinite)||b.x1<=b.x0||b.y1<=b.y0||Math.max(b.x1-b.x0,b.y1-b.y0)>maxSize+6)continue;
  const x0=Math.max(0,Math.floor((b.x0-pad)/tile)),y0=Math.max(0,Math.floor((b.y0-pad)/tile)),x1=Math.min(nx-1,Math.floor((b.x1+pad)/tile)),y1=Math.min(ny-1,Math.floor((b.y1+pad)/tile));
  if(x1<x0||y1<y0)continue;
  seeds++;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const i=y*nx+x;if(!bits[i]){bits[i]=1;marked++;}}
 }
 if(!seeds||!marked||marked===bits.length)return null;
 return {tile,nx,ny,bits,seeds,coverage:marked/bits.length};
}
export function inVectorTiles(index,x,y){return !index||!!index.bits[Math.floor(y/index.tile)*index.nx+Math.floor(x/index.tile)];}
