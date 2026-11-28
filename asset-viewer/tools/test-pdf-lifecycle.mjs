import test from "node:test";
import assert from "node:assert/strict";
import {openPdfSession} from "../lib/pdf-engine.js";

test("PDF.js 6 proxy without destroy closes its loading task once",async()=>{
 let calls=0;
 const proxy={numPages:2,getPage:async()=>({})};
 const session=await openPdfSession({promise:Promise.resolve(proxy),destroy:async()=>{calls++;}});
 assert.equal(session.pdf,proxy);
 assert.equal(typeof proxy.destroy,"undefined");
 await Promise.all([session.close(),session.close()]);
 assert.equal(calls,1);
});
test("failed PDF load releases loading task and preserves original error",async()=>{
 let calls=0;
 const error=new Error("Invalid PDF");
 await assert.rejects(openPdfSession({promise:Promise.reject(error),destroy:async()=>{calls++;}}),e=>e===error);
 assert.equal(calls,1);
});
test("cleanup errors cannot discard a successfully loaded PDF",async()=>{
 const session=await openPdfSession({promise:Promise.resolve({numPages:1}),destroy:async()=>{throw Error("cleanup failed");}});
 await session.close();
 assert.equal(session.pdf.numPages,1);
});
