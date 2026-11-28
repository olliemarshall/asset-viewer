import test from "node:test";
import assert from "node:assert/strict";
import {calendarVariance,buildProgrammeRegister,programmeMetrics,filterProgramme} from "../lib/programme-register.js";
const row=(page,indentUnits,name,kind="Activity",dates={})=>({page,indentUnits,name,kind,layout:"Primavera P6",...dates});
test("calendar-day variance preserves missing dates and zero",()=>{
 assert.equal(calendarVariance("2026-03-02","2026-02-27"),3);
 assert.equal(calendarVariance("2026-02-27","2026-03-02"),-3);
 assert.equal(calendarVariance("2026-03-02","2026-03-02"),0);
 assert.equal(calendarVariance("","2026-03-02"),null);
 assert.equal(calendarVariance("2026-02-30","2026-03-02"),null);
});
test("nested summary paths carry across consecutive pages, then unwind to sibling",()=>{
 const rows=buildProgrammeRegister([row(1,0,"Project","Summary / WBS"),row(1,1,"Design","Summary / WBS"),row(1,2,"Plan"),row(2,2,"Review"),row(2,1,"Build","Summary / WBS"),row(2,2,"Install"),row(4,2,"Unknown group")]);
 assert.equal(rows[2].wbsPath,"Project / Design");
 assert.equal(rows[3].wbsPath,"Project / Design");
 assert.equal(rows[5].wbsPath,"Project / Build");
 assert.equal(rows[6].wbsPath,"");
 assert.deepEqual(filterProgramme(rows,{collapsed:["row-1"]}).map(r=>r.name),["Project","Design","Build","Install","Unknown group"]);
 assert.deepEqual(filterProgramme(rows,{search:"Install",collapsed:["row-0"]}).map(r=>r.name),["Project","Build","Install"]);
});
test("variance metrics exclude summaries and preserve one-sided milestone dates",()=>{
 const rows=buildProgrammeRegister([row(1,0,"Project","Summary / WBS",{start:"2026-01-03",baselineStart:"2026-01-01"}),row(1,1,"M1","Finish milestone",{finish:"2026-01-03",baselineFinish:"2026-01-01"}),row(1,1,"M2","Start milestone",{start:"2026-01-01",baselineStart:"2026-01-03"}),row(1,1,"Task")]);
 assert.deepEqual(programmeMetrics(rows),{activities:3,milestones:2,summaries:1,later:1,earlier:1,noBaseline:1});
 assert.deepEqual(filterProgramme(rows,{variance:"later"}).map(r=>r.name),["Project","M1"]);
});
