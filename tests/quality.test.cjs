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
const calc=sourceInContext("app.js","getPickValue,idKey,originalPickKey,assetValue,calculate,validate,state,playerByName,assetText,searchKey,matchesSearch",data);
const pick=(year=2027,round=1,slot=0,owner="Waffle House",multiplier=1)=>({type:"pick",year,round,slot,owner,multiplier});
const player=name=>({type:"player",name});
function reset(){calc.state.a=[];calc.state.b=[];calc.state.spots.a=0;calc.state.spots.b=0;}

test("baseline: 305 entries including Nurkić and Duren, no public fantasy owners, unique names, model constants",()=>{
 assert.ok(data.players.length>=305);
 assert.equal(new Set(data.players.map(p=>p.name)).size,data.players.length);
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

// Retention baseline captured 2026-12-18. Explicitly review any legitimate removal.
const retainedPlayers=["Victor Wembanyama","Luka Dončić","Cooper Flagg","Alperen Şengün","Giannis Antetokounmpo","Nikola Jokić","Scottie Barnes","Jalen Johnson","Cade Cunningham","Franz Wagner","Cameron Boozer","Deni Avdija","Karl-Anthony Towns","Jayson Tatum","Anthony Davis","Shai Gilgeous-Alexander","Donovan Clingan","Bam Adebayo","Walker Kessler","Dyson Daniels","Darius Acuff Jr.","Tyrese Maxey","Stephon Castle","Ausar Thompson","Jamal Murray","Domantas Sabonis","Evan Mobley","Zion Williamson","Yaxel Lendeborg","Amen Thompson","Caleb Wilson","Keyonte George","Joel Embiid","Moussa Diabaté","Donovan Mitchell","Dylan Harper","AJ Dybantsa","VJ Edgecombe","Anthony Black","RJ Barrett","Cedric Coward","Jeremiah Fears","Darryn Peterson","Tyler Herro","Immanuel Quickley","Josh Giddey","Jalen Brunson","Naz Reid","Jaden McDaniels","Trae Young","Devin Booker","Austin Reaves","Jabari Smith Jr.","Jaylen Brown","Onyeka Okongwu","Jalen Smith","Brandon Miller","LaMelo Ball","Day’Ron Sharpe","Davion Mitchell","Kyshawn George","Derik Queen","Brandin Podziemski","Anthony Edwards","Tyrese Haliburton","Kel’el Ware","Michael Porter Jr.","Trey Murphy III","Jarrett Allen","Ajay Mitchell","Ace Bailey","Julius Randle","Pascal Siakam","Nickeil Alexander-Walker","Wendell Carter Jr.","Ty Jerome","Aday Mara","OG Anunoby","Ayo Dosunmu","Desmond Bane","Jonathan Kuminga","Stephen Curry","Isaiah Hartenstein","LeBron James","Darius Garland","Miles Bridges","Andrew Nembhard","Yves Missi","Alex Sarr","Brayden Burries","Paul Reed","Matas Buzelis","Collin Murray-Boyles","Lauri Markkanen","P.J. Washington","Kyrie Irving","Paul George","Christian Braun","Cam Spencer","Coby White","Devin Vassell","Brandon Ingram","Peyton Watson","Daniss Jenkins","Ja Morant","Ryan Rollins","Ivica Zubac","Jaxson Hayes","Jalen Suggs","Dejounte Murray","Jaime Jaquez Jr.","Saddiq Bey","De'Aaron Fox","Neemias Queta","James Harden","Damian Lillard","Zach Edey","Tari Eason","Meleek Thomas","Kevin Durant","Zach LaVine","Norman Powell","Rudy Gobert","Daniel Gafford","Jared McCain","Joan Beringer","Tre Jones","Jalen Duren","Fred VanVleet","Rui Hachimura","Toumani Camara","Myles Turner","Derrick White","Keaton Wagler","Jusuf Nurkić","Mikel Brown Jr.","Ja’Kobe Walter","Jakob Poeltl","Nolan Traore","Julian Champagnie","Isaiah Joe","Danny Wolf","Josh Hart","Payton Pritchard","Jalen Green","Khaman Maluach","Jamal Shead","Tristan da Silva","Keegan Murray","Terrence Shannon Jr.","Collin Gillespie","Precious Achiuwa","De’Anthony Melton","Morez Johnson Jr.","De’Andre Hunter","John Collins","Jrue Holiday","Tidjane Salaün","Egor Dëmin","Jordan Poole","Allen Graves","Sidy Cissoko","Aaron Wiggins","Taylor Hendricks","Aaron Gordon","Kyle Filipowski","Noah Clowney","Zaccharie Risacher","CJ McCollum","Nate Ament","Kingston Flemings","Tre Johnson","Brice Sensabaugh","Charles Bassey","Noa Essengue","Hugo González","Carter Bryant","Tyrese Proctor","Kasparas Jakučionis","Reed Sheppard","Jaylon Tyson","Jaylen Wells","Ronald Holland II","Isaiah Jackson","Christian Anderson","Ousmane Dieng","Gradey Dick","Zuby Ejiofor","Javon Small","Bilal Coulibaly","Bub Carrington","Scoot Henderson","Mo Bamba","Jarace Walker","Kyle Kuzma","Oso Ighodaro","Max Christie","Dillon Brooks","Dylan Cardwell","Isaiah Collier","Will Richard","Bones Hyland","Derrick Jones Jr.","Jordan Walsh","Cameron Johnson","Ryan Kalkbrenner","Ryan Dunn","Brook Lopez","Quentin Grimes","Bennett Stirtz","Braden Smith","Jabari Walker","Pelle Larsson","Sion James","Grayson Allen","Adem Bona","Karlo Matković","Walter Clayton Jr.","Duncan Robinson","Kobe Sanders","Emanuel Sharp","Nic Claxton","Jamison Battle","Robert Williams III","Sandro Mamukelashvili","Ryan Conwell","Naji Marshall","Kris Dunn","Isaiah Stewart","Trevon Brazile","Jake LaRavia","Ziaire Williams","Tyler Kolek","Kelly Oubre Jr.","Gui Santos","Quenton Jackson","Kris Murray","Aaron Nesmith","Jordan Goodwin","Mikal Bridges","Keldon Johnson","Keon Ellis","Miles McBride","Herbert Jones","Isaac Okoro","Josh Green","Baylor Scheierman","Micah Peavy","Jarred Vanderbilt","Corey Kispert","Collin Sexton","AJ Green","Deandre Ayton","Goga Bitadze","Anfernee Simons","Luguentz Dort","Klay Thompson","Alex Caruso","Brandon Williams","Malik Monk","Dennis Schröder","Marvin Bagley III","Patrick Williams","Bobby Portis Jr.","Jalen Slawson","Kevin Huerter","Draymond Green","Luka Garza","Obi Toppin","Josh Okogie","Trey Lyles","Mitchell Robinson","Landry Shamet","Jay Huff","Andrew Wiggins","Luke Kennard","Leaky Black","Matisse Thybulle","Kenrich Williams","Caleb Martin","Sam Merrill","Svi Mykhailiuk","Marcus Smart","Max Strus","Thomas Bryant","Larry Nance Jr.","Javonte Green","Moritz Wagner","Mario Hezonja","Dean Wade","Harrison Barnes","Bogdan Bogdanović","Sam Hauser","DeMar DeRozan","Gary Payton II","Luke Kornet","Jerami Grant","Al Horford","Jevon Carter","Andre Drummond","Royce O'Neale","Kentavious Caldwell-Pope","Nikola Vučević","Buddy Hield","Georges Niang"];
test('player retention: existing players cannot silently disappear',()=>{const names=new Set(data.players.map(p=>p.name));assert.deepEqual(retainedPlayers.filter(n=>!names.has(n)),[]);});
test('injury alerts refer to existing players',()=>{for(const name of Object.keys(data.playerAlerts||{}))assert.ok(calc.playerByName.has(name),'Unmatched injury alert: '+name);});

test("search normalization matches every accented player without changing canonical names or values",()=>{
 const accented=data.players.filter(p=>/\p{M}/u.test(p.name.normalize("NFD")));
 assert.ok(accented.length>=8);
 for(const p of accented){
  const plain=p.name.normalize("NFD").replace(/\p{M}/gu,"");
  assert.ok(calc.matchesSearch(calc.searchKey(plain),p.name));
  assert.ok(calc.matchesSearch(calc.searchKey(p.name),p.name));
  assert.ok(calc.matchesSearch(calc.searchKey("  "+plain.toUpperCase()+"  "),p.name));
  assert.equal(calc.playerByName.get(p.name),p);
  assert.equal(calc.assetValue(player(p.name)),p.value);
 }
 assert.equal(calc.searchKey("   "),"");
 assert.equal(calc.matchesSearch(calc.searchKey("no matching name"),"Egor Dëmin"),false);
});
test("offline shell precaches the same versioned app script as the HTML",()=>{
 const appScript=read("index.html").match(/<script src="(\.\/app\.js\?v=[^"]+)"/)[1];
 assert.ok(read("sw.js").includes("'"+appScript+"'"));
});

test("Sorber uses the documented distinct prospect calculation with no invented NBA production",()=>{
 const p=data.players.find(p=>p.name==="Thomas Sorber");assert.ok(p);
 assert.equal(p.valuationType,"prospect");assert.equal(p.rank,null);assert.equal(p.fppg,null);assert.equal(p.prospect.nbaGames,0);
 const comps=p.prospect.comparables;
 for(const c of comps)assert.equal(calc.playerByName.get(c.name).value,c.value);
 const mean=comps.reduce((sum,c)=>sum+c.value,0)/comps.length;
 assert.equal(mean,p.prospect.referenceValue);
 assert.equal(p.value,Math.round(mean*(1-p.prospect.discount)/p.prospect.roundTo)*p.prospect.roundTo);
 assert.equal(p.value,1800);assert.equal(calc.assetValue(player(p.name)),p.value);
 assert.equal(data.playerAlerts[p.name].status,"OUT");
 assert.equal(data.players.filter(p=>p.valuationType!=="prospect").length,306);
});

test("Kawhi is added using the recovered age-multiplier model and actual league scoring",()=>{
 const p=calc.playerByName.get("Kawhi Leonard");assert.ok(p);
 const m=p.modelCalculation;assert.equal(p.team,"TOR");assert.equal(p.age,35);assert.equal(p.valuationType,"model-calculated");
 const fp=m.games.reduce((s,g)=>s+Object.entries(m.scoring).reduce((v,[k,w])=>v+g[k]*w,0),0);
 assert.equal(fp,59.5);assert.equal(m.gp,2);assert.equal(p.fppg,fp/m.gp);
 const production=Math.max(0,(p.fppg-m.replacement)*Math.min(1,m.gp/m.sampleTarget))/m.maxAdjustedVAR*m.productionScale*m.ageMultiplier;
 assert.equal(p.value,Math.round(production+m.upsideRating*10+m.healthPoints+m.rolePoints+m.scarcityPoints));
 assert.equal(p.value,1902);assert.equal(calc.assetValue(player(p.name)),1902);
 assert.equal(data.playerAlerts[p.name].status,"OUT");
 assert.equal(p.rank,data.players.filter(q=>q.rank!==null&&q.value>p.value).length+1);
});
