/* DOM-level smoke tests for the actual PWA markup and event handlers. */
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
function app(initialStorage={}){
 const dom=new JSDOM(read("index.html"),{url:"https://example.test/mamba-metrics/",runScripts:"outside-only",pretendToBeVisual:true});
 const w=dom.window,doc=w.document;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 for(const [key,value] of Object.entries(initialStorage))w.localStorage.setItem(key,String(value));
 w.eval(read("data.js"));
 w.eval(read("app.js"));
 const $=id=>doc.getElementById(id);
 const click=selector=>{const node=doc.querySelector(selector);assert.ok(node,"Missing "+selector);node.click();};
 const input=(id,value)=>{const el=$(id);el.value=value;el.dispatchEvent(new w.Event("input",{bubbles:true}));};
 return {w,doc,$,click,input,close:()=>dom.window.close()};
}
test("initial mobile app renders rankings, trade totals and pick presets",t=>{
 const x=app();t.after(x.close);
 assert.match(x.$("dataset-count").textContent,/306 ranked players/);
 assert.equal(x.$("total-a").textContent,"0");
 assert.equal(x.$("total-b").textContent,"0");
 const presets=[...x.doc.querySelectorAll("[data-preset-year]")].map(b=>b.textContent.trim());
 assert.deepEqual(presets,["2027 1st","2027 2nd","2027 3rd","2028 1st","2028 2nd","2028 3rd","2029 1st","2029 2nd","2029 3rd"]);
});
test("quick add, duplicate rejection, swap, undo and reset work together",t=>{
 const x=app();t.after(x.close);
 x.input("quick-a","Wembanyama");
 assert.ok(x.$("quick-results-a").querySelector(".quick-option"));
 x.click("#quick-results-a .quick-option");
 assert.match(x.$("assets-a").textContent,/Victor Wembanyama/);
 x.input("quick-b","Wembanyama");
 x.click("#quick-results-b .quick-option");
 assert.ok(!x.$("assets-b").textContent.includes("Victor Wembanyama"),"duplicate not rejected");
 x.input("quick-b","Doncic");
 assert.match(x.$("quick-results-b").textContent,/Luka Dončić/);
 x.click("#quick-results-b .quick-option");
 const second=x.$("assets-b").textContent;
 x.click("#swap-trade");
 assert.match(x.$("assets-b").textContent,/Victor Wembanyama/);
 assert.equal(x.$("assets-a").textContent,second);
 x.click("#undo-trade");
 assert.match(x.$("assets-a").textContent,/Victor Wembanyama/);
 x.click("#reset-trade");
 assert.equal(x.$("total-a").textContent,"0");
 assert.equal(x.$("total-b").textContent,"0");
});
test("draft pick preset and owner entry validate and save to local storage",t=>{
 const x=app();t.after(x.close);
 x.click('[data-add="a"][data-type="pick"]');
 x.click('[data-preset-year="2028"][data-preset-round="2"]');
 assert.equal(x.$("pick-year").value,"2028");
 assert.equal(x.$("pick-round").value,"2");
 x.$("pick-owner").value="Applebee’s";
 x.$("pick-owner").dispatchEvent(new x.w.Event("change",{bubbles:true}));
 x.click("#confirm-pick");
 assert.match(x.$("assets-a").textContent,/2028 2nd/);
 assert.match(x.$("assets-a").textContent,/Applebee/);
 const stored=x.w.localStorage.getItem("mamba-metrics-trade-2026-12-12");
 assert.ok(stored&&stored.includes("Applebee"));
 x.click('[data-add="b"][data-type="pick"]');
 x.click('[data-preset-year="2028"][data-preset-round="2"]');
 x.$("pick-owner").value="Applebee’s";
 x.$("pick-owner").dispatchEvent(new x.w.Event("change",{bubbles:true}));
 x.click("#confirm-pick");
 assert.match(x.$("dialog-error").textContent,/already included/);
});
test("live league area only contains standings and recent transactions",t=>{
 const x=app();t.after(x.close);
 x.click('[data-view="league"]');
 assert.ok(x.$("league-standings")&&x.$("league-transactions"));
 assert.ok(!x.$("league-matchups")&&!x.$("league-traded-picks"));
});

test("Sleeper transactions display even when roster metadata is unavailable",async t=>{
 const x=app();t.after(x.close);
 const responses={
  "/league/1343420484825411584":{sport:"nba",name:"Mamba Mentality",settings:{leg:8}},
  "/league/1343420484825411584/users":[],
  "/league/1343420484825411584/rosters":[],
  "/league/1343420484825411584/transactions/8":[{transaction_id:"tx-1",status:"complete",type:"free_agent",adds:{"100":1},drops:{},roster_ids:[1],created:Date.now()}],
  "/league/1343420484825411584/transactions/7":[],
  "/league/1343420484825411584/transactions/6":[],
  "/league/1343420484825411584/transactions/5":[],
  "/players/nba":{"100":{full_name:"Test Player"}}
 };
 x.w.fetch=async url=>{
  const pathname=new URL(String(url)).pathname.replace("/v1","");
  if(!Object.hasOwn(responses,pathname))throw Error("Unexpected Sleeper request "+pathname);
  return {ok:true,status:200,json:async()=>responses[pathname]};
 };
 x.w.eval(read("league.js"));
 x.click('[data-view="league"]');
 await new Promise(resolve=>setTimeout(resolve,110));
 const status=x.$("league-status").textContent;
 assert.match(status,/Connected to Sleeper/i);
 assert.match(x.$("league-transactions").textContent,/free-agent transaction/i);
 assert.match(x.$("league-transactions").textContent,/Test Player/);
 assert.match(x.$("league-transaction-count").textContent,/1 recent transaction/);
});


test("Daniels trade preset loads two-for-one without modifying player values",t=>{
 const x=app();t.after(x.close);
 x.click("#load-daniels-trade");
 assert.match(x.$("assets-a").textContent,/Dyson Daniels/);
 assert.match(x.$("assets-b").textContent,/Dejounte Murray/);
 assert.match(x.$("assets-b").textContent,/Jonathan Kuminga/);
 assert.match(x.$("total-a").textContent,/4,874/);
 assert.match(x.$("total-b").textContent,/5,487/);
 assert.ok(x.$("daniels-trade-status"));
});


test("first-view notices persist and expire after 24 hours without hiding transaction history",t=>{
 const current=Date.now();
 const oldTrade="mamba-metrics-notice-seen-trade-daniels-1437844491217162240";
 const recentInjury="mamba-metrics-notice-seen-injury-keldon-2026-12-10";
 const x=app({[oldTrade]:current-25*60*60*1000,[recentInjury]:current-2*60*60*1000});t.after(x.close);
 const trade=x.doc.querySelector('.view.active [data-notice-id="trade-daniels-1437844491217162240"]');
 const injury=x.doc.querySelector('.view.active [data-notice-id="injury-keldon-2026-12-10"]');
 assert.equal(trade.hidden,true);
 assert.equal(injury.hidden,false);
 assert.equal(Number(x.w.localStorage.getItem(recentInjury)),current-2*60*60*1000);
 assert.ok(x.$("daniels-trade-status"),"the completed trade remains in league activity data");
});
test("new trade notice starts its 24-hour clock on first actual view",t=>{
 const x=app();t.after(x.close);
 const key="mamba-metrics-notice-seen-trade-daniels-1437844491217162240";
 assert.ok(Number(x.w.localStorage.getItem(key))>0);
 assert.equal(x.doc.querySelector('.view.active [data-notice-id="trade-daniels-1437844491217162240"]').hidden,false);
});

test("Nurkić appears without provisional label in search and rankings",t=>{const x=app();t.after(x.close);x.input("quick-a","Nurki");assert.match(x.$("quick-results-a").textContent,/Nurkić/);assert.doesNotMatch(x.$("quick-results-a").textContent,/PROVISIONAL/);});

test("Duren is searchable and selectable",t=>{const x=app();t.after(x.close);x.input("quick-a","Duren");assert.match(x.$("quick-results-a").textContent,/Jalen Duren/);x.click("#quick-results-a .quick-option");assert.match(x.$("assets-a").textContent,/Jalen Duren/);assert.match(x.$("total-a").textContent,/1,983/); x.$("spots-a").value="1"; x.$("spots-a").dispatchEvent(new x.w.Event("input",{bubbles:true})); assert.match(x.$("total-a").textContent,/2,483/);});

test("accent-insensitive searches work in both quick-adds, player dialog and rankings",t=>{
 const x=app();t.after(x.close);
 const cases=[
  ["Egor Demin","Egor Dëmin"],["Luka Doncic","Luka Dončić"],
  ["Nikola Jokic","Nikola Jokić"],["Alperen Sengun","Alperen Şengün"],
  ["Jusuf Nurkic","Jusuf Nurkić"],["Dennis Schroder","Dennis Schröder"],
  ["Hugo Gonzalez","Hugo González"],["Nikola Vucevic","Nikola Vučević"]
 ];
 for(const [plain,canonical] of cases){
  const p=x.w.MAMBA_DATA.players.find(p=>p.name===canonical);
  assert.ok(p,canonical+" missing");
  const formatted=p.value.toLocaleString("en-US");
  for(const query of [plain,canonical,canonical.normalize("NFD"),"  "+plain.toUpperCase()+"  "]){
   for(const side of ["a","b"]){
    x.input("quick-"+side,query);
    const option=[...x.$("quick-results-"+side).querySelectorAll(".quick-option")].find(el=>el.querySelector("strong").textContent===canonical);
    assert.ok(option,query+" not found in quick "+side);
    assert.equal(option.querySelector("b").textContent,formatted);
   }
   x.click('[data-add="a"][data-type="player"]');
   x.input("player-search",query);
   const choice=[...x.$("player-options").querySelectorAll(".player-choice")].find(el=>el.querySelector("strong").textContent===canonical);
   assert.ok(choice,query+" not found in player dialog");
   assert.equal(choice.querySelector("span").textContent,formatted);
   x.$("asset-dialog").close();
   x.input("rank-search",query);
   const row=[...x.$("rank-list").querySelectorAll(".rank-item")].find(el=>el.querySelector(".rank-name").textContent===canonical);
   assert.ok(row,query+" not found in rankings");
   assert.equal(row.querySelector(".rank-value").firstChild.textContent,formatted);
  }
 }
 x.input("quick-a","Egor Demin");
 x.click("#quick-results-a .quick-option");
 assert.match(x.$("assets-a").textContent,/Egor Dëmin/);
 x.input("spots-a","1");
 const egor=x.w.MAMBA_DATA.players.find(p=>p.name==="Egor Dëmin");
 assert.equal(x.$("total-a").textContent,egor.value.toLocaleString("en-US"));
 x.input("quick-b","Egor Dëmin");
 x.click("#quick-results-b .quick-option");
 assert.doesNotMatch(x.$("assets-b").textContent,/Egor Dëmin/);
 const saved=JSON.parse(x.w.localStorage.getItem("mamba-metrics-trade-"+x.w.MAMBA_DATA.snapshotDate));
 assert.equal(saved.a[0].name,"Egor Dëmin");
 assert.equal(saved.b.length,0);
});

test("Sorber is searchable, selectable and explicitly distinguished from ranked NBA production",t=>{
 const x=app();t.after(x.close);
 assert.match(x.$("dataset-count").textContent,/306 ranked players · 1 prospect/);
 for(const side of ["a","b"]){
  x.input("quick-"+side,"Thomas Sorber");
  const r=x.$("quick-results-"+side).textContent;
  assert.match(r,/Thomas Sorber/);assert.match(r,/PROSPECT ESTIMATE/);
  assert.match(r,/1,800/);assert.match(r,/OUT/);
 }
 x.click('[data-add="a"][data-type="player"]');
 x.input("player-search","Sorber");
 assert.match(x.$("player-options").textContent,/PROSPECT ESTIMATE/);
 x.click("#player-options .player-choice");
 assert.match(x.$("assets-a").textContent,/Thomas Sorber/);
 assert.match(x.$("assets-a").textContent,/PROSPECT ESTIMATE/);
 x.input("spots-a","1");assert.equal(x.$("total-a").textContent,"1,800");
 x.click("#quick-results-b .quick-option");
 assert.doesNotMatch(x.$("assets-b").textContent,/Thomas Sorber/);
 x.input("rank-search","Sorber");
 assert.match(x.$("rank-list").textContent,/No NBA FPPG/);
 assert.match(x.$("rank-list").textContent,/PROSPECT ESTIMATE/);
 assert.doesNotMatch(x.$("rank-list").textContent,/#null|0\.00 FPPG/);
 assert.equal(x.$("rank-list").querySelector(".rank-num").textContent,"—");
});

test("Kawhi is searchable in both sides, dialog and rankings and keeps his computed value",t=>{
 const x=app();t.after(x.close);
 for(const side of ["a","b"]){
  x.input("quick-"+side,"Kawhi Leonard");
  assert.match(x.$("quick-results-"+side).textContent,/Kawhi Leonard/);
  assert.match(x.$("quick-results-"+side).textContent,/OUT/);
  assert.match(x.$("quick-results-"+side).textContent,/1,902/);
 }
 x.click('[data-add="a"][data-type="player"]');x.input("player-search","Kawhi");
 assert.match(x.$("player-options").textContent,/Kawhi Leonard/);
 x.click("#player-options .player-choice");x.input("spots-a","1");
 assert.equal(x.$("total-a").textContent,"1,902");
 x.input("rank-search","Leonard");assert.match(x.$("rank-list").textContent,/29.75 FPPG/);
 assert.match(x.$("rank-list").textContent,/Left knee surgery/);
});
