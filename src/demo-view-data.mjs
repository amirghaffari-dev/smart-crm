import {formatEventDate} from './i18n.mjs';
import {caseState,outcomeLabels} from './lifecycle.mjs';
const DAY=86400000;
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const key=value=>new Date(value).toISOString().slice(0,10);
const kindFor=event=>({'Checkout started':'Checkout events','Added to cart':'Cart events','Order delivered':'Reorder windows'}[event]??'Store triggers');
export function buildActivity(leads,logs){
 const output=[],logById=new Map(logs.map(l=>[l.id,l]));
 for(const c of leads){
  const log=logById.get(c.id),state=caseState(c.events,log,c.closeMode);
  output.push({id:c.id,name:c.name,at:null,label:c.event,type:kindFor(c.event),status:state.status});
  if(log&&validTime(log.createdAt))output.push({id:c.id,name:c.name,at:log.createdAt,label:'Follow-up recorded',type:'Follow-up actions',status:'Followed up'});
  for(const [id,time] of Object.entries(c.events??{})){
   if(validTime(time)&&Object.hasOwn(outcomeLabels,id))output.push({id:c.id,name:c.name,at:time,label:outcomeLabels[id],type:'Recorded outcomes',status:outcomeLabels[id]});
  }
 }
 return output.sort((a,b)=>(b.at??'').localeCompare(a.at??''));
}
export function activityDisplay(entry,now=Date.now()){
 const ms=entry.at?Date.parse(entry.at):null,age=ms===null?null:now-ms;
 return [entry.at?formatEventDate(entry.at):'Time not recorded',entry.name,entry.label,entry.status,entry.type,age!==null&&age>=0&&age<=DAY,age!==null&&age>=0&&age<=7*DAY];
}
export function buildTrend(leads,logs,now=Date.now()){
 const today=new Date(now);today.setUTCHours(0,0,0,0);
 const dates=Array.from({length:7},(_,i)=>key(today.getTime()-(6-i)*DAY));
 const follow=dates.map(()=>new Set()), returned=dates.map(()=>new Set());
 const byId=new Map(leads.map(c=>[c.id,c]));
 for(const log of logs){
  const lead=byId.get(log.id);if(!lead||!validTime(log.createdAt))continue;
  const i=dates.indexOf(key(log.createdAt));if(i>=0)follow[i].add(lead.customerId??lead.id);
  const at=lead.events?.return;if(!validTime(at)||!(lead.afterFollowUp?.return??(at>=log.createdAt)))continue;
  const j=dates.indexOf(key(at));if(j>=0)returned[j].add(lead.customerId??lead.id);
 }
 return dates.map((date,i)=>({date,followed:follow[i].size,returned:returned[i].size}));
}