import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildActivity,buildTrend} from '../src/demo-view-data.mjs';
import {activityMarkup} from '../src/activity.mjs';
import {overview} from '../src/overview.mjs';
const now=Date.parse('2026-12-03T20:00:00Z'), at='2026-12-01T11:00:00Z';
test('Saved activity presents source events and outcomes independently, with no fabricated dates',()=>{
 const leads=[{id:'x',name:'<Demo>',event:'Checkout started',events:{reply:at,return:at,purchase:at}}];
 const log=[{id:'x',createdAt:at}];const activity=buildActivity(leads,log);
 assert.equal(activity.length,5);
 assert.equal(activity.find(x=>x.label==='Checkout started').at,null);
 assert.equal(activity.filter(x=>x.label==='Purchased').length,1);
 const table=activityMarkup(activity);assert.match(table,/Time not recorded/);assert.match(table,/&lt;Demo&gt;/);assert.doesNotMatch(table,/<Demo>/);
});
test('Trend uses a stable seven-day UTC window and unique customers, and excludes pre-outreach returns',()=>{
 const leads=[{id:'a',customerId:'x',events:{return:at},afterFollowUp:{return:false}},{id:'b',customerId:'x',events:{return:at},afterFollowUp:{return:true}},{id:'c',customerId:'y',events:{reply:at,purchase:at}}];
 const logs=leads.map(l=>({id:l.id,createdAt:at}));
 const trend=buildTrend(leads,logs,now);
 assert.equal(trend.length,7);assert.equal(trend[0].date,'2026-11-27');
 assert.deepEqual(trend[4],{date:'2026-12-01',followed:2,returned:1});
 const ui=overview(0,[],{},undefined,[],trend);assert.match(ui,/This funnel is not measured/);assert.match(ui,/Daily counts from saved demo activity/);
});
test('Empty synthetic activity and chart render honest zero states',()=>{
 assert.match(activityMarkup([]),/role="status">No events/);
 assert.ok(buildTrend([],[],now).every(v=>!v.followed&&!v.returned));
});