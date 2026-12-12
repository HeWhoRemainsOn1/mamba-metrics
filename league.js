/* Sleeper NBA league activity, read-only. Never reads or displays dynasty valuation totals. */
(() => {
"use strict";
const LEAGUE_ID="1343420484825411584";
const API="https://api.sleeper.app/v1";
const REFRESH_MS=5*60*1000;
const $=id=>document.getElementById(id);
const escape=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const state={league:null,users:[],rosters:[],matchups:[],transactions:[],picks:[],leg:1,updated:null,loading:false,timer:null,names:null,active:false};
let playerNamesAttempted=false;
const PLAYER_NAME_CACHE="mamba-metrics-sleeper-nba-names";
const norm=x=>String(x??"");
const formatInt=n=>Number(n||0).toLocaleString("en-US");
function setStatus(msg){$("league-status").textContent=msg;}
function safeDate(ms){const n=Number(ms);if(!n||!Number.isFinite(n))return "";return new Date(n).toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});}
async function get(route){const response=await fetch(API+route,{cache:"no-store",headers:{Accept:"application/json"}});if(!response.ok)throw new Error("Sleeper returned HTTP "+response.status);return response.json();}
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
function renderMatchups(){
 const root=$("league-matchups");root.replaceChildren();
 const groups=new Map();
 for(const x of state.matchups){const id=x.matchup_id;if(id===null||id===undefined)continue;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(x);}
 const ordered=[...groups.entries()].sort((a,b)=>Number(a[0])-Number(b[0]));
 if(!ordered.length){root.textContent="Matchup data is not available for this week.";return;}
 for(const [id,teams] of ordered){
  const el=document.createElement("div");el.className="matchup-pair";
  const title=document.createElement("small");title.textContent="MATCHUP "+id;el.append(title);
  for(const t of teams){
   const line=document.createElement("div");line.className="matchup-team";
   const name=document.createElement("span");name.textContent=teamLabel(t.roster_id);
   const pts=document.createElement("strong");
   if(Number(state.league?.settings?.game_mode)===1){pts.textContent="View in Sleeper";pts.className="sleeper-only-score";}
   else {const n=t.custom_points??t.points;pts.textContent=n!==null&&n!==undefined&&Number.isFinite(Number(n))?Number(n).toFixed(1):"—";}
   line.append(name,pts);el.append(line);
  }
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
function renderPicks(){
 const root=$("league-traded-picks");root.replaceChildren();
 const items=state.picks.slice().sort((a,b)=>Number(a.season)-Number(b.season)||Number(a.round)-Number(b.round));
 if(!items.length){root.textContent="No traded picks are reported.";return;}
 for(const p of items){const el=document.createElement("div");el.className="league-line league-pick";const info=document.createElement("span");info.textContent=p.season+" · Round "+p.round;const owners=document.createElement("span");owners.textContent=teamLabel(p.roster_id)+" → "+teamLabel(p.owner_id);el.append(info,owners);root.append(el);}
}
function render(){
 $("league-name").textContent=state.league?.name||"Mamba Mentality";
 $("league-week").textContent="Week "+state.leg;
 $("league-roster-count").textContent=state.rosters.length+" teams";
 $("league-transaction-count").textContent=state.transactions.filter(t=>t.status==="complete").length+" recent transactions";
 $("league-last-sync").textContent=state.updated?"Last refreshed: "+state.updated.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):"";
 renderStandings();renderMatchups();renderTransactions();renderPicks();
}
async function refresh(force=false){
 if(state.loading||(!force&&state.updated&&Date.now()-state.updated.getTime()<REFRESH_MS))return;
 state.loading=true;$("league-refresh").disabled=true;setStatus("Connecting to Sleeper…");
 try{
  const league=await get("/league/"+LEAGUE_ID);
  if(!league||league.sport!=="nba")throw new Error("This ID did not return an NBA league.");
  const leg=Math.max(1,Number(league.settings?.leg)||1);
  const routes=["/league/"+LEAGUE_ID+"/users","/league/"+LEAGUE_ID+"/rosters","/league/"+LEAGUE_ID+"/matchups/"+leg,"/league/"+LEAGUE_ID+"/traded_picks",...Array.from({length:4},(_,i)=>"/league/"+LEAGUE_ID+"/transactions/"+Math.max(1,leg-i))];
  const results=await Promise.allSettled(routes.map(get));
  const result=(i,fallback)=>results[i].status==="fulfilled"&&Array.isArray(results[i].value)?results[i].value:fallback;
  const users=result(0,[]),rosters=result(1,[]);
  if(!users.length||!rosters.length)throw new Error("League users or rosters were unavailable.");
  state.league=league;state.leg=leg;state.users=users;state.rosters=rosters;state.matchups=result(2,[]);state.picks=result(3,[]);
  const tx=new Map();for(let i=4;i<results.length;i++)for(const item of result(i,[])){if(item.transaction_id)tx.set(item.transaction_id,item);}
  state.transactions=[...tx.values()];state.updated=new Date();render();void loadPlayerNames();
  const failed=results.filter(x=>x.status!=="fulfilled").length;
  setStatus(failed?"Connected to Sleeper · Some league information was unavailable":"Connected to Sleeper · Read-only league activity");
 }catch(e){setStatus("Could not refresh Sleeper activity. "+e.message);if(!state.updated)$("league-last-sync").textContent="No league data loaded.";}
 finally{state.loading=false;$("league-refresh").disabled=false;}
}
function onViewChange(){const active=$("league")?.classList.contains("active");state.active=!!active;if(active)refresh();if(state.timer){clearInterval(state.timer);state.timer=null;}if(active)state.timer=setInterval(()=>{if(!document.hidden)refresh()},REFRESH_MS);}
function setup(){
 restorePlayerNames();
 $("league-refresh").addEventListener("click",()=>refresh(true));
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setTimeout(onViewChange,0)));
 window.addEventListener("visibilitychange",()=>{if(!document.hidden&&state.active)refresh();});
 onViewChange();
}
setup();
})();
