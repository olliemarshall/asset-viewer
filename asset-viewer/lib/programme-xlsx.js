import JSZip from "jszip";
import {buildProgrammeRegister} from "./programme-register.js";
const xml=s=>String(s??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const col=n=>{let s="";for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg="http://schemas.openxmlformats.org/package/2006/relationships";
const prolog='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const cell=(v,i,j)=>{const ref=col(j)+(i+1);return typeof v==="number"&&Number.isFinite(v)?'<c r="'+ref+'"><v>'+v+'</v></c>':'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+xml(String(v??"").slice(0,32767))+'</t></is></c>';};
function sheet(rows,widths){
 const last=col(rows[0].length-1)+rows.length;
 return prolog+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+last+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>cell(v,i,j)).join("")+'</row>').join("")+'</sheetData><autoFilter ref="A1:'+last+'"/></worksheet>';
}
export async function programmeWorkbook(result,{name,fingerprint}){
 const zip=new JSZip();
 const register=buildProgrammeRegister(result.activities);
 const sheets=[
 {name:"Activities",widths:[18,48,55,22,18,18,16,16,16,16,15,15,10,14,24,24,24,24,50,60],rows:[["Activity ID","Activity name","Inferred WBS path","Row type","Milestone code","Duration (source)","Start (ISO text)","Finish (ISO text)","BL1 Start (ISO text)","BL1 Finish (ISO text)","Start variance (calendar days)","Finish variance (calendar days)","PDF page","Source Y","Start source","Finish source","BL1 Start source","BL1 Finish source","Review","Original row"],...register.map(a=>[a.id,a.name,a.wbsPath,a.kind||"Candidate",a.milestone||"",a.duration,a.start,a.finish,a.baselineStart||"",a.baselineFinish||"",a.startVariance??"",a.finishVariance??"",a.page,a.sourceY,a.startRaw,a.finishRaw,a.baselineStartRaw||"",a.baselineFinishRaw||"",a.review,a.raw])]},
 {name:"Review warnings",widths:[12,60,90],rows:[["PDF page","Reason","Original row"],...result.warnings.map(w=>[w.page,w.reason,w.line])]},
 {name:"Provenance",widths:[28,95],rows:[["Field","Value"],["Source PDF",name],["SHA-256",fingerprint],["Engine","programme-register-1"],["WBS","Inferred printed indentation; not authoritative P6 WBS identifiers."],["Variance","Current date minus corresponding BL1 date in calendar days. Not working days or critical path delay."],["Layout",(result.layouts||[]).join(", ")],["Status","Unverified candidates; compare each row with the original PDF."],["Date convention","UK day/month/year for numeric dates; two-digit month-name years interpreted as 20xx and flagged; dates stored as ISO text. Raw dates retain scheduling suffixes."],["Scope","Text-layer tables with recognised activity, start and finish headers. No OCR, Gantt-bar interpretation, dependency reconstruction or date inference."],["Candidate count",result.activities.length],["Warning count",result.warningCount??result.warnings.length],["Warning detail",result.warningCount!==undefined?"Shared snapshot retains count only; review original source and import note.":"See Review warnings sheet."]]}
 ];
 zip.file("[Content_Types].xml",prolog+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>');
 zip.file("_rels/.rels",prolog+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 zip.file("xl/workbook.xml",prolog+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>');
 zip.file("xl/_rels/workbook.xml.rels",prolog+'<Relationships xmlns="'+pkg+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'</Relationships>');
 sheets.forEach((s,i)=>zip.file("xl/worksheets/sheet"+(i+1)+".xml",sheet(s.rows,s.widths)));
 return zip.generateAsync({type:"uint8array",compression:"DEFLATE"});
}
