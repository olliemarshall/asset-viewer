import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import {parseDate,parseProgrammePages} from "../lib/programme-extract.js";
import {programmeWorkbook} from "../lib/programme-xlsx.js";
const row=(y,values)=>values.map(([x,text])=>({x,y,text,width:text.length*4,height:8}));
const header=row(20,[[10,"Activity ID"],[85,"Activity Name"],[250,"Duration"],[330,"Start"],[420,"Finish"]]);
test("table headers and source coordinates guide extraction; duplicate IDs flagged",()=>{
 const result=parseProgrammePages([{page:1,items:[...header,...row(40,[[10,"A100"],[85,"Design"],[250,"5d"],[330,"01/02/2027"],[420,"05-Feb-2027"]]),...row(55,[[10,"A100"],[85,"Review"],[250,"2d"],[330,"2027-02-06"],[420,"TBC"]])]}]);
 assert.equal(result.activities.length,2);assert.equal(result.activities[0].start,"2027-02-01");assert.equal(result.activities[0].finish,"2027-02-05");assert.match(result.activities[0].review,/Duplicate/);assert.equal(result.activities[1].finish,"");assert.match(result.activities[1].review,/Finish missing/);
});
test("dates remain unguessed; unsupported layouts produce warnings",()=>{assert.equal(parseDate("31/02/2027"),null);assert.equal(parseDate("01-Feb-27"),null);assert.equal(parseDate("01/02/2027"),"2027-02-01");assert.equal(parseDate("2027-02-01"),"2027-02-01");const r=parseProgrammePages([{page:2,items:row(10,[[10,"Design"],[330,"01/02/2027"]])},{page:3,items:[]}]);assert.equal(r.activities.length,0);assert.equal(r.warnings.length,2);});
test("native XLSX has three sheets, preserves untrusted text without formulas",async()=>{const r={activities:[{id:"001",name:"=HYPERLINK(1)&<test>",start:"2027-02-01",finish:"",page:1,sourceY:40}],warnings:[]};const z=await JSZip.loadAsync(await programmeWorkbook(r,{name:"test.pdf",fingerprint:"abc"}));const xml=await z.file("xl/worksheets/sheet1.xml").async("string");assert.match(xml,/t="inlineStr"/);assert.match(xml,/=HYPERLINK\(1\)&amp;&lt;test&gt;/);assert.doesNotMatch(xml,/<f[ >]/);assert.ok(z.file("xl/worksheets/sheet2.xml"));assert.ok(z.file("xl/worksheets/sheet3.xml"));});
