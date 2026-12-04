export const outcomeLabels=Object.freeze({reply:'Replied',return:'Returned to site',purchase:'Purchased',close:'Closed manually'});
export function caseState(events={},followUp,closeMode='purchase'){
 const closed=!!(events.close||(events.purchase&&closeMode!=='manual'));
 return {closed,returned:!!events.return,purchased:!!events.purchase,
  status:events.close&&closeMode==='manual'?'Closed manually':events.purchase?'Purchased':events.close?'Closed manually':events.reply?'Replied':followUp?'Awaiting reply':events.return?'Returned to site':'Needs follow-up'};
}
export function canRecordOutcome(type,events={},followUp,closeMode='purchase'){
 if(!Object.hasOwn(outcomeLabels,type))return 'Choose a valid outcome.';
 if(events[type])return 'This outcome is already recorded.';
 if(type==='reply'&&!followUp)return 'Record a follow-up before recording a reply.';
 if(type==='reply'&&caseState(events,followUp,closeMode).closed)return 'This case is closed.';
 if(type==='close'&&events.purchase&&closeMode!=='manual')return 'This case has already been closed by a purchase.';
 return '';
}
export function lifecycleSummary(leads,followUps){
 const logs=new Map(followUps.map(row=>[row.id,row]));
 const after=(lead,kind,log)=>!!(lead.events?.[kind]&&log&&(lead.afterFollowUp?.[kind]??(log.createdAt&&lead.events[kind]>=log.createdAt)));
 return {pending:leads.filter(l=>!logs.has(l.id)&&l.caseEligible!==false&&!caseState(l.events,undefined,l.closeMode).closed&&!l.events?.purchase).length,
  followed:leads.filter(l=>logs.has(l.id)).length,
  returned:leads.filter(l=>after(l,'return',logs.get(l.id))).length,
  purchased:leads.filter(l=>after(l,'purchase',logs.get(l.id))).length};
}
