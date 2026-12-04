import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCrmServer} from '../server.mjs';
const stop=server=>new Promise((ok,fail)=>server.close(e=>e?fail(e):ok()));
const listen=server=>new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+server.address().port))});
test('Local API validates and stores a checkout follow-up across server restarts',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'smart-crm-test-')),dbPath=join(dir,'demo.sqlite');
 let server=createCrmServer({dbPath});
 try{
  let base=await listen(server);
  const post=(payload)=>fetch(base+'/api/follow-ups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const outcome=(payload)=>fetch(base+'/api/outcomes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const read=async()=>{const r=await fetch(base+'/api/workspace');assert.equal(r.status,200);return r.json()};
  const first=await read();assert.equal(first.cases[0].id,'sara');assert.equal(first.followUps.length,0);
  assert.equal((await post({id:'sara',channel:'Phone',note:' '})).status,422);
  assert.equal((await post({id:'missing',channel:'Phone',note:'Sample'})).status,404);
  const ok=await post({id:'sara',channel:'Phone',note:' Sample call '});
  assert.equal(ok.status,201);assert.equal((await ok.json()).followUps[0].status,'Awaiting reply');
  assert.equal((await outcome({id:'arman',outcome:'reply'})).status,422);
  const reply=await outcome({id:'sara',outcome:'reply'});assert.equal(reply.status,201);assert.equal((await reply.json()).followUps[0].status,'Replied');
  assert.equal((await outcome({id:'sara',outcome:'return'})).status,201);
  assert.equal((await outcome({id:'sara',outcome:'return'})).status,409);
  assert.equal((await outcome({id:'arman',outcome:'purchase'})).status,201);
  assert.equal((await post({id:'arman',channel:'Phone',note:'Already purchased'})).status,422);
  const duplicate=await post({id:'sara',channel:'Phone',note:'Do not replace'});assert.equal(duplicate.status,409);
  await stop(server);server=createCrmServer({dbPath});base=await listen(server);
  const latest=await read();assert.equal(latest.followUps.length,1);assert.equal(latest.followUps[0].note,'Sample call');assert.equal(latest.followUps[0].status,'Replied');assert.ok(latest.cases.find(c=>c.id==='sara').events.return);assert.ok(latest.cases.find(c=>c.id==='arman').events.purchase);
 }finally{if(server.listening)await stop(server);unlinkSync(dbPath);rmdirSync(dir);}
});

test('Category timing is stored and used for new and existing demo candidates',async()=>{
 const server=createCrmServer({dbPath:':memory:'});const base=await listen(server);
 const post=(path,payload)=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 try{
  const c={customerId:'nima',event:'Order delivered',category:'Electronics',elapsedHours:336,eventId:'electronics-a'};
  const hold=await post('demo-events',c);assert.equal((await hold.json()).disposition,'not_due_or_disabled');
  assert.equal((await post('category-rules',{category:'Electronics',days:30})).status,200);
  assert.equal((await (await post('demo-events',c)).json()).disposition,'not_due_or_disabled');
  await post('category-rules',{category:'Coffee',days:21});
  const workspace=await (await fetch(base+'/api/workspace')).json();
  assert.equal(workspace.cases.find(c=>c.id==='nima').caseEligible,false);
  assert.deepEqual(workspace.schedule,{Coffee:21,Electronics:30});
 }finally{await stop(server);}
});
test('Repeated events merge, processed IDs replay, and consent is channel- and purpose-specific',async()=>{
 const server=createCrmServer({dbPath:':memory:'});const base=await listen(server);
 const post=(path,payload)=>fetch(base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
 try{
  const cart={customerId:'arman',event:'Added to cart',elapsedHours:72};
  const first=await (await post('demo-events',{...cart,eventId:'cart-a'})).json();
  const second=await (await post('demo-events',{...cart,eventId:'cart-b'})).json();
  assert.equal(first.caseId,'arman');assert.equal(second.disposition,'existing');assert.equal(second.cases.filter(c=>c.customerId==='arman'&&c.event===cart.event).length,1);
  await post('outcomes',{id:'arman',outcome:'close'});
  const replay=await (await post('demo-events',{...cart,eventId:'cart-a'})).json();
  assert.equal(replay.caseId,'arman');assert.equal(replay.replay,true);
  const retry=await post('demo-events',{...cart,eventId:'cart-c'});assert.equal(retry.status,201);const active=(await retry.json()).caseId;assert.notEqual(active,'arman');
  const set=(customerId,purpose,channel,granted)=>post('contact-permissions',{customerId,purpose,channel,granted});
  await set('arman','marketing','Email',false);
  await set('arman','support','Email',false);
  assert.equal((await post('follow-ups',{id:active,channel:'Email',note:'Demo only'})).status,403);
  assert.equal((await post('follow-ups',{id:active,channel:'Phone',note:'Demo only'})).status,201);
  await set('nima','marketing','Email',false);await set('nima','marketing','Phone',false);
  await set('nima','support','Email',true);
  const no=await (await post('demo-events',{customerId:'nima',event:'Order delivered',elapsedHours:336,category:'Coffee',eventId:'reorder-z'})).json();
  assert.equal(no.disposition,'no_permission');assert.equal(no.cases.find(c=>c.id==='nima').caseEligible,false);
 }finally{await stop(server);}
});
