import test from "node:test";
import assert from "node:assert/strict";
import {readiness,targetDate} from "../lib/programme-links.js";
const link={revision_id:"r1",purpose:"submission",date_basis:"finish"};
const row={start_date:"2027-01-02",finish_date:"2027-01-07"};
const record={owner:"Engineer",status:"open",details:{revision:"P01",design_stage:"Design complete",idc_stage:"Evidence recorded",idr_stage:"Not required",idc:"IDC-1",planned_submission:"2027-01-08"}};
test("date comparison uses explicit selected date and retains mismatches",()=>{
 assert.equal(targetDate(link,row),"2027-01-07");
 assert.equal(targetDate({...link,date_basis:"start"},row),"2027-01-02");
 const v=readiness(link,row,record,"r1","2027-01-08");
 assert.equal(v.mismatch,1);assert.equal(v.due,true);assert.equal(v.missing.length,0);assert.equal(v.attention,true);
});
test("missing evidence and stale revision are independent of record closure",()=>{
 const v=readiness(link,row,{...record,status:"closed",details:{...record.details,idc:""}},"r2","2027-01-01");
 assert.equal(v.stale,true);assert.ok(v.missing.includes("IDC requirement recorded"));assert.equal(v.attention,true);
 assert.equal(readiness(link,row,{...record,status:"withdrawn"},"r1","2027-01-01").unavailable,true);
});
test("acceptance indicators require current deliverable revision submission and evidence",()=>{
 const acceptance={...link,purpose:"acceptance"};
 const v=readiness(acceptance,row,{...record,details:{...record.details,planned_acceptance:"2027-01-07",submissions:[{revision:"P00",date:"2027-01-01",reference:"T1"}]}},"r1","2027-01-01");
 assert.ok(v.missing.includes("Submission recorded for current deliverable revision"));
 assert.ok(v.missing.includes("Acceptance evidence reference recorded"));
 assert.equal(v.mismatch,0);
 assert.equal(readiness(acceptance,row,record,"r1","2027-01-01").mismatch,null);
});
