import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Worker} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import {createCrmServer} from '../server.mjs';
import {lifecycleSummary} from '../src/lifecycle.mjs';
import {queueCases,queueMarkup} from '../src/queue.mjs';
import {rulesMarkup,setServerRules} from '../src/rules.mjs';
const listen=server=>new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+server.address().port));});
const stop=server=>new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
const get=async(base,path='workspace')=>(await fetch(base+'/api/'+path)).json();
const post=async(base,path,payload)=>{const r=await fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});return {status:r.status,data:await r.json()};};
const rule=(id,changes={})=>({id,enabled:true,wait:id==='reorder'?14:id==='checkout'?48:72,priority:id==='checkout'?'High':'Medium',close:id==='reorder'?'New order placed':'Purchase completed',...changes});
const cart=(id,h=72)=>({customerId:'sara',event:'Added to cart',eventId:id,elapsedHours:h});
const permit=(base,customerId='sara',purpose='support',channel='Email',granted=true)=>post(base,'contact-permissions',{customerId,purpose,channel,granted});
async function demo(fn){
 const server=createCrmServer({dbPath:':memory:'});const base=await listen(server);
 try{await fn(base);}finally{await stop(server);}
}
test('Live checkout and cart rules apply immediately at the exact boundary, with saved priority, without rewriting prior cases',()=>demo(async base=>{
  await permit(base);
  assert.equal((await post(base,'rules',rule('cart',{enabled:false,wait:36}))).status,200);
  assert.equal((await post(base,'demo-events',cart('blocked',100))).data.disposition,'not_due_or_disabled');
  await post(base,'rules',rule('cart',{wait:36,priority:'High'}));
  assert.equal((await post(base,'demo-events',cart('boundary',35.99999))).data.disposition,'not_due_or_disabled');
  const created=await post(base,'demo-events',cart('boundary',36));
  assert.equal(created.status,201);
  assert.equal(created.data.cases.find(c=>c.id===created.data.caseId).priority,'High');
  await post(base,'rules',rule('cart',{wait:1,priority:'Low'}));
  const ws=await get(base);
  assert.equal(ws.rules.find(x=>x.id==='cart').priority,'Low');
  assert.equal(ws.cases.find(c=>c.id===created.data.caseId).priority,'High');
  await post(base,'rules',rule('checkout',{wait:1,priority:'Low'}));
  const x={customerId:'sara',event:'Checkout started',eventId:'checkout-b',elapsedHours:0.99999};
  await post(base,'outcomes',{id:'sara',outcome:'close'});
  assert.equal((await post(base,'demo-events',x)).data.disposition,'not_due_or_disabled');
  const at=await post(base,'demo-events',{...x,elapsedHours:1});assert.equal(at.status,201);
  assert.equal(at.data.cases.find(c=>c.id===at.data.caseId).priority,'Low');
}));
test('Reorder category, minimum wait, enable flag and marketing consent all gate creation',()=>demo(async base=>{
  const e={customerId:'nima',event:'Order delivered',category:'Electronics',eventId:'r-new',elapsedHours:2400};
  assert.equal((await post(base,'demo-events',e)).data.disposition,'not_due_or_disabled');
  await post(base,'category-rules',{category:'Electronics',days:20});
  await post(base,'rules',rule('reorder',{wait:25,priority:'Low',enabled:false}));
  assert.equal((await post(base,'demo-events',e)).data.disposition,'not_due_or_disabled');
  await post(base,'rules',rule('reorder',{wait:25,priority:'Low'}));
  const at={...e,elapsedHours:600};
  assert.equal((await post(base,'demo-events',{...at,elapsedHours:599.99999})).data.disposition,'not_due_or_disabled');
  await post(base,'outcomes',{id:'nima',outcome:'close'});
  await permit(base,'nima','marketing','Email',false);await permit(base,'nima','marketing','Phone',false);
  await permit(base,'nima','support','Email',true);
  assert.equal((await post(base,'demo-events',at)).data.disposition,'no_permission');
  await permit(base,'nima','marketing','Phone',true);
  const added=await post(base,'demo-events',at);assert.equal(added.status,201);
  const c=added.data.cases.find(c=>c.id===added.data.caseId);
  assert.equal(c.priority,'Low');assert.deepEqual(c.permittedChannels,['Phone']);
  assert.equal((await post(base,'follow-ups',{id:c.id,channel:'Email',note:'Not permitted'})).status,403);
}));
test('Independent outcome observations do not imply each other or sales attribution; manual-close rule works',()=>demo(async base=>{
  await permit(base);await post(base,'rules',rule('cart',{close:'Closed manually'}));
  const created=await post(base,'demo-events',cart('manual-cart'));const id=created.data.caseId;
  assert.equal(queueCases(created.data.cases,created.data.followUps,'Needs follow-up').filter(c=>c.id===id).length,1);
  assert.equal((await post(base,'outcomes',{id,outcome:'reply'})).status,422);
  await post(base,'outcomes',{id,outcome:'return'});
  const contact=await post(base,'follow-ups',{id,channel:'Email',note:'Synthetic'});
  assert.equal(contact.data.followUps.find(x=>x.id===id).status,'Awaiting reply');
  assert.equal(lifecycleSummary(contact.data.cases,contact.data.followUps).returned,0);
  const replied=await post(base,'outcomes',{id,outcome:'reply'});
  assert.equal(replied.data.followUps.find(x=>x.id===id).status,'Replied');
  assert.equal(lifecycleSummary(replied.data.cases,replied.data.followUps).purchased,0);
  const bought=await post(base,'outcomes',{id,outcome:'purchase'});
  assert.equal(lifecycleSummary(bought.data.cases,bought.data.followUps).purchased,1);
  assert.equal(bought.data.followUps.find(x=>x.id===id).status,'Purchased');
  assert.ok(!queueCases(bought.data.cases,bought.data.followUps,'Closed').some(c=>c.id===id));
  assert.ok(queueCases(bought.data.cases,bought.data.followUps,'Purchased').some(c=>c.id===id));
  const closed=await post(base,'outcomes',{id,outcome:'close'});
  assert.equal(closed.data.followUps.find(x=>x.id===id).status,'Closed manually');
  const html=queueMarkup({leads:closed.data.cases,rows:closed.data.followUps,selected:closed.data.cases[0],filter:'Report',logging:false,apiMode:true});
  assert.match(html,/timing does not show causation/);assert.match(html,/Purchased/);assert.match(html,/Returned to site/);
}));
test('Invalid rule, API input, event identity and anonymous customers cannot change active cases',()=>demo(async base=>{
  await permit(base);
  assert.equal((await post(base,'rules',rule('fake'))).status,404);
  for(const changes of [{wait:0},{wait:1.5},{wait:'3'},{wait:9000},{priority:'Urgent'},{enabled:'false'},{close:'New order placed'}]){
    assert.equal((await post(base,'rules',rule('cart',changes))).status,422);
  }
  assert.equal((await post(base,'demo-events',null)).status,422);
  assert.equal((await post(base,'demo-events',{...cart('anon'),customerId:''})).status,404);
  assert.equal((await post(base,'demo-events',{...cart('bad'), elapsedHours:-1})).status,422);
  assert.equal((await post(base,'demo-events',{...cart('bad-kind'),event:'Product view'})).status,422);
  assert.equal((await post(base,'demo-events',{...cart('bad-event-array'),event:['Added to cart']})).status,422);
  assert.equal((await post(base,'demo-events',{...cart('category'),customerId:'nima',event:'Order delivered',category:'unknown'})).status,422);
  assert.equal((await (await fetch(base+'/api/rules',{method:'PUT'})).status),405);
  assert.equal((await fetch(base+'/api/rules',{method:'POST',body:'{}'})).status,415);
  assert.equal((await fetch(base+'/api/rules',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'})).status,400);
  assert.equal((await fetch(base+'/api/rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify('x'.repeat(8300))})).status,413);
  assert.equal((await fetch(base+'/api/rules',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.com'},body:'{}'})).status,403);
  await post(base,'demo-events',cart('locked',40));
  assert.equal((await post(base,'demo-events',{...cart('locked'),customerId:'arman'})).status,409);
  assert.equal((await get(base)).cases.length,3);
}));
test('A legacy SQLite database migrates without losing follow-ups; settings survive server restart',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'crm-engine-')),dbPath=join(dir,'demo.sqlite');
 const db=new DatabaseSync(dbPath);
 db.exec("CREATE TABLE cases(id TEXT PRIMARY KEY,name TEXT,priority TEXT,reason TEXT,event TEXT,age TEXT); CREATE TABLE follow_ups(case_id TEXT PRIMARY KEY REFERENCES cases(id),channel TEXT,note TEXT,created_at TEXT); INSERT INTO cases VALUES('sara','Sara Ahmadi','High','Legacy reason','Checkout started','2 days ago'); INSERT INTO follow_ups VALUES('sara','Email','Saved before migration','2026-12-01T10:00:00Z');");db.close();
 let server=createCrmServer({dbPath});
 try{
  let base=await listen(server);assert.equal((await get(base)).followUps[0].note,'Saved before migration');
  await post(base,'rules',rule('checkout',{enabled:false,wait:9,priority:'Low'}));
  await post(base,'category-rules',{category:'Electronics',days:45});
  await permit(base,'sara','support','Phone',false);
  await stop(server);server=createCrmServer({dbPath});base=await listen(server);
  const ws=await get(base);
  assert.equal(ws.followUps[0].note,'Saved before migration');assert.equal(ws.schedule.Electronics,45);
  assert.equal(ws.rules.find(r=>r.id==='checkout').wait,9);assert.equal(ws.rules.find(r=>r.id==='checkout').enabled,false);
  assert.deepEqual(ws.cases.find(c=>c.id==='sara').permittedChannels,['Email']);
 }finally{if(server.listening)await stop(server);fsCleanup(dir,dbPath);}
});
test('Simultaneous events across two isolated server workers create only one open case',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'crm-race-')),dbPath=join(dir,'demo.sqlite');
 const init=createCrmServer({dbPath});const root=await listen(init);await permit(root);await stop(init);
 const workerPath=new URL('../server.mjs',import.meta.url).href;
 const spawn=()=>{const w=new Worker(
  "const {parentPort,workerData}=require('node:worker_threads');import(workerData.file).then(({createCrmServer})=>{const s=createCrmServer({dbPath:workerData.dbPath});s.listen(0,'127.0.0.1',()=>parentPort.postMessage('http://127.0.0.1:'+s.address().port));});",
  {eval:true,workerData:{file:workerPath,dbPath}});return {w,url:new Promise((ok,fail)=>{w.once('message',ok);w.once('error',fail);})};};
 const nodes=[spawn(),spawn()];
 try{
  const bases=await Promise.all(nodes.map(x=>x.url));
  const output=await Promise.all(Array.from({length:18},(_,i)=>post(bases[i%2],'demo-events',cart(i<10?'shared-id':'parallel-'+i))));
  assert.equal(output.filter(o=>o.status===201).length,1);
  assert.ok(output.every(o=>[200,201].includes(o.status)));
  assert.equal(new Set(output.map(o=>o.data.caseId)).size,1);
  const ws=await get(bases[0]);assert.equal(ws.cases.filter(c=>c.customerId==='sara'&&c.event==='Added to cart').length,1);
 }finally{await Promise.all(nodes.map(n=>n.w.terminate()));fsCleanup(dir,dbPath);}
});
test('Existing rule editor renders server state and enabled controls without changing the preview baseline',()=>{
 setServerRules([{...rule('checkout',{wait:9,enabled:false}),title:'Checkout unfinished',editor:'Edit checkout rule',trigger:'Checkout started',unit:'hours',phrase:'after checkout starts'}]);
 const html=rulesMarkup(true);assert.match(html,/data-live-rules/);assert.match(html,/name="enabled" value="Off"/);assert.match(html,/name="wait" value="9"/);
 assert.doesNotMatch(rulesMarkup(false),/data-live-rules/);
});
function fsCleanup(dir,file){unlinkSync(file);rmdirSync(dir);}

