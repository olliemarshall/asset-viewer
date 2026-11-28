import test from "node:test";
import assert from "node:assert/strict";
import {parseP6Page} from "../lib/primavera-p6.js";
const cell=(x,y,text,width=text.length*2,height=4)=>({x,y,text,width,height});
const h=[cell(28,42,"Activity ID"),cell(75,42,"Activity Name"),cell(185,42,"MILE -"),cell(185,47,"Milestone"),cell(209,42,"Remaining"),cell(213,47,"Duration"),cell(230,42,"Start"),cell(255,42,"Finish"),cell(281,42,"BL1 Start"),cell(312,42,"BL1 Finish")];
test("P6 preserves separate current and baseline dates, summary labels and absent milestone dates",()=>{
 const p={page:1,items:[...h,cell(35,57,"Summary"),cell(35,57,"Summary of works"),cell(35,57,"Summary of works"),cell(217,55.4,"20d"),cell(230,55.4,"12-May-17 A"),cell(255,55.4,"27-Feb-25"),cell(281,55.4,"12-May-17"),cell(312,55.4,"27-Feb-25"),cell(40,65,"X100"),cell(75,65,"Start package"),cell(185,65,"S1"),cell(223,65,"0d"),cell(230,65,"12-May-17 A"),cell(281,65,"12-May-17"),cell(345,65,"Duplicate chart label"),cell(40,72,"X200"),cell(75,72,"Finish package"),cell(223,72,"0d"),cell(255,72,"27-Feb-25"),cell(312,72,"26-Feb-25")]};
 const r=parseP6Page(p);assert.equal(r.activities.length,3);const [summary,start,finish]=r.activities;assert.equal(summary.name,"Summary of works");assert.equal(summary.id,"");assert.equal(summary.kind,"Summary / WBS");assert.equal(start.kind,"Start milestone");assert.equal(start.finish,"");assert.equal(start.baselineFinish,"");assert.equal(start.start,"2017-05-12");assert.equal(start.startRaw,"12-May-17 A");assert.equal(start.milestone,"S1");assert.equal(finish.kind,"Finish milestone");assert.equal(finish.start,"");assert.equal(finish.finish,"2025-02-27");assert.equal(finish.baselineFinish,"2025-02-26");
});
test("combined duration/date text run maps by geometry, not date count",()=>{
 const r=parseP6Page({page:1,items:[...h,cell(40,65,"X100"),cell(75,65,"Design review"),cell(217,65,"14d 8h 21-Sep-18 A 12-Oct-18",57),cell(281,65,"21-Sep-18"),cell(312,65,"12-Oct-18")]});
 assert.equal(r.activities.length,1);assert.equal(r.activities[0].duration,"14d 8h");assert.equal(r.activities[0].start,"2018-09-21");assert.equal(r.activities[0].finish,"2018-10-12");assert.equal(r.activities[0].baselineStart,"2018-09-21");
});
test("unrecognised layout falls back to generic parser",()=>{assert.equal(parseP6Page({items:[cell(0,0,"Activity")]}),null);});
