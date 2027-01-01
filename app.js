/* Mamba Metrics v2.0 PWA preview — V1.0 fixed valuation rules. No analytics or external APIs. */
(() => {
"use strict";
const data = window.MAMBA_DATA;
const $=id=>document.getElementById(id);
if(!data || !Array.isArray(data.players)) { document.body.insertAdjacentText("afterbegin","Player data is missing."); return; }
const players=data.players;
// Normalize search text only; keep canonical names and valuation records untouched.
const searchKey=text=>text.trim().normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase();
const matchesSearch=(query,...fields)=>fields.some(field=>searchKey(field).includes(query));
// Transient notices expire 24 hours after first viewing on this device.
// Keep notice expiry independent of Sleeper transaction history or player values.
const NOTICE_LIFETIME=24*60*60*1000;
const noticeTimers=new Map();
const noticeFirstSeen=new Map();
function showExpiringNotice(el){
 if(!el)return;
 const id=el.getAttribute("data-notice-id");if(!id)return;
 const key="mamba-metrics-notice-seen-"+id;
 let first=noticeFirstSeen.get(key);
 if(first===undefined){
  try{const stored=Number(localStorage.getItem(key));if(stored>0&&Number.isFinite(stored))first=stored;}catch{}
  if(first===undefined){first=Date.now();try{localStorage.setItem(key,String(first));}catch{}}
  noticeFirstSeen.set(key,first);
 }
 const remaining=NOTICE_LIFETIME-(Date.now()-first);
 el.hidden=remaining<=0;
 if(noticeTimers.has(el))clearTimeout(noticeTimers.get(el));
 if(remaining>0)noticeTimers.set(el,setTimeout(()=>{el.hidden=true;noticeTimers.delete(el);},remaining));
}
function showActiveNotices(){
 if(document.hidden)return;
 document.querySelectorAll(".view.active [data-notice-id]").forEach(showExpiringNotice);
}
window.MAMBA_NOTICE={showActiveNotices};

const playerAlerts=data.playerAlerts||{};
const alertFor=name=>playerAlerts[name]||null;
const alertLabel=name=>{const a=alertFor(name);if(!a)return "";return " · "+a.status+" ("+a.reported+")"+(a.reason?" — "+a.reason:"")+(a.status!=="RETURNED"?" · Expected return: "+(a.expectedReturn||"Unknown"):"")+(a.valuationReview?" · Dynasty review flagged":"");};
const isProspect=p=>p?.valuationType==="prospect";
const isRecovery=p=>p?.valuationType==="injury-recovery";
const provisionalLabel=p=>isProspect(p)?" · PROSPECT ESTIMATE":isRecovery(p)?" · INJURY-RECOVERY ESTIMATE":p?.provisional?" · PROVISIONAL ESTIMATE":"";
const rankLabel=p=>p.rank==null?"—":"#"+p.rank;
const productionLabel=p=>p.fppg==null?(isRecovery(p)?"No 2026–27 FPPG":"No NBA FPPG"):p.fppg.toFixed(2)+" FPPG";
const playerByName=new Map(players.map(p=>[p.name,p]));
const $all=(selector)=>Array.from(document.querySelectorAll(selector));
const value=n=>Number(n).toLocaleString("en-US");
const escapeHTML=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={a:[],b:[],spots:{a:0,b:0},rankSearch:"",rankPos:"",rankPage:0,side:"a",assetType:"player"};
const HISTORY_LIMIT=30;
const history=[];
let quickActive={a:-1,b:-1};
const MAX_ASSETS=8;
let installPrompt=null,toastTimeout=null;
function notify(message){const el=$("toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove("show"),3000);}
function snapshot(){return {a:state.a.map(x=>({...x})),b:state.b.map(x=>({...x})),spots:{...state.spots}};}
function persist(){try{localStorage.setItem("mamba-metrics-trade-"+data.snapshotDate,JSON.stringify(snapshot()));}catch{}}
function remember(){history.push(snapshot());if(history.length>HISTORY_LIMIT)history.shift();$("undo-trade").disabled=false;}
function commit(){persist();render();}
function restore(trade){state.a=trade.a;state.b=trade.b;state.spots=trade.spots;$("spots-a").value=state.spots.a;$("spots-b").value=state.spots.b;commit();}
function undo(){if(!history.length)return;restore(history.pop());$("undo-trade").disabled=history.length===0;notify("Last edit undone");}
function loadSaved(){try{
 const raw=JSON.parse(localStorage.getItem("mamba-metrics-trade-"+data.snapshotDate)||"null");
 if(!raw||!Array.isArray(raw.a)||!Array.isArray(raw.b)||raw.a.length>8||raw.b.length>8||!raw.spots)return;
 const all=[...raw.a,...raw.b];if(!all.every(x=>x&&((x.type==="player"&&playerByName.has(x.name))||(x.type==="pick"&&x.owner&&Number.isFinite(getPickValue(x))))))return;
 const ids=all.map(idKey),owners=all.filter(x=>x.type==="pick").map(originalPickKey);
 if(new Set(ids).size!==ids.length||new Set(owners).size!==owners.length)return;
 state.a=raw.a;state.b=raw.b;
 state.spots={a:Math.max(0,Math.min(30,Number(raw.spots.a)||0)),b:Math.max(0,Math.min(30,Number(raw.spots.b)||0))};
 $("spots-a").value=state.spots.a;$("spots-b").value=state.spots.b;
 }catch{}}
function clearQuick(side){$("quick-results-"+side).replaceChildren();$("quick-results-"+side).hidden=true;$("quick-"+side).setAttribute("aria-expanded","false");quickActive[side]=-1;}
function quickMatches(side){const q=searchKey($("quick-"+side).value);if(!q)return [];return players.filter(p=>matchesSearch(q,p.name,...(p.aliases||[]))).slice(0,7);}
function addPlayer(side,name){if(state[side].length>=MAX_ASSETS){notify("Maximum eight assets per team");return false;}
 if([...state.a,...state.b].some(x=>x.type==="player"&&x.name===name)){notify("That player is already in this trade");return false;}
 if(!playerByName.has(name))return false;remember();state[side].push({type:"player",name});commit();return true;}
function renderQuick(side){
 const box=$("quick-results-"+side),matches=quickMatches(side);box.replaceChildren();quickActive[side]=-1;
 if(!matches.length){clearQuick(side);return;}
 for(const p of matches){const option=document.createElement("button");option.className="quick-option";option.type="button";option.setAttribute("role","option");option.innerHTML='<div><strong>'+escapeHTML(p.name)+'</strong><small>'+escapeHTML(p.team)+' · '+escapeHTML(p.positions)+escapeHTML(alertLabel(p.name)+provisionalLabel(p))+'</small></div><b>'+value(p.value)+'</b>';
 option.addEventListener("click",()=>{if(addPlayer(side,p.name)){$("quick-"+side).value="";clearQuick(side);$("quick-"+side).focus();}});
 box.append(option);}
 box.hidden=false;$("quick-"+side).setAttribute("aria-expanded","true");
}
function getPickValue(p){
 const year=Number(p.year),round=Number(p.round),slot=Number(p.slot),factor=Number(p.multiplier);
 if(!Number.isInteger(year)||year<2027||year>2031||![1,2,3].includes(round)||!Number.isInteger(slot)||slot<0||slot>12||!Number.isFinite(factor)||factor<.8||factor>1.2)return NaN;
 let base=slot===0?data.draft.reduce((sum,row)=>sum+row[round-1],0)/12:data.draft[slot-1][round-1];
 return Math.round(Math.min(10000,base*Math.pow(data.annualRetention,year-data.baseYear)*factor));
}
function idKey(p){if(p.type==="player")return "P:"+p.name.trim().toLocaleLowerCase();return p.slot>0?"S:"+p.year+":"+p.round+":"+p.slot:"O:"+p.year+":"+p.round+":"+p.owner.trim().toLocaleLowerCase();}
function originalPickKey(p){return p.type==="pick"?p.year+":"+p.round+":"+p.owner.trim().toLocaleLowerCase():"";}
function validate(){
 if(!state.a.length||!state.b.length)return "Select at least one asset on each side.";
 const all=[...state.a,...state.b],ids=new Set(),owners=new Set();
 for(const asset of all){
  if(asset.type==="player"&&!playerByName.has(asset.name))return "An unrecognized player was selected.";
  if(asset.type==="pick"&&(!asset.owner||!asset.owner.trim()))return "Enter the original team for every draft pick.";
  if(asset.type==="pick"&&!Number.isFinite(getPickValue(asset)))return "One or more draft picks have invalid details.";
  const key=idKey(asset);if(ids.has(key))return "A player or selection appears more than once.";ids.add(key);
  if(asset.type==="pick"){const orig=originalPickKey(asset);if(owners.has(orig))return "The same original team's year/round pick appears more than once.";owners.add(orig);}
 }
 return "";
}
function assetValue(asset){return asset.type==="player"?(playerByName.get(asset.name)?.value||0):getPickValue(asset);}
function calculate(side){
 const a=state[side],b=state[side==="a"?"b":"a"];
 const raw=a.reduce((sum,x)=>sum+assetValue(x),0);
 const top=Math.max(0,...a.filter(x=>x.type==="player").map(assetValue));
 let premiumPct=0;for(const [minimum,pct] of data.elitePremium)if(top>=minimum)premiumPct=pct;
 const premium=Math.round(top*premiumPct);
 const inbound=a.filter(x=>x.type==="player").length,outbound=b.filter(x=>x.type==="player").length;
 const rosterCost=Math.max(0,inbound-outbound-state.spots[side])*data.rosterCost;
 return {raw,premium,rosterCost,total:Math.max(0,raw+premium-rosterCost)};
}
function assetText(asset){if(asset.type==="player")return asset.name;const rd=asset.round===1?"1st":asset.round===2?"2nd":"3rd";return asset.year+" "+(asset.slot===0?rd+" (unknown)":"Pick "+asset.round+"."+String(asset.slot).padStart(2,"0"))+" ("+asset.owner+")";}
function renderAssets(side){
 const el=$("assets-"+side);el.replaceChildren();
 if(!state[side].length){const empty=document.createElement("div");empty.className="empty";empty.textContent="No assets selected yet";el.append(empty);}
 for(let i=0;i<state[side].length;i++){
  const asset=state[side][i],row=document.createElement("div");row.className="asset";
  const left=document.createElement("div"),name=document.createElement("div"),detail=document.createElement("div");
  name.className="asset-name";name.textContent=assetText(asset);
  detail.className="asset-detail";detail.textContent=asset.type==="player"?[playerByName.get(asset.name)?.team,playerByName.get(asset.name)?.positions].filter(Boolean).join(" · ")+alertLabel(asset.name)+provisionalLabel(playerByName.get(asset.name)):"Class multiplier: "+Number(asset.multiplier).toFixed(2);
  left.append(name,detail);
  const right=document.createElement("div");right.className="asset-right";
  const score=document.createElement("strong");score.textContent=value(assetValue(asset));
  const remove=document.createElement("button");remove.className="icon-button";remove.type="button";remove.textContent="×";remove.setAttribute("aria-label","Remove "+assetText(asset));remove.addEventListener("click",()=>{remember();state[side].splice(i,1);commit();});
  right.append(score,remove);row.append(left,right);el.append(row);
 }
 $all('[data-add="'+side+'"]').forEach(el=>el.disabled=state[side].length>=MAX_ASSETS);
}
function render(){
 renderAssets("a");renderAssets("b");
 const a=calculate("a"),b=calculate("b"),error=validate();
 for(const [side,c] of [["a",a],["b",b]]){
  $("total-"+side).textContent=value(c.total);
  $("breakdown-"+side).textContent="Raw "+value(c.raw)+" · Elite +"+value(c.premium)+" · Roster −"+value(c.rosterCost);
  $("result-"+side).textContent=value(c.total);
  $("result-"+side+"-sub").textContent=state[side].length+" assets · Adjusted total";
  const detail=$("explain-"+side);detail.replaceChildren();
  for(const [label,points] of [["Raw asset value",c.raw],["Elite player bonus",c.premium],["Roster adjustment",-c.rosterCost],["Adjusted total",c.total]]){
   const row=document.createElement("div");row.className="explain-line";
   const title=document.createElement("span");title.textContent=label;
   const amount=document.createElement("strong");amount.textContent=(points<0?"−":label==="Elite player bonus"?"+":"")+value(Math.abs(points));
   row.append(title,amount);detail.append(row);
  }
 }
 const sum=a.total+b.total;$("bar-a").style.width=(sum?100*a.total/sum:50)+"%";
 $("bar-b").style.width=(sum?100*b.total/sum:50)+"%";
 $("validation").textContent=error;
 const gap=Math.abs(a.total-b.total);
 const pct=Math.max(a.total,b.total)>0?100*gap/Math.max(a.total,b.total):0;
 $("difference").textContent=error?"—":pct.toFixed(1)+"%";
 $("gap-points").textContent=error?"—":value(gap);
 const labels=[[5,"Excellent balance"],[10,"Fair trade"],[15,"Slight advantage"],[20,"Review recommended"],[30,"Significant advantage"],[Infinity,"Heavily lopsided"]];
 $("verdict-title").textContent=error?"Add valid assets to both sides":labels.find(([limit])=>pct<=limit)[1];
 const favored=a.total===b.total?"Neither side receives more value":a.total>b.total?"Team A receives more value":"Team B receives more value";
 $("verdict-detail").textContent=error?"Fix the validation message to get an assessment.":favored+" · "+value(gap)+" adjusted-point gap";
 $("copy-trade").disabled=!!error;$("share-trade").disabled=!!error;
}
function report(){
 const a=calculate("a"),b=calculate("b"),pct=100*Math.abs(a.total-b.total)/Math.max(a.total,b.total);
 return ["MAMBA METRICS — DYNASTY TRADE","Data snapshot: "+data.snapshotDate,"","Team A receives:",...state.a.map(x=>"• "+assetText(x)+(x.type==="player"?alertLabel(x.name)+provisionalLabel(playerByName.get(x.name)):"")+" — "+value(assetValue(x))),"Adjusted total: "+value(a.total),"","Team B receives:",...state.b.map(x=>"• "+assetText(x)+(x.type==="player"?alertLabel(x.name)+provisionalLabel(playerByName.get(x.name)):"")+" — "+value(assetValue(x))),"Adjusted total: "+value(b.total),"","Trade difference: "+pct.toFixed(1)+"%",$("verdict-title").textContent,"Assessment: "+$("verdict-detail").textContent,"","Advisory only. Injury alerts are dated, manually maintained, and do not alter baseline values. Confirm current status and pick ownership."].join("\n");
}
async function copyResult(){try{await navigator.clipboard.writeText(report());notify("Trade copied to clipboard");}catch{notify("Copy unavailable in this browser");}}
async function shareResult(){if(navigator.share){try{await navigator.share({title:"Mamba Metrics trade",text:report()});}catch(e){if(e.name!=="AbortError")notify("Sharing unavailable");}}else await copyResult();}
function openAssetDialog(side,type){
 if(state[side].length>=MAX_ASSETS){notify("Maximum eight assets per side");return;}
 state.side=side;state.assetType=type;$("dialog-title").textContent=type==="player"?"Add player to Team "+side.toUpperCase():"Add draft pick to Team "+side.toUpperCase();
 $("player-fields").hidden=type!=="player";$("pick-fields").hidden=type!=="pick";$("dialog-error").textContent="";
 if(type==="player"){$("player-search").value="";renderPlayerOptions("");}
 else{loadPickPrefs();setPickMode("unknown");$("pick-class").value="1";estimatePick();}
 $("asset-dialog").showModal();if(type==="player")$("player-search").focus();
}
function renderPlayerOptions(query){
 const q=searchKey(query),box=$("player-options");box.replaceChildren();
 const filtered=players.filter(p=>matchesSearch(q,p.name,p.team,...(p.aliases||[]))).slice(0,35);
 if(!filtered.length){box.textContent="No matching players";return;}
 for(const p of filtered){const button=document.createElement("button");button.type="button";button.className="player-choice";button.innerHTML="<div><strong>"+escapeHTML(p.name)+"</strong><div class='rank-sub'>"+escapeHTML(p.positions)+" · "+escapeHTML(p.team)+" · "+rankLabel(p)+escapeHTML(alertLabel(p.name)+provisionalLabel(p))+"</div></div><span>"+value(p.value)+"</span>";
  button.addEventListener("click",()=>{const next={type:"player",name:p.name};if([...state.a,...state.b].some(x=>x.type==="player"&&x.name===p.name)){$("dialog-error").textContent="That player is already in this trade.";return;}if(addPlayer(state.side,p.name))$("asset-dialog").close();});
  box.append(button);
 }
}
const OWNER_NAMES=["Waffle House","THE CROWN COLLECTOR","Shake Shack","Jayson TaintYum","Team ethansmethan13","Team ShaDo07","All I See Is GREEN BEANS","Texas Roadhouse","Applebee’s","SabrinaDa3PointWitch","One Man Mike","PhoShizzle"];
const PICK_PREF_KEY="mamba-metrics-pick-preferences";
function populatePickOwners(){
 const select=$("pick-owner");for(const name of OWNER_NAMES){const option=document.createElement("option");option.value=name;option.textContent=name;select.append(option);}
 const other=document.createElement("option");other.value="__other__";other.textContent="Other / renamed team…";select.append(other);
}
function getPickMode(){return document.querySelector('input[name="pick-mode"]:checked')?.value||"unknown";}
function setPickMode(mode){const input=document.querySelector('input[name="pick-mode"][value="'+mode+'"]');if(input)input.checked=true;
 $("pick-slot-row").hidden=mode!=="specific";$("pick-slot").value=mode==="specific"?"1":"0";estimatePick();}
function pickOwner(){return $("pick-owner").value==="__other__"?$("pick-other-owner").value.trim():$("pick-owner").value;}
function toggleOtherOwner(){$("pick-other-row").hidden=$("pick-owner").value!=="__other__";estimatePick();}
function loadPickPrefs(){let prefs={year:"2027",owner:""};try{prefs={...prefs,...JSON.parse(localStorage.getItem(PICK_PREF_KEY)||"{}")};}catch{}
 $("pick-year").value=[2027,2028,2029,2030,2031].includes(+prefs.year)?String(prefs.year):"2027";
 $("pick-round").value="1";$("pick-slot").value="0";
 $("pick-owner").value=OWNER_NAMES.includes(prefs.owner)?prefs.owner:prefs.owner?"__other__":"";
 $("pick-other-owner").value=OWNER_NAMES.includes(prefs.owner)?"":prefs.owner||"";toggleOtherOwner();
}
function savePickPrefs(pick){try{localStorage.setItem(PICK_PREF_KEY,JSON.stringify({year:pick.year,owner:pick.owner}));}catch{}}
function highlightPreset(){
 const year=$("pick-year").value,round=$("pick-round").value,unknown=getPickMode()==="unknown";
 document.querySelectorAll("[data-preset-year]").forEach(btn=>{const active=unknown&&btn.dataset.presetYear===year&&btn.dataset.presetRound===round;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));});
}
function estimatePick(){
 const p={type:"pick",year:+$("pick-year").value,round:+$("pick-round").value,slot:getPickMode()==="unknown"?0:+$("pick-slot").value,multiplier:+$("pick-class").value};
 const rd=p.round===1?"1st":p.round===2?"2nd":"3rd";
 const owner=pickOwner();$("pick-preview-name").textContent=p.year+" "+(p.slot===0?rd+" (unknown)":"Pick "+p.round+"."+String(p.slot).padStart(2,"0"))+(owner?" ("+owner+")":"");
 $("pick-class-label").textContent=p.multiplier.toFixed(2)+"×";
 $("pick-estimate").textContent=Number.isFinite(getPickValue(p))?"Estimated pick value: "+value(getPickValue(p)):"Check the multiplier (0.80–1.20).";
 highlightPreset();
}
function confirmPick(){
 const p={type:"pick",year:+$("pick-year").value,round:+$("pick-round").value,slot:getPickMode()==="unknown"?0:+$("pick-slot").value,owner:pickOwner(),multiplier:+$("pick-class").value};
 if(!p.owner){$("dialog-error").textContent="Choose the original team for this pick.";return;}
 if(!Number.isFinite(getPickValue(p))){$("dialog-error").textContent="Check year, round, slot, and multiplier.";return;}
 if([...state.a,...state.b].some(x=>idKey(x)===idKey(p)||originalPickKey(x)===originalPickKey(p))){$("dialog-error").textContent="This selection or original team's pick is already included.";return;}
 if(state[state.side].length>=MAX_ASSETS){$("dialog-error").textContent="Maximum eight assets per side.";return;}
 remember();state[state.side].push(p);savePickPrefs(p);$("asset-dialog").close();commit();
}
let rankingPageSize=40;
function renderRankings(){
 const q=searchKey(state.rankSearch),pos=state.rankPos;
 const selected=players.filter(p=>(!pos||p.positions.split(" ").includes(pos))&&(!q||matchesSearch(q,p.name,p.team,p.positions,...(p.aliases||[]))));
 const totalPages=Math.max(1,Math.ceil(selected.length/rankingPageSize));state.rankPage=Math.min(Math.max(0,state.rankPage),totalPages-1);
 const box=$("rank-list");box.replaceChildren();
 const frag=document.createDocumentFragment();
 for(const p of selected.slice(state.rankPage*rankingPageSize,(state.rankPage+1)*rankingPageSize)){
  const item=document.createElement("div");item.className="rank-item";item.innerHTML='<span class="rank-num">'+rankLabel(p)+'</span><div class="rank-info"><div class="rank-name">'+escapeHTML(p.name)+'</div><div class="rank-sub">'+escapeHTML(p.team)+' · '+escapeHTML(p.positions)+' · Age '+p.age+escapeHTML(alertLabel(p.name)+provisionalLabel(p))+'</div></div><div class="rank-value">'+value(p.value)+'<small>'+escapeHTML(productionLabel(p))+'</small></div>';frag.append(item);
 }
 box.append(frag);$("rank-page").textContent=(selected.length?(state.rankPage+1):0)+" / "+totalPages+" · "+selected.length+" players";$("rank-prev").disabled=state.rankPage===0;$("rank-next").disabled=state.rankPage>=totalPages-1;
}
function renderPicks(){
 const year=+$("picks-year").value,round=+$("picks-round").value,box=$("picks-list");box.replaceChildren();
 const values=[0,...Array.from({length:12},(_,i)=>i+1)];
 for(const slot of values){const score=getPickValue({year,round,slot,multiplier:1});
 const div=document.createElement("div");div.className="rank-item";div.innerHTML='<div class="rank-info"><div class="rank-name">'+(slot?round+"."+String(slot).padStart(2,"0"):"Unknown selection")+'</div><div class="rank-sub">'+year+' · Round '+round+'</div></div><div class="rank-value">'+value(score)+'</div>';box.append(div);}
}
function setup(){
 $("snapshot-date").textContent="Snapshot: "+data.snapshotDate;const prospects=players.filter(isProspect).length,recoveries=players.filter(isRecovery).length;$("dataset-count").textContent=(players.length-prospects-recoveries)+" ranked players"+(prospects?" · "+prospects+" prospect"+(prospects===1?"":"s"):"")+(recoveries?" · "+recoveries+" recovery estimate"+(recoveries===1?"":"s"):"");
 const yearOptions=Array.from({length:5},(_,i)=>'<option value="'+(2027+i)+'">'+(2027+i)+'</option>').join("");
 $("pick-year").innerHTML=yearOptions;$("picks-year").innerHTML=yearOptions;
 $("pick-slot").insertAdjacentHTML("beforeend",Array.from({length:12},(_,i)=>'<option value="'+(i+1)+'">Pick '+(i+1)+'</option>').join(""));
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>{document.querySelectorAll("[data-view]").forEach(x=>x.classList.remove("active"));btn.classList.add("active");document.querySelectorAll(".view").forEach(el=>el.classList.toggle("active",el.id===btn.dataset.view));}));
 document.querySelectorAll("[data-add]").forEach(btn=>btn.addEventListener("click",()=>openAssetDialog(btn.dataset.add,btn.dataset.type)));
 $("load-daniels-trade").addEventListener("click",()=>{
  const a=["Dyson Daniels"],b=["Dejounte Murray","Jonathan Kuminga"];
  if(![...a,...b].every(n=>playerByName.has(n))){notify("Trade preset unavailable in this player snapshot");return;}
  remember();state.a=a.map(name=>({type:"player",name}));state.b=b.map(name=>({type:"player",name}));
  state.spots={a:0,b:0};$("spots-a").value=0;$("spots-b").value=0;
  commit();notify("Completed Daniels trade loaded · verified Dec 13, 2026");
 });
 $("load-booker-trade")?.addEventListener("click",()=>{
  const a=["Devin Booker","Trey Murphy III"],b=["Lauri Markkanen","Isaiah Hartenstein"];
  if(![...a,...b].every(n=>playerByName.has(n))){notify("Trade preset unavailable in this player snapshot");return;}
  remember();state.a=a.map(name=>({type:"player",name}));state.b=[...b.map(name=>({type:"player",name})),{type:"pick",year:2027,round:2,slot:0,owner:"THE CROWN COLLECTOR",multiplier:1}];
  state.spots={a:0,b:0};$("spots-a").value=0;$("spots-b").value=0;
  commit();notify("Completed Booker and Murphy trade loaded");
 });
 $("reset-trade").addEventListener("click",()=>{if(!state.a.length&&!state.b.length)return;remember();state.a=[];state.b=[];state.spots={a:0,b:0};$("spots-a").value=0;$("spots-b").value=0;commit();});
 $("swap-trade").addEventListener("click",()=>{remember();[state.a,state.b]=[state.b,state.a];[state.spots.a,state.spots.b]=[state.spots.b,state.spots.a];$("spots-a").value=state.spots.a;$("spots-b").value=state.spots.b;commit();notify("Trade sides swapped");});
 $("undo-trade").addEventListener("click",undo);
 for(const side of ["a","b"]){const field=$("quick-"+side);
  field.addEventListener("input",()=>renderQuick(side));
  field.addEventListener("keydown",e=>{const box=$("quick-results-"+side),choices=[...box.querySelectorAll(".quick-option")];if(!choices.length)return;
   if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();quickActive[side]=(quickActive[side]+(e.key==="ArrowDown"?1:-1)+choices.length)%choices.length;choices.forEach((x,i)=>x.classList.toggle("focused",i===quickActive[side]));}
   else if(e.key==="Enter"){e.preventDefault();choices[quickActive[side]>=0?quickActive[side]:0].click();}
   else if(e.key==="Escape"){clearQuick(side);}
  });
  field.addEventListener("blur",()=>{setTimeout(()=>{if(!box.contains(document.activeElement))clearQuick(side);},120);});
 }
 for(const side of ["a","b"]){$("spots-"+side).addEventListener("focus",()=>{remember();});$("spots-"+side).addEventListener("input",e=>{const n=Number(e.target.value);state.spots[side]=Number.isFinite(n)?Math.max(0,Math.min(30,Math.floor(n))):0;commit();});}
 $("player-search").addEventListener("input",e=>renderPlayerOptions(e.target.value));
 populatePickOwners();
 ["pick-year","pick-round","pick-slot","pick-class"].forEach(id=>$(id).addEventListener("input",estimatePick));
 $("pick-owner").addEventListener("change",toggleOtherOwner);
 $("pick-other-owner").addEventListener("input",estimatePick);
 document.querySelectorAll('input[name="pick-mode"]').forEach(input=>input.addEventListener("change",()=>setPickMode(input.value)));
 document.querySelectorAll("[data-preset-year]").forEach(btn=>btn.addEventListener("click",()=>{$("pick-year").value=btn.dataset.presetYear;$("pick-round").value=btn.dataset.presetRound;setPickMode("unknown");$("dialog-error").textContent="";}));
 $("confirm-pick").addEventListener("click",confirmPick);
 $("copy-trade").addEventListener("click",copyResult);$("share-trade").addEventListener("click",shareResult);
 $("rank-search").addEventListener("input",e=>{state.rankSearch=e.target.value;state.rankPage=0;renderRankings();});
 $("rank-pos").addEventListener("change",e=>{state.rankPos=e.target.value;state.rankPage=0;renderRankings();});
 $("rank-prev").addEventListener("click",()=>{state.rankPage--;renderRankings();});
 $("rank-next").addEventListener("click",()=>{state.rankPage++;renderRankings();});
 $("picks-year").addEventListener("change",renderPicks);$("picks-round").addEventListener("change",renderPicks);
 const rules=[["Year range","2027–2031"],["Class multiplier","0.80–1.20"],["Pick annual retention","90%"],["Unknown pick slot","Average of 12 selections"],["Elite premium","3% at 6,000 · 5% at 7,000 · 8% at 8,000 · 10% at 9,000"],["Elite premium applies to","Top player only, not picks"],["Roster space cost","500 per net extra player beyond free spots"],["Trade difference","Gap ÷ larger adjusted total"],["Assessment tiers","≤5% excellent, ≤10% fair, ≤15% slight, ≤20% review, ≤30% significant, >30% heavily lopsided"]];
 $("rules").innerHTML=rules.map(([k,v])=>'<div class="rule-row"><span>'+escapeHTML(k)+'</span><span>'+escapeHTML(v)+'</span></div>').join("");
 loadSaved();render();renderRankings();renderPicks();
 showActiveNotices();
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setTimeout(showActiveNotices,0)));
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)showActiveNotices();});
 if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js",{scope:"./"}).catch(()=>{}));
 window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("install").hidden=false;});
 $("install").addEventListener("click",async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("install").hidden=true;});
 window.addEventListener("appinstalled",()=>{$("install").hidden=true;notify("Mamba Metrics installed");});
}
setup();
})();
