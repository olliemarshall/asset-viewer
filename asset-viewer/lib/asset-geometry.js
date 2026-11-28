// Normalised regions bind to the original PDF, not the screen zoom.
export function validRegion(b){
 return !!b&&[b.left,b.top,b.right,b.bottom].every(Number.isFinite)&&b.left>=0&&b.top>=0&&b.right<=1&&b.bottom<=1&&b.right-b.left>=0.00001&&b.bottom-b.top>=0.00001;
}
export function centeredRegion(x,y,w,h){
 const b={left:Math.max(0,x-w/2),top:Math.max(0,y-h/2),right:Math.min(1,x+w/2),bottom:Math.min(1,y+h/2)};
 return validRegion(b)?b:null;
}
export function boundsRegion(b,w,h){
 if(!b||!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
 const region={left:Math.max(0,b.x0/w),top:Math.max(0,b.y0/h),right:Math.min(1,b.x1/w),bottom:Math.min(1,b.y1/h)};
 return validRegion(region)?region:null;
}
export function validStencil(s){
 return !!s&&Number.isInteger(s.width)&&Number.isInteger(s.height)&&s.width>=1&&s.height>=1&&s.width<=32&&s.height<=32&&typeof s.bits==="string"&&s.bits.length===s.width*s.height&&/^[01]+$/.test(s.bits)&&s.bits.includes("1");
}
// Compress the matched, oriented symbol to a bounded occupancy stencil.
// Mark a cell when any ink contributes; allow a one-cell tolerance on application.
export function makeStencil(mask,w,h){
 const width=Math.min(32,w),height=Math.min(32,h),bits=new Uint8Array(width*height);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x])bits[Math.floor(y*height/h)*width+Math.floor(x*width/w)]=1;
 return {width,height,bits:Array.from(bits).join("")};
}
export function stencilAllows(s,x,y,w,h){
 const u=Math.min(s.width-1,Math.floor((x+.5)*s.width/w)),v=Math.min(s.height-1,Math.floor((y+.5)*s.height/h));
 for(let j=Math.max(0,v-1);j<=Math.min(s.height-1,v+1);j++)for(let i=Math.max(0,u-1);i<=Math.min(s.width-1,u+1);i++)if(s.bits[j*s.width+i]==="1")return true;
 return false;
}
export function overlayGeometry(asset,labels){
 if(validRegion(asset.highlight))return {region:asset.highlight,stencil:validStencil(asset.stencil)?asset.stencil:null,kind:asset.source==="symbol"?"symbol":"region"};
 // Label geometry is a visual hint only. Do not put a label glow on a relocated or manual call-off.
 const label=labels?.get(asset.id);
 if(!asset.manual&&label&&Math.abs(asset.x-label.x)<1e-6&&Math.abs(asset.y-label.y)<1e-6&&validRegion(label.region))return {region:label.region,kind:"label"};
 return null;
}
