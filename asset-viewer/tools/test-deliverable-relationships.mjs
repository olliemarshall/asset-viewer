import test from "node:test";
import assert from "node:assert/strict";
import {relationshipState,deliveryRelationshipSummary} from "../lib/deliverable-relationships.js";
const d={id:"d1",status:"open",details:{revision:"P02"}};
const issue={id:"i1",kind:"idc",status:"open",version:2,details:{idc_minute:true}};
const l={deliverable_id:"d1",deliverable_revision:"P02",record_id:"i1",target_version:1,relation:"issue"};
test("open issue and changed record are independent review flags",()=>{
 assert.deepEqual(relationshipState(l,d,issue),{historical:false,unavailable:false,changed:true,unresolved:true,attention:true});
 assert.equal(relationshipState(l,d,{...issue,status:"closed"}).unresolved,false);
 assert.equal(relationshipState(l,d,{...issue,status:"deferred"}).unresolved,true);
 assert.equal(relationshipState(l,d,{...issue,status:"note"}).unresolved,false);
 assert.equal(relationshipState(l,d,{...issue,status:"withdrawn"}).unavailable,true);
});
test("historical and removed links do not count as current evidence",()=>{
 const links=[l,{...l,deliverable_revision:"P01"},{...l,removed_at:"2026-11-28"},{deliverable_id:"d1",deliverable_revision:"P02",drawing_id:"p1",relation:"design"},{...l,deliverable_id:"other"}];
 const map=new Map([["i1",issue],["p1",{id:"p1",upload_status:"ready"}]]);
 assert.deepEqual(deliveryRelationshipSummary(links,map,d),{design:1,unresolved:1,changed:1,unavailable:0,historical:1});
});
test("missing target is never treated as available evidence",()=>{
 assert.equal(relationshipState(l,d,undefined).unavailable,true);
 assert.equal(deliveryRelationshipSummary([l],new Map(),d).unavailable,1);
});
