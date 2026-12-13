/* DOM-level smoke tests for the actual PWA markup and event handlers. */
"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {JSDOM}=require("jsdom");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
function app(){
 const dom=new JSDOM(read("index.html"),{url:"https://example.test/mamba-metrics/",runScripts:"outside-only",pretendToBeVisual:true});
 const w=dom.window,doc=w.document;
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
 w.HTMLDialogElement.prototype.close=function(){this.open=false;};
 w.eval(read("data.js"));
 w.eval(read("app.js"));
 const $=id=>doc.getElementById(id);
 const click=selector=>{const node=doc.querySelector(selector);assert.ok(node,"Missing "+selector);node.click();};
 const input=(id,value)=>{const el=$(id);el.value=value;el.dispatchEvent(new w.Event("input",{bubbles:true}));};
 return {w,doc,$,click,input,close:()=>dom.window.close()};
}
test("initial mobile app renders rankings, trade totals and pick presets",t=>{
 const x=app();t.after(x.close);
 assert.match(x.$("dataset-count").textContent,/303 ranked players/);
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
 // Search diacritics require actual player name; find another distinctive single-word player.
 x.input("quick-b","Jokic");
 if(!x.$("quick-results-b").querySelector(".quick-option")) x.input("quick-b","Tatum");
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
