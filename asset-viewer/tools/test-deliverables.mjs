import test from "node:test";
import assert from "node:assert/strict";
import {appendSubmission,deliverableFlags,drnCells} from "../lib/deliverables.js";
test("submission history is revision-specific and rejects duplicates",()=>{
 const d=appendSubmission({revision:"A01"},{reference:"T-001",date:"2026-11-28",note:"Sent"});
 assert.equal(d.submissions.length,1);
 assert.throws(()=>appendSubmission(d,{reference:"T-001",date:"2026-11-28"}),/already/);
 assert.throws(()=>appendSubmission(d,{reference:"T-002",date:"2026-02-30"}),/actual submission/);
 assert.equal(deliverableFlags({status:"open",details:d},"2026-12-01").submitted,true);
 assert.equal(deliverableFlags({status:"open",details:{...d,revision:"A02",planned_submission:"2026-11-30"}},"2026-12-01").submissionLate,true);
});
test("acceptance evidence is tracked separately from record closure",()=>{
 const r={status:"open",owner:"Engineer",details:{planned_acceptance:"2026-11-29"}};
 assert.equal(deliverableFlags(r,"2026-12-01").acceptanceDue,true);
 assert.equal(deliverableFlags({...r,details:{...r.details,acceptance:"DRN-001"}},"2026-12-01").acceptanceRecorded,true);
 assert.equal(deliverableFlags({...r,status:"closed"},"2026-12-01").acceptanceRecorded,false);
});
test("DRN mapping never sets category, signatures, dates received or comments",()=>{
 const p={reference:"P1",name:"Project"},r={reference:"D1",title:"Drawing",owner:"Owner",details:{revision:"A01",discipline:"Signalling",word_pm:"PM",word_contractor:"Contractor",word_cem:"CEM",word_cre:"CRE",word_phase:"Design",word_transmittal:"T1",word_drn:"DRN1",word_return_required:"2026-12-01",planned_acceptance:"2026-12-03",acceptance:"DRN accepted"}};
 const cells=drnCells(p,r);
 assert.equal(cells.length,15);
 assert.deepEqual(cells.find(x=>x[1]===8),[0,8,3,"2026-12-01"]);
 assert.ok(cells.every(([t,row])=>t===0&&row<10));
 assert.ok(!cells.some(x=>x[1]===8&&x[2]===1));
 assert.ok(!cells.some(x=>x[3]==="DRN accepted"));
});
