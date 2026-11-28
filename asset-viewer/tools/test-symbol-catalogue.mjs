import test from "node:test";
import assert from "node:assert/strict";
import {makeTemplate,parseCatalogue,scanCatalogue} from "../lib/symbol-catalogue.js";
function raster(w,h,draw){const data=new Uint8ClampedArray(w*h*4).fill(255);draw((x,y)=>data.set([0,0,0,255],(y*w+x)*4));return{width:w,height:h,data};}
function shape(ink,x,y){for(let i=0;i<15;i++){ink(x+i,y);ink(x,y+i);ink(x+14,y+i);ink(x+i,y+14);}for(let i=2;i<13;i++)ink(x+i,y+i);}
const template=()=>makeTemplate(raster(19,19,ink=>shape(ink,2,2)),{id:"sample",type:"whistle_board",ref:"Synthetic test",minSize:15,maxSize:15,threshold:.95});
test("catalogue round-trip and reject malformed masks",()=>{const t=template();assert.deepEqual(parseCatalogue(JSON.stringify({version:1,templates:[t]})),[t]);assert.throws(()=>parseCatalogue(JSON.stringify({version:1,templates:[{...t,mask:[1]}]})),/Invalid/);});
test("batch identifies two occurrences and suppresses duplicate same-family templates",async()=>{const t=template();const result=await scanCatalogue(raster(100,60,ink=>{shape(ink,15,10);shape(ink,67,33);}),[t,{...t,id:"other"}]);assert.equal(result.matches.length,2);assert.ok(result.matches.every(m=>m.type==="whistle_board"&&m.ref==="Synthetic test"));});
test("cancelled batch does not publish detections",async()=>{const c=new AbortController();c.abort();await assert.rejects(scanCatalogue(raster(25,25,ink=>shape(ink,3,3)),[template()],{signal:c.signal}),/cancelled/);});
