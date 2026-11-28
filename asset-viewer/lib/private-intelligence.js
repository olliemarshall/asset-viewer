// Local-only engine registry. Do not add a remote adapter without a separate,
// server-enforced organisation policy, approved processor and threat review.
export const ENGINE_VERSION="local-evidence-1";
export const LIMITS=Object.freeze({bytes:25*1024*1024,pages:100,items:100000,characters:1000000});
export const CAPABILITIES=Object.freeze({
 pdf_evidence:Object.freeze({label:"PDF evidence extraction",mode:"browser-local",enabled:true}),
 drawing_glow:Object.freeze({label:"Drawing recognition and glow",mode:"browser-local",enabled:true}),
 programme:Object.freeze({label:"Structured programme extraction",mode:"browser-local",enabled:false}),
 document_search:Object.freeze({label:"Private document search",mode:"unconfigured",enabled:false}),
 remote_ai:Object.freeze({label:"External AI",mode:"blocked",enabled:false})
});
export function requireLocalCapability(id){
 const c=Object.hasOwn(CAPABILITIES,id)?CAPABILITIES[id]:null;
 if(!c?.enabled||c.mode!=="browser-local")throw Error("Processing capability is unavailable; external AI is disabled.");
 return c;
}
export function validateLocalFile(file){
 if(!file||typeof file.name!=="string"||!file.name.toLowerCase().endsWith(".pdf"))throw Error("Choose a PDF file.");
 if(!Number.isFinite(file.size)||file.size<=0||file.size>LIMITS.bytes)throw Error("PDF must be between 1 byte and 25 MiB.");
}
export function checkAbort(signal){if(signal?.aborted)throw new DOMException("Processing cancelled","AbortError");}
export async function extractEvidence(pdf,{signal,onProgress=()=>{}}={}){
 requireLocalCapability("pdf_evidence");
 if(!Number.isInteger(pdf.numPages)||pdf.numPages<1||pdf.numPages>LIMITS.pages)throw Error("PDF exceeds the 100-page local processing limit.");
 const rows=[];let items=0,characters=0;
 for(let page=1;page<=pdf.numPages;page++){
  checkAbort(signal);const proxy=await pdf.getPage(page);checkAbort(signal);
  const content=await proxy.getTextContent();checkAbort(signal);
  const parts=[];
  for(const item of content.items){
   if(typeof item.str!=="string")continue;
   items++;characters+=item.str.length+1;
   if(items>LIMITS.items||characters>LIMITS.characters)throw Error("PDF exceeds local extraction limits. Split the document into smaller files.");
   parts.push(item.str+(item.hasEOL?"\n":" "));
  }
  const text=parts.join("").trim();
  rows.push({page,text,status:text?"Extracted text — verify":"No text layer — OCR not available"});
  proxy.cleanup?.();onProgress(page,pdf.numPages);
 }
 return rows;
}
// Protect spreadsheet users against formula injection in untrusted PDF text.
export function csvCell(value){
 let s=String(value??"");
 if(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
 return '"'+s.replaceAll('"','""')+'"';
}
export function evidenceCsv(rows,{name,fingerprint}){
 return "\ufeff"+[["Source file","SHA-256","Page","Review status","Extracted text"],...rows.map(r=>[name,fingerprint,r.page,r.status,r.text])].map(row=>row.map(csvCell).join(",")).join("\r\n");
}
