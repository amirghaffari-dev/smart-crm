const HOUR=3600000;
export const categoryDefaults={Coffee:14,Electronics:null};
export const ruleIdFor=event=>typeof event==='string'&&Object.hasOwn(triggers,event)?triggers[event].rule:null;
export const purposeFor=rule=>rule==='reorder'?'marketing':'support';
const triggers=Object.freeze({
 'Checkout started':{rule:'checkout',hours:48,action:'Check for checkout problems, then ask what blocked payment.'},
 'Added to cart':{rule:'cart',hours:72,action:'Review the cart, then check whether the customer needs help.'},
 'Order delivered':{rule:'reorder',hours:14*24,action:'Review the last order before suggesting a reorder.'}
});
export function evaluateCandidate({known,canContact,event,elapsedMs,category},rules,schedule={}){
 if(!known||!canContact||!Number.isFinite(elapsedMs)||typeof event!=='string'||!Object.hasOwn(triggers,event))return null;
 const trigger=triggers[event],rule=rules.find(r=>r.id===trigger.rule);
 if(!rule||rule.enabled===false)return null;
 const wait=trigger.rule==='reorder'?(Object.hasOwn(schedule,category)&&Number.isInteger(schedule[category])?Math.max(rule.wait,schedule[category]):null):rule.wait;
 if(!Number.isInteger(wait)||wait<1)return null;
 const threshold=wait*(rule.unit==='days'?24:1)*HOUR;
 if(!Number.isFinite(threshold)||threshold<=0||elapsedMs<threshold)return null;
 return {priority:rule.priority,reason:trigger.rule==='reorder'?`${wait} days since delivery (${category})`:`${rule.title} for ${wait} ${rule.unit}`,nextAction:trigger.action};
}
export function evaluateSample(lead,rules,schedule=categoryDefaults){
 if(!Object.hasOwn(triggers,lead.event))return null;
 const trigger=triggers[lead.event];
 const result=evaluateCandidate({known:true,canContact:true,event:lead.event,elapsedMs:trigger.hours*HOUR,category:lead.event==='Order delivered'?'Coffee':undefined},rules,schedule);
 return result&&{...result,reason:lead.reason};
}
