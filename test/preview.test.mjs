import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {queueCases,queueMarkup} from '../src/queue.mjs';
import {overview} from '../src/overview.mjs';
import {leads,record} from '../src/domain.ts';
import {filterActivityRows} from '../src/activity.mjs';
import {editDemoRule,defaultRules} from '../src/rules.mjs';

test('Queue matches its filter, sorts priorities and removes logged cases from the Overview list',()=>{
 const rows=record([],{id:'sara',channel:'Phone',note:'Contacted'});
 assert.deepEqual(queueCases(leads,rows,'Needs follow-up',{nima:'High'}).map(l=>l.id),['nima','arman']);
 const view=(filter)=>queueMarkup({leads,rows,selected:leads[0],filter,logging:false,priorities:{nima:'High'}});
 assert.match(view('Needs follow-up'),/<h2>Nima Rezaei<\/h2>/);
 assert.doesNotMatch(view('Returned'),/data-action="log"/);
 assert.match(view('Followed up'),/Awaiting reply/);
 assert.doesNotMatch(overview(1,['sara']),/data-action="sara"/);
});

test('Two tabs save separate follow-ups; reload restores the notes and report',()=>{
 const script=readFileSync(new URL('../Figma Match Preview.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0],disk=new Map();
 function tab(){
  const handlers={},node={focus(){},hidden:true,textContent:''};
  const app={addEventListener(k,cb){handlers[k]=cb},querySelector(){return node},innerHTML:''};
  const ctx=vm.createContext({document:{querySelector:()=>app,addEventListener(){}},FormData:class{get(k){return k==='channel'?'Phone':'Sample note';}},localStorage:{getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)}});
  vm.runInContext(script,ctx);
  const click=id=>handlers.click({target:{closest:()=>({dataset:{action:id}})}});
  return {click,save(){handlers.submit({target:{},preventDefault(){}})},rows(){return vm.runInContext('rows',ctx)},html:()=>app.innerHTML};
 }
 const a=tab(),b=tab();
 a.click('Follow-up queue');a.click('log');a.save();
 b.click('Follow-up queue');b.click('arman');b.click('log');b.save();
 const refreshed=tab();
 assert.equal(refreshed.rows().map(r=>r.id).join(','),'sara,arman');
 refreshed.click('Follow-up queue');refreshed.click('filter:Report');
 assert.match(refreshed.html(),/Followed up<\/b><strong>2/);
 assert.match(refreshed.html(),/Returned to site<\/b><strong>0/);
 assert.match(refreshed.html(),/Sample note/);
});

test('Activity respects anonymous search and rule wait times are validated',()=>{
 const rows=[{known:'',type:'Product views',recent:true},{known:'Sara Ahmadi',type:'Cart events',recent:false}];
 assert.deepEqual(filterActivityRows(rows,' SaRa ','All event types','Last 7 days'),[false,true]);
 assert.deepEqual(filterActivityRows(rows,'','Product views','Last 24 hours'),[true,false]);
 const edit=wait=>editDemoRule(defaultRules[0],{wait,priority:'Medium',close:'Purchase completed'});
 assert.ok(edit(0).error);
 assert.equal(edit(36).value.wait,36);
 assert.equal(defaultRules[0].wait,48);
});