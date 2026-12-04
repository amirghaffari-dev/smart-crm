
import {localizedMarkup,t} from './i18n.mjs';
const rulesKey='smart-crm-demo-rules-v1';
export const defaultRules=[
 {id:'checkout',title:'Checkout unfinished',editor:'Edit checkout rule',trigger:'Checkout started',wait:48,unit:'hours',phrase:'after checkout starts',priority:'High',close:'Purchase completed'},
 {id:'cart',title:'Cart not purchased',editor:'Edit cart rule',trigger:'Added to cart',wait:72,unit:'hours',phrase:'without purchase',priority:'Medium',close:'Purchase completed'},
 {id:'reorder',title:'Reorder window',editor:'Edit reorder rule',trigger:'Order delivered',wait:14,unit:'days',phrase:'after delivery for coffee',priority:'Medium',close:'New order placed'}
];
export function validateLiveRule(rule,data){
 if(!data||typeof data!=='object'||Array.isArray(data)||typeof data.enabled!=='boolean'||typeof data.wait!=='number')
  return {error:'Provide a rule state and an integer wait.'};
 if(![rule.id==='reorder'?'New order placed':'Purchase completed','Closed manually'].includes(data.close))
  return {error:'Choose a closing condition for this trigger.'};
 return editDemoRule(rule,data);
}
const rulesEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const priorityChoices=['High','Medium','Low'];
const closeChoices=['Purchase completed','New order placed','Closed manually'];
export function editDemoRule(rule,input){
 const wait=Number(input.wait), max=rule.unit==='days'?365:8760;
 if(!Number.isInteger(wait)||wait<1||wait>max)return {error:'Enter a whole number between 1 and '+max+' '+rule.unit+'.'};
 if(!priorityChoices.includes(input.priority)||!closeChoices.includes(input.close))return {error:'Choose a valid priority and closing condition.'};
 return {value:{...rule,wait,priority:input.priority,close:input.close,enabled:input.enabled===undefined?true:input.enabled===true||input.enabled==='On'}};
}
function loadDemoRules(){
 try{
  const saved=JSON.parse(localStorage.getItem(rulesKey)||'{}');
  return defaultRules.map(rule=>editDemoRule(rule,saved?.[rule.id]||{}).value||{...rule});
 }catch{return defaultRules.map(rule=>({...rule}));}
}
const rulesMenu=(id,label,current,options)=>'<div class="ru-field"><span id="'+id+'-label">'+label+'</span><details class="crm-choice"><input type="hidden" name="'+id+'" value="'+rulesEsc(current)+'"><summary aria-labelledby="'+id+'-label '+id+'-value"><span class="crm-choice-value" id="'+id+'-value">'+rulesEsc(current)+'</span></summary><div class="crm-choice-panel" role="group" aria-label="'+label+' options">'+options.map(v=>'<button type="button" data-choice="'+rulesEsc(v)+'" aria-pressed="'+String(v===current)+'">'+rulesEsc(v)+'</button>').join('')+'</div></details></div>';
let serverRules=null;
let selectedServerRule='checkout';
export function setServerRules(rows){if(Array.isArray(rows)&&rows.length)serverRules=rows;}
const rulePanels=(rows,id,message='',failure=false,live=false)=>{
 const selected=rows.find(r=>r.id===id)||rows[0];
 const list=rows.map(r=>'<button type="button" data-rule-id="'+r.id+'" aria-pressed="'+String(r.id===selected.id)+'"><span><b>'+rulesEsc(r.title)+'</b><small>'+r.wait+' '+r.unit+' '+rulesEsc(r.phrase)+'</small></span><span class="ru-pill">'+rulesEsc(r.priority)+' · On</span></button>').join('');
 return '<div class="ru-grid"><section class="ru-card ru-list"><h2>Default rules</h2><p>'+(live?'Saved changes apply to new events. Existing cases keep their original rules.':'Demo settings only. Changes do not recalculate the sample queue.')+'</p><div class="ru-items">'+list+'</div><div class="ru-hints"><p>Only eligible contacts can enter the queue.</p><p>A manual priority change affects only that case.</p></div></section><section class="ru-card"><h2>'+rulesEsc(selected.editor)+'</h2><form data-rule-form data-rule="'+selected.id+'"><label>Trigger<input value="'+rulesEsc(selected.trigger)+'" readonly></label><div class="ru-wait-field"><label for="ru-wait">'+(live&&selected.id==='reorder'?'Minimum reorder wait':'Wait time')+'</label><div class="ru-number"><input id="ru-wait" aria-describedby="ru-wait-unit" type="number" min="1" max="'+(selected.unit==='days'?365:8760)+'" step="1" required name="wait" value="'+selected.wait+'"><span id="ru-wait-unit">'+selected.unit+'</span><div class="ru-stepper"><button type="button" class="ru-step" data-wait-step="up" aria-label="Increase wait time"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 7.5 6 4l3.5 3.5"/></svg></button><button type="button" class="ru-step" data-wait-step="down" aria-label="Decrease wait time"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg></button></div></div></div>'+(live?rulesMenu('enabled','Rule status',selected.enabled===false?'Off':'On',['On','Off']):'')+rulesMenu('priority','Default priority',selected.priority,priorityChoices)+rulesMenu('close','Close this case when',selected.close,live?[selected.id==='reorder'?'New order placed':'Purchase completed','Closed manually']:closeChoices)+'<div class="ru-actions"><button class="primary" type="submit">Save rule</button><button type="button" data-rule-cancel>Cancel</button></div><p class="ru-note">'+(live&&selected.id==='reorder'?'Category wait or minimum wait, whichever is longer. A disabled category stays off. ':'')+'Changing a rule does not send any messages.</p><p class="ru-status" role="'+(failure?'alert':'status')+'"'+(message?'':' hidden')+'>'+rulesEsc(message)+'</p></form></section></div>';
};
export const rulesMarkup=(live=false)=>'<section class="ru-page"'+(live?' data-live-rules':'')+'><div class="fig-topline"><span>Workspace / Follow-up rules</span><div><span class="fig-badge">SAMPLE DATA</span></div></div><header class="fq-title"><h1>Follow-up rules</h1><p>Decide when a case opens, how urgent it is, and when it closes.</p></header><div data-rule-panels>'+rulePanels(live?(serverRules??defaultRules):loadDemoRules(),live?selectedServerRule:'checkout','',false,live)+'</div></section>';
export function bindRules(){
 let memo=null;
 const isLive=page=>page.hasAttribute('data-live-rules');
 const current=page=>isLive(page)?serverRules??defaultRules:memo||loadDemoRules();
 const update=(page,id,msg='',failure=false)=>{page.querySelector('[data-rule-panels]').innerHTML=localizedMarkup(rulePanels(current(page),id,msg,failure,isLive(page)));};
 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element))return;
  const step=e.target.closest('.ru-page [data-wait-step]');
  if(step){
   const field=step.closest('.ru-number')?.querySelector('input[name=wait]');
   if(field){
    const before=field.value;
    if(step.dataset.waitStep==='up')field.stepUp();else field.stepDown();
    if(field.value!==before)field.dispatchEvent(new Event('input',{bubbles:true}));
   }
   return;
  }
  const click=e.target.closest('[data-rule-id],[data-rule-cancel]');
  if(!click)return;
  const page=click.closest('.ru-page');
  const id=click.dataset.ruleId||page.querySelector('[data-rule-form]').dataset.rule;
  if(page.querySelector('[data-rule-form]')?.getAttribute('aria-busy')==='true')return;
  if(isLive(page))selectedServerRule=id;
  update(page,id,click.hasAttribute('data-rule-cancel')?'Unsaved changes discarded.':'');
  page.querySelector('[data-rule-id="'+id+'"]')?.focus();
 });
 document.addEventListener('submit',async e=>{
  if(!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-rule-form]'))return;
  e.preventDefault();e.stopPropagation();
  const page=e.target.closest('.ru-page'),id=e.target.dataset.rule,rows=current(page),rule=rows.find(x=>x.id===id);
  if(!rule||e.target.getAttribute('aria-busy')==='true')return;
  const outcome=editDemoRule(rule,Object.fromEntries(new FormData(e.target)));
  if(outcome.error){const status=page.querySelector('.ru-status');status.hidden=false;status.setAttribute('role','alert');status.textContent=t(outcome.error);return;}
  if(isLive(page)){
   const form=e.target,button=form.querySelector('button[type=submit]');
   form.setAttribute('aria-busy','true');button.disabled=true;
   try{
    const {wait,priority,close,enabled}=outcome.value;
    const response=await fetch('/api/rules',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,wait,priority,close,enabled})});
    const result=await response.json();
    if(!response.ok||!Array.isArray(result.rules))throw Error(result.error||'Could not save the rule.');
    setServerRules(result.rules);selectedServerRule=id;
    if(page.isConnected){update(page,id,'Rule saved. Applies to new events. No messages sent.');page.querySelector('button[type=submit]')?.focus();}
   }catch(error){const status=form.querySelector('.ru-status');status.hidden=false;status.setAttribute('role','alert');status.textContent=t(error.message||'Could not save the rule.');}
   finally{form.removeAttribute('aria-busy');button.disabled=false;}
   return;
  }
  memo=rows.map(x=>x.id===id?outcome.value:x);
  let msg='Rule saved in this browser. No messages sent.';
  try{localStorage.setItem(rulesKey,JSON.stringify(Object.fromEntries(memo.map(x=>[x.id,x]))));}catch{msg='Rule saved for this session only. No messages sent.';}
  update(page,id,msg);
  page.querySelector('.ru-status')?.scrollIntoView({block:'nearest'});
 },true);
}
