/* Regression tests against the actual production JavaScript, without altering valuation rules. */
"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
function sourceInContext(file,expose,data){
 let code=read(file);
 const original="setup();\n})();";
 assert.ok(code.includes(original),file+" test hook marker missing");
 code=code.replace(original,"globalThis.__test__={"+expose+"};\n})();");
 const context={window:{MAMBA_DATA:data},console,Map,Set,Math,Number,String,Array,JSON,Date,setTimeout,clearTimeout};
 vm.createContext(context);
 vm.runInContext(code,context,{filename:file,timeout:3000});
 return context.__test__;
}
const dataContext={window:{}};
vm.createContext(dataContext);
vm.runInContext(read("data.js"),dataContext,{filename:"data.js",timeout:3000});
const data=dataContext.window.MAMBA_DATA;
const calc=sourceInContext("app.js","getPickValue,idKey,originalPickKey,assetValue,calculate,validate,state,playerByName,assetText",data);
const pick=(year=2027,round=1,slot=0,owner="Waffle House",multiplier=1)=>({type:"pick",year,round,slot,owner,multiplier});
const player=name=>({type:"player",name});
function reset(){calc.state.a=[];calc.state.b=[];calc.state.spots.a=0;calc.state.spots.b=0;}

test("baseline: 305 entries including Nurkić and Duren, no public fantasy owners, unique names, model constants",()=>{
 assert.equal(data.players.length,305);
 assert.equal(new Set(data.players.map(p=>p.name)).size,305);
 assert.ok(data.players.every(p=>typeof p.value==="number"&&p.value>=0&&!Object.hasOwn(p,"owner")));
 assert.equal(data.baseYear,2027);assert.equal(data.annualRetention,.9);assert.equal(data.rosterCost,500);
});
test("draft picks: exact 1.01, round averages, annual retention and multiplier",()=>{
 assert.equal(calc.getPickValue(pick(2027,1,1)),5500);
 assert.equal(calc.getPickValue(pick(2027,1,0)),3521);
 assert.equal(calc.getPickValue(pick(2028,1,1)),4950);
 assert.equal(calc.getPickValue(pick(2027,2,1)),1700);
 assert.equal(calc.getPickValue(pick(2027,1,1,"Waffle House",.8)),4400);
 assert.equal(calc.getPickValue(pick(2027,1,1,"Waffle House",1.2)),6600);
 for(let year=2027;year<=2031;year++)for(let round=1;round<=3;round++)for(let slot=0;slot<=12;slot++){
  assert.ok(Number.isFinite(calc.getPickValue(pick(year,round,slot))),"invalid valued pick "+year+" "+round+" "+slot);
 }
});
test("draft picks: invalid year/round/slot/class strength rejected",()=>{
 const bad=[pick(2026),pick(2032),pick(2027,0),pick(2027,4),pick(2027,1,-1),pick(2027,1,13),pick(2027,1,1,"X",.75),pick(2027,1,1,"X",1.25)];
 for(const item of bad)assert.ok(Number.isNaN(calc.getPickValue(item)));
});
test("draft picks: different unknown owner picks are unique but duplicate origin is invalid",()=>{
 reset();calc.state.a=[pick(2027,1,0,"Applebee’s")];calc.state.b=[pick(2027,1,0,"Waffle House")];
 assert.equal(calc.validate(),"");
 calc.state.b=[pick(2027,1,0,"applebee’s")];
 assert.match(calc.validate(),/more than once/);
});
test("draft picks: known selection cannot be assigned twice across sides",()=>{
 reset();calc.state.a=[pick(2027,1,4,"Applebee’s")];calc.state.b=[pick(2027,1,4,"Waffle House")];
 assert.match(calc.validate(),/more than once/);
});
test("duplicate players rejected on either side",()=>{
 reset();const name=data.players[0].name;calc.state.a=[player(name)];calc.state.b=[player(name)];
 assert.match(calc.validate(),/more than once/);
});
test("unknown players and original owner validation",()=>{
 reset();calc.state.a=[player("Fictional Player")];calc.state.b=[pick()];
 assert.match(calc.validate(),/unrecognized player/);
 calc.state.a=[player(data.players[0].name)];calc.state.b=[pick(2027,1,0,"")];
 assert.match(calc.validate(),/original team/);
});
test("elite premium applies only to highest player, never to draft pick",()=>{
 reset();
 const elite=data.players.find(p=>p.value>=8000);
 assert.ok(elite);
 calc.state.a=[player(elite.name),pick(2027,1,1)];
 calc.state.b=[player(data.players[data.players.length-1].name)];
 const result=calc.calculate("a");
 const bonusRate=data.elitePremium.reduce((rate,[min,pct])=>elite.value>=min?pct:rate,0);
 assert.equal(result.premium,Math.round(elite.value*bonusRate));
 assert.equal(result.raw,elite.value+5500);
 reset();calc.state.a=[pick(2027,1,1)];calc.state.b=[player(data.players[0].name)];
 assert.equal(calc.calculate("a").premium,0);
});
test("roster cost applies to net extra incoming players, not picks",()=>{
 reset();const [a,b,c]=data.players.slice(0,3);
 calc.state.a=[player(a.name),player(b.name),pick(2027,2,0)];
 calc.state.b=[player(c.name)];
 assert.equal(calc.calculate("a").rosterCost,500);
 calc.state.spots.a=1;
 assert.equal(calc.calculate("a").rosterCost,0);
});
test("side-swap symmetry of adjusted totals when roster spots swap",()=>{
 reset();const [a,b,c]=data.players.slice(0,3);
 calc.state.a=[player(a.name),pick(2027,1,0)];
 calc.state.b=[player(b.name),player(c.name)];
 calc.state.spots.a=2;calc.state.spots.b=0;
 const beforeA=calc.calculate("a"),beforeB=calc.calculate("b");
 [calc.state.a,calc.state.b]=[calc.state.b,calc.state.a];
 [calc.state.spots.a,calc.state.spots.b]=[calc.state.spots.b,calc.state.spots.a];
 assert.deepEqual({...calc.calculate("a")}, {...beforeB});
 assert.deepEqual({...calc.calculate("b")}, {...beforeA});
});
test("league activity: no public matchups or draft pick transfer cards",()=>{
 const html=read("index.html"),league=read("league.js");
 assert.ok(html.includes('id="league-standings"')&&html.includes('id="league-transactions"'));
 assert.ok(!html.includes('id="league-matchups"')&&!html.includes('id="league-traded-picks"'));
 assert.ok(!html.includes('data-view="teams"'));
 assert.ok(!league.includes("/matchups/")&&!league.includes("/traded_picks"));
});
test("PWA offline shell includes the League Activity code",()=>{
 const sw=read("sw.js");
 assert.ok(sw.includes("'./league.js'"));
 assert.ok(sw.includes("'./data.js'"));
});

test("dated injury alert is separate from immutable valuation baseline",()=>{
 const alert=data.playerAlerts?.["Keldon Johnson"];
 assert.ok(alert,"Keldon alert missing");
 assert.equal(alert.status,"OUT");
 assert.equal(alert.reported,"2026-12-10");
 const keldon=data.players.find(p=>p.name==="Keldon Johnson");
 assert.ok(keldon);
 assert.equal(keldon.value,1763);
 assert.equal(calc.assetValue({type:"player",name:"Keldon Johnson"}),1763);
 assert.ok(read("app.js").includes("alertLabel(asset.name)"));
 assert.ok(read("index.html").includes("injury alerts are dated and not live"));
});

test("Nurkić is searchable with a model-calculated standalone value",()=>{const p=data.players.find(x=>x.name==="Jusuf Nurkić");assert.ok(p);assert.equal(p.team,"UTA");assert.equal(p.value,2421);assert.equal(Boolean(p.provisional),false);assert.equal(data.players.filter(x=>x.provisional).length,0);});

test("Duren is present and valued by baseline model",()=>{const p=calc.playerByName.get("Jalen Duren");assert.ok(p);assert.equal(Boolean(p.provisional),false);assert.equal(calc.assetValue(player("Jalen Duren")),2483);});
