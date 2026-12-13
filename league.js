/* Sleeper NBA league activity, read-only. Never reads or displays dynasty valuation totals. */
(() => {
"use strict";
const LEAGUE_ID="1343420484825411584";
const API="https://api.sleeper.app/v1";
const REFRESH_MS=5*60*1000;
const $=id=>document.getElementById(id);
const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={league:null,users:[],rosters:[],transactions:[],leg:1,updated:null,loading:false,timer:null,names:null,active:false};
let playerNamesAttempted=false;
const PLAYER_NAME_CACHE="mamba-metrics-sleeper-nba-names";
const norm=x=>String(x??"");
const formatInt=n=>Number(n||0).toLocaleString("en-US");
function setStatus(msg){$("league-status").textContent=msg;}
function safeDate(ms){const n=Number(ms);if(!n||!Number.isFinite(n))return "";return new Date(n).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});}
async function get(route){
 for(let attempt=0;attempt<3;attempt++){
  try{
   const response=await fetch(API+route,{cache:"no-store",headers:{Accept:"application/json"}});
   if(!response.ok){
    const error=new Error("Sleeper returned HTTP "+response.status);
    if((response.status===429||response.status>=500)&&attempt<2){await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));continue;}
    throw error;
   }
   return await response.json();
  }catch(error){
   if(attempt<2&&error instanceof TypeError){await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));continue;}
   throw error;
  }
 }
}
function ownerById(userId){return state.users.find(u=>norm(u.user_id)===norm(userId));}
function rosterById(id){return state.rosters.find(r=>norm(r.roster_id)===norm(id));}
function teamLabel(rosterId){
 const roster=rosterById(rosterId);if(!roster)return "Roster "+norm(rosterId);
 const user=ownerById(roster.owner_id);
 const name=user?.metadata?.team_name||user?.display_name||("Roster "+norm(rosterId));
 return String(name);
}
function formatPlayer(id){return state.names?.[norm(id)]||"Player #"+norm(id);}
function totalPlayerCount(tx){return Object.keys(tx.adds||{}).length+Object.keys(tx.drops||{}).length;}
function summaryTransaction(tx){
 const teams=(tx.roster_ids||[]).map(teamLabel);
 const title=tx.type==="trade"?"Trade completed":tx.type==="waiver"?"Waiver processed":tx.type==="free_agent"?"Free-agent transaction":String(tx.type||"Transaction");
 const actions=[];
 for(const [id,rid] of Object.entries(tx.adds||{}))actions.push(teamLabel(rid)+" added "+formatPlayer(id));
 for(const [id,rid] of Object.entries(tx.drops||{}))actions.push(teamLabel(rid)+" dropped "+formatPlayer(id));
 for(const p of tx.draft_picks||[])actions.push(String(p.season)+" R"+p.round+" pick: "+teamLabel(p.previous_owner_id)+" → "+teamLabel(p.owner_id));
 if(!actions.length)actions.push(teams.length?teams.join(" ↔ "):"Completed");
 return {title,actions,when:safeDate(tx.status_updated||tx.created)};
}
function restorePlayerNames(){
 try{const obj=JSON.parse(localStorage.getItem(PLAYER_NAME_CACHE)||"null");
 if(obj&&obj.names&&typeof obj.names==="object"&&Date.now()-obj.saved<7*86400000)state.names=obj.names;}catch{}
}
async function loadPlayerNames(){
 if(playerNamesAttempted||!state.transactions.length)return;
 const needed=new Set();
 for(const tx of state.transactions){Object.keys(tx.adds||{}).forEach(id=>needed.add(id));Object.keys(tx.drops||{}).forEach(id=>needed.add(id));}
 if(!needed.size||[...needed].every(id=>state.names?.[id]))return;
 playerNamesAttempted=true;
 try{
  const directory=await get("/players/nba");
  const dict=directory&&typeof directory==="object"?(directory.players||directory):{};
  const resolved={...(state.names||{})};
  for(const id of needed){
   const p=dict[id];if(!p||typeof p!=="object")continue;
   const name=p.full_name||p.name||[p.first_name,p.last_name].filter(Boolean).join(" ");
   if(name)resolved[id]=String(name);
  }
  state.names=resolved;
  try{localStorage.setItem(PLAYER_NAME_CACHE,JSON.stringify({saved:Date.now(),names:resolved}));}catch{}
  if(state.active)renderTransactions();
 }catch{/* Sleeper player directory is optional: transaction feed remains usable without it. */}
}
function renderStandings(){
 const root=$("league-standings");root.replaceChildren();
 const all=state.rosters.map(r=>({id:r.roster_id,name:teamLabel(r.roster_id),wins:Number(r.settings?.wins||0),losses:Number(r.settings?.losses||0),ties:Number(r.settings?.ties||0)}));
 all.sort((a,b)=>b.wins-a.wins||a.losses-b.losses||a.name.localeCompare(b.name));
 for(let i=0;i<all.length;i++){
  const t=all[i],el=document.createElement("div");el.className="league-line";
  el.innerHTML='<span class="league-rank">'+(i+1)+'</span><strong>'+escape(t.name)+'</strong><span class="league-record">'+t.wins+'–'+t.losses+(t.ties?'–'+t.ties:"")+'</span>';
  root.append(el);
 }
}
function renderTransactions(){
 const root=$("league-transactions");root.replaceChildren();
 const items=state.transactions.filter(x=>x&&x.status==="complete").sort((a,b)=>Number(b.status_updated||b.created||0)-Number(a.status_updated||a.created||0)).slice(0,20);
 if(!items.length){root.textContent="No recent completed transactions were returned.";return;}
 for(const tx of items){
  const info=summaryTransaction(tx),el=document.createElement("div");el.className="league-event";
  const head=document.createElement("div");head.className="league-event-head";const title=document.createElement("strong");title.textContent=info.title;const when=document.createElement("small");when.textContent=info.when;head.append(title,when);el.append(head);
  const desc=document.createElement("div");desc.className="league-event-lines";
  for(const a of info.actions.slice(0,9)){const line=document.createElement("p");line.textContent=a;desc.append(line);}
  if(info.actions.length>9){const more=document.createElement("small");more.textContent="+"+(info.actions.length-9)+" more moves";desc.append(more);}
  el.append(desc);root.append(el);
 }
}
function renderDanielsTradeStatus(){
 const node=$("daniels-trade-status");if(!node)return;
 const crown=rosterById(1),phoshizzle=rosterById(2);
 const has=(roster,id)=>(roster?.players||[]).map(String).includes(String(id));
 const completed=state.transactions.some(tx=>tx?.type==="trade"&&tx.status==="complete"&&
   String(tx.adds?.["2449"])==="1"&&String(tx.adds?.["1713"])==="2"&&String(tx.adds?.["2306"])==="2"&&!(tx.draft_picks||[]).length);
 const moved=crown&&phoshizzle&&has(crown,"2449")&&!has(crown,"1713")&&!has(crown,"2306")&&has(phoshizzle,"1713")&&has(phoshizzle,"2306")&&!has(phoshizzle,"2449");
 const original=crown&&phoshizzle&&has(crown,"1713")&&has(crown,"2306")&&!has(crown,"2449")&&has(phoshizzle,"2449");
 if(completed){node.textContent="Confirmed: Sleeper records this exact trade as complete. Refresh the rosters if they have not updated yet.";}
 else if(moved){node.textContent="Roster movement verified: Daniels is on THE CROWN COLLECTOR and Dejounte + Kuminga are on PhoShizzle. The matching completed transaction is not in the fetched activity window.";}
 else if(original){node.textContent="Not yet verified: Sleeper still lists Dejounte Murray and Jonathan Kuminga on THE CROWN COLLECTOR, and Dyson Daniels on PhoShizzle. Accepted trades may still be processing.";}
 else if(crown&&phoshizzle){node.textContent="Not confirmed: Sleeper roster assignments differ from the expected completed trade. Check the transaction in Sleeper.";}
 else {node.textContent="Verification unavailable: no Sleeper roster data received. Refresh now to retry.";}
}
function render(){
 $("league-name").textContent=state.league?.name||"Mamba Mentality";
 $("league-week").textContent="Week "+state.leg;
 $("league-roster-count").textContent=state.rosters.length+" teams";
 $("league-transaction-count").textContent=state.transactions.filter(t=>t.status==="complete").length+" recent transactions";
 $("league-last-sync").textContent=state.updated?"Last refreshed: "+state.updated.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):"";
 renderStandings();renderTransactions();renderDanielsTradeStatus();
}
const LAST_GOOD_CACHE="mamba-metrics-sleeper-activity-v2";
function restoreActivity(){
 try{
  const saved=JSON.parse(localStorage.getItem(LAST_GOOD_CACHE)||"null");
  if(!saved||!Array.isArray(saved.rosters)||!Array.isArray(saved.transactions)||!Array.isArray(saved.users))return;
  if(!saved.time||Date.now()-saved.time>24*60*60*1000)return;
  state.league=saved.league||null;state.leg=saved.leg||1;
  state.users=saved.users;state.rosters=saved.rosters;state.transactions=saved.transactions;
  state.updated=new Date(saved.time);render();
  setStatus("Showing last saved league activity · Tap Refresh now for latest");
 }catch{}
}
function saveActivity(){try{
 localStorage.setItem(LAST_GOOD_CACHE,JSON.stringify({time:Date.now(),league:state.league,leg:state.leg,users:state.users,rosters:state.rosters,transactions:state.transactions}));
}catch{}}
async function refresh(force=false){
 if(state.loading||(!force&&state.updated&&Date.now()-state.updated.getTime()<REFRESH_MS))return;
 state.loading=true;$("league-refresh").disabled=true;setStatus("Refreshing league activity from Sleeper…");
 const base="/league/"+LEAGUE_ID;
 const notes=[];
 try{
  let league=state.league;
  try{
   const latest=await get(base);if(!latest||latest.sport!=="nba")throw new Error("Unexpected league data.");
   league=latest;
  }catch(e){if(!league){notes.push("League details: "+e.message);}else notes.push("Using saved league details");}
  const leg=Math.max(1,Number(league?.settings?.leg)||Number(state.leg)||1);
  const routes=[base+"/users",base+"/rosters",...Array.from({length:4},(_,i)=>base+"/transactions/"+Math.max(1,leg-i))];
  const results=await Promise.allSettled(routes.map(get));
  const arrayAt=i=>results[i].status==="fulfilled"&&Array.isArray(results[i].value)?results[i].value:null;
  const users=arrayAt(0),rosters=arrayAt(1);
  if(users)state.users=users;else notes.push("Team names unavailable");
  if(rosters)state.rosters=rosters;else notes.push("Rosters unavailable");
  const tx=new Map();
  let successfulWeeks=0;
  for(let i=2;i<results.length;i++){
   const data=arrayAt(i);
   if(!data){notes.push("Week "+Math.max(1,leg-(i-2))+" transactions unavailable");continue;}
   successfulWeeks++;
   for(const item of data)if(item&&item.transaction_id)tx.set(item.transaction_id,item);
  }
  if(successfulWeeks>0){state.transactions=[...tx.values()];}
  state.league=league;state.leg=leg;
  const received=!!users||!!rosters||successfulWeeks>0;
  if(!received)throw new Error("Sleeper could not return standings or transactions. Check internet access or try Refresh now.");
  state.updated=new Date();render();saveActivity();
  if(successfulWeeks>0)void loadPlayerNames();
  const count=state.transactions.filter(x=>x.status==="complete").length;
  setStatus(notes.length?"Sleeper partially loaded · "+count+" completed transactions · "+notes.join("; "):"Connected to Sleeper · "+count+" completed transactions");
 }catch(e){
  setStatus("Could not refresh Sleeper activity: "+e.message+(state.updated?" · Showing last loaded data":""));
  if(!state.updated)$("league-last-sync").textContent="Connection unsuccessful. Tap Refresh now to retry.";
 }finally{state.loading=false;$("league-refresh").disabled=false;}
}
function onViewChange(){const active=$("league")?.classList.contains("active");state.active=!!active;if(active)refresh();if(state.timer){clearInterval(state.timer);state.timer=null;}if(active)state.timer=setInterval(()=>{if(!document.hidden)refresh()},REFRESH_MS);}
function setup(){
 restorePlayerNames();
 restoreActivity();
 $("league-refresh").addEventListener("click",()=>refresh(true));
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setTimeout(onViewChange,0)));
 window.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.active)refresh();});
 onViewChange();
}
setup();
})();
