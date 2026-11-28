import test from "node:test";
import assert from "node:assert/strict";
import {collectVectorBoxes,vectorAnchorTiles,inVectorTiles} from "../lib/vector-paths.js";
import {findSymbolMatches} from "../lib/symbol-match.js";
import {scanCatalogue,makeTemplate} from "../lib/symbol-catalogue.js";
const OPS={save:10,restore:11,transform:12,stroke:20,fill:22,constructPath:91,paintFormXObjectBegin:74,paintFormXObjectEnd:75,beginGroup:76,endGroup:77,beginAnnotation:80,endAnnotation:81};
const path=b=>[OPS.stroke,[new Float32Array([0,0,0])],new Float32Array(b)];
test("compact vector paths respect viewport transform, nested form transforms and state",()=>{
 const list={fnArray:[OPS.constructPath,OPS.save,OPS.transform,OPS.constructPath,OPS.restore,OPS.paintFormXObjectBegin,OPS.constructPath,OPS.paintFormXObjectEnd,OPS.constructPath,OPS.beginAnnotation,OPS.constructPath,OPS.endAnnotation],argsArray:[path([10,10,20,20]),[],[2,0,0,2,40,0],path([0,0,5,5]),[],[[1,0,0,1,50,20],null],path([0,0,5,5]),[],path([0,0,200,5]),[],path([60,60,70,70]),[]]};
 const r=collectVectorBoxes(list,OPS,[1,0,0,-1,0,100],200,100);
 assert.deepEqual(r.boxes,[{x0:9,y0:79,x1:21,y1:91},{x0:39,y0:89,x1:51,y1:100},{x0:49,y0:74,x1:56,y1:81}]);
});
test("unsupported or unbalanced operator data fails closed to raster",()=>{
 assert.equal(collectVectorBoxes({fnArray:[OPS.restore],argsArray:[[]]},OPS,[1,0,0,1,0,0],100,100).boxes.length,0);
 assert.equal(collectVectorBoxes({fnArray:[OPS.constructPath],argsArray:[[[],[],[]]]},OPS,[1,0,0,1,0,0],100,100).boxes.length,0);
 assert.equal(vectorAnchorTiles([],100,100,15),null);
});
test("vector tile seeds cover compact path neighbourhood, not distant ink",()=>{
 const i=vectorAnchorTiles([{x0:15,y0:10,x1:30,y1:25}],160,90,15);
 assert.ok(i);
 assert.equal(inVectorTiles(i,22,17),true);
 assert.equal(inVectorTiles(i,140,80),false);
});
function raster(w,h,draw){
 const data=new Uint8ClampedArray(w*h*4).fill(255);
 draw((x,y)=>data.set([0,0,0,255],(y*w+x)*4));
 return {width:w,height:h,data};
}
function shape(ink,x,y){
 for(let i=0;i<15;i++){ink(x+i,y);ink(x,y+i);ink(x+14,y+i);ink(x+i,y+14);}
 for(let i=2;i<13;i++)ink(x+i,y+i);
}
const template=raster(19,19,ink=>shape(ink,2,2));
const target=raster(200,100,ink=>{shape(ink,15,10);shape(ink,140,60);for(let i=0;i<180;i++)ink(i,95);});
const settings={minSize:15,maxSize:15,threshold:.95};
test("assisted search confirms actual raster shape and reports omitted search anchors",async()=>{
 const result=await findSymbolMatches(target,template,{...settings,vectorBoxes:[{x0:15,y0:10,x1:30,y1:25}]});
 assert.equal(result.method,"vector-assisted");
 assert.ok(result.anchors<result.allInk);
 assert.equal(result.matches.length,1);
 assert.ok(Math.abs(result.matches[0].x-22.5/200)<.01);
 const full=await findSymbolMatches(target,template,settings);
 assert.equal(full.method,"raster");
 assert.equal(full.matches.length,2);
});
test("empty or non-intersecting vector seeds fall back to full raster",async()=>{
 const result=await findSymbolMatches(target,template,{...settings,vectorBoxes:[{x0:90,y0:20,x1:93,y1:23}]});
 assert.equal(result.method,"raster");
 assert.equal(result.matches.length,2);
});
test("catalogue preserves matching method and coverage diagnostics",async()=>{
 const t=makeTemplate(template,{...settings,id:"test",type:"signal",ref:"Synthetic"});
 const result=await scanCatalogue(target,[t],{vectorBoxes:[{x0:15,y0:10,x1:30,y1:25}]});
 assert.equal(result.method,"vector-assisted");
 assert.equal(result.matches.length,1);
 assert.ok(result.anchors<result.allInk);
});
