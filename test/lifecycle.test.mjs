import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultRules} from '../src/rules.mjs';
import {evaluateCandidate} from '../src/eligibility.mjs';
import {caseState,lifecycleSummary} from '../src/lifecycle.mjs';
import {queueCases,queueMarkup} from '../src/queue.mjs';
import {leads} from '../src/domain.ts';
const hour=3600000;
test('Checkout eligibility requires an identified eligible customer and full wait time',()=>{
 const base={known:true,canContact:true,event:'Checkout started',elapsedMs:48*hour};
 assert.equal(evaluateCandidate({...base,elapsedMs:48*hour-1},defaultRules),null);
 assert.equal(evaluateCandidate({...base,known:false},defaultRules),null);
 assert.equal(evaluateCandidate({...base,canContact:false},defaultRules),null);
 const decision=evaluateCandidate(base,defaultRules);
 assert.equal(decision.priority,'High');assert.match(decision.reason,/48 hours/);assert.match(decision.nextAction,/checkout/);
});
test('Response and visits are independent; a purchase closes only the current case',()=>{
 const sample=leads.map(c=>({...c,events:c.id==='sara'?{reply:'2026-12-03T18:01:00Z',return:'2026-12-03T17:59:00Z',purchase:'2026-12-03T18:02:00Z'}:{}}));
 const records=[{id:'sara',note:'Demo note',channel:'Email',createdAt:'2026-12-03T18:00:00Z'}];
 assert.equal(caseState({return:'time'},records[0]).status,'Awaiting reply');
 assert.equal(caseState(sample[0].events,records[0]).status,'Purchased');
 assert.deepEqual(lifecycleSummary(sample,records),{pending:2,followed:1,returned:0,purchased:1});
 assert.deepEqual(queueCases(sample,records,'Closed').map(c=>c.id),['sara']);
 assert.deepEqual(queueCases(sample,records,'Returned').map(c=>c.id),['sara']);
 assert.match(queueMarkup({leads:sample,rows:records,selected:sample[0],filter:'Closed',logging:false,apiMode:true}),/No further outreach/);
});
