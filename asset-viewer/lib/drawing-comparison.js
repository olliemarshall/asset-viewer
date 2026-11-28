import {loadPdfDocument} from "./pdf-engine.js";
import {compareDrawingPixels} from "./revision-comparison.js";
export async function downloadRevision(db,row){
 if(row.upload_status!=="ready"||Number(row.byte_size)>26214400)throw Error("Select a verified stored PDF up to 25 MiB.");
 const res=await db.storage.from("scheme-drawings").download(row.storage_path);if(res.error)throw res.error;
 const buffer=await res.data.arrayBuffer(),hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),v=>v.toString(16).padStart(2,"0")).join("");
 if(buffer.byteLength!==Number(row.byte_size)||hash!==row.fingerprint)throw Error("Downloaded revision does not match its registered fingerprint.");
 return buffer;
}
export async function renderComparison(before,after,page=1){
 const a=await loadPdfDocument(before.slice(0));let b;
 try{
 b=await loadPdfDocument(after.slice(0));
 if(!Number.isInteger(page)||page<1||page>Math.min(a.pdf.numPages,b.pdf.numPages))throw Error("Page does not exist in both revisions.");
 const ap=await a.pdf.getPage(page),bp=await b.pdf.getPage(page),av=ap.getViewport({scale:1}),bv=bp.getViewport({scale:1});
 if(Math.abs(av.width-bv.width)>.01||Math.abs(av.height-bv.height)>.01||av.rotation!==bv.rotation)throw Error("Page dimensions or rotation differ. Automatic alignment is not supported.");
 const scale=Math.min(2,6000/Math.max(av.width,av.height),Math.sqrt(7900000/(av.width*av.height)));
 const width=Math.floor(av.width*scale),height=Math.floor(av.height*scale);
 if(width<1||height<1)throw Error("Invalid page dimensions.");
 async function render(p){const c=document.createElement("canvas");c.width=width;c.height=height;const ctx=c.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("Canvas unavailable.");await p.render({canvasContext:ctx,viewport:p.getViewport({scale}),background:"rgb(255,255,255)"}).promise;return {canvas:c,pixels:ctx.getImageData(0,0,width,height)};}
 const old=await render(ap),next=await render(bp),diff=compareDrawingPixels(old.pixels,next.pixels),canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;canvas.getContext("2d").putImageData(new ImageData(diff.data,width,height),0,0);
 return {before:old.canvas,after:next.canvas,overlay:canvas,diff,pageCountBefore:a.pdf.numPages,pageCountAfter:b.pdf.numPages,page};
 }finally{await b?.close();await a.close();}
}
