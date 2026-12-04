import {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {leads as seedCases,record} from './domain';
import type {FollowUp,Lead} from './domain';
import {caseState,lifecycleSummary,outcomeLabels} from './lifecycle.mjs';
import './styles.css';
import './overview.css';
import './queue.css';
import './activity.css';
import './rules.css';
import './i18n.css';
import {applyLanguage,initialLanguage,languageKey,localizedMarkup,t} from './i18n.mjs';
const startingLanguage=initialLanguage();applyLanguage(startingLanguage);
import {rulesMarkup,bindRules,setServerRules} from './rules.mjs';
import {buildActivity,buildTrend} from './demo-view-data.mjs';
import {activityMarkup,bindActivity} from './activity.mjs';
import {queueMarkup,bindChoiceMenus,queueCases} from './queue.mjs';
import {overview,bindOverviewChart} from './overview.mjs';

const key='smart-crm-demo-v1';
const apiMode=document.querySelector('meta[name="smart-crm-storage"][content="api"]')!==null;
type Workspace={cases:Lead[];followUps:FollowUp[];schedule?:Record<string,number|null>;disposition?:string;rules?:unknown[]};
function DemoChoice({id,label,name,options}:{id:string;label:string;name:string;options:[string,string][]}) {
 const [selected,setSelected]=useState(options[0]?.[0]??'');
 return <div className="ru-field"><span id={id+'-label'}>{t(label)}</span><details className="crm-choice"><input type="hidden" name={name} value={selected}/><summary aria-labelledby={id+'-label '+id+'-value'}><span id={id+'-value'} className="crm-choice-value">{options.find(([value])=>value===selected)?.[1]?t(options.find(([value])=>value===selected)![1]):t('No options')}</span></summary><div className="crm-choice-panel" role="group" aria-label={t(label+' options')}>{options.map(([value,text])=><button key={value} type="button" aria-pressed={selected===value} onClick={e=>{setSelected(value);const details=e.currentTarget.closest('details');if(details){details.open=false;details.querySelector('summary')?.focus();}}}>{t(text)}</button>)}</div></details></div>;
}
function DemoNumber({id,label,name,min,max,value,unit,required=false}:{id:string;label:string;name:string;min:number;max:number;value:number|string;unit:string;required?:boolean}) {
 return <div className="ru-wait-field"><label htmlFor={id}>{t(label)}</label><div className="ru-number"><input id={id} name={name} type="number" step={1} min={min} max={max} defaultValue={value} required={required} placeholder={required?undefined:t('Off')} aria-describedby={id+'-unit'}/><span id={id+'-unit'}>{t(unit)}</span><div className="ru-stepper">{[true,false].map(up=><button key={String(up)} type="button" className="ru-step" aria-label={t((up?'Increase ':'Decrease ')+label)} onClick={e=>{const input=e.currentTarget.closest('.ru-number')?.querySelector('input');if(up)input?.stepUp();else input?.stepDown();}}><svg viewBox="0 0 12 12" aria-hidden="true"><path d={up?'M2.5 7.5 6 4l3.5 3.5':'M2.5 4.5 6 8l3.5-3.5'}/></svg></button>)}</div></div></div>;
}
function DemoSettings({schedule,apply}:{schedule:Record<string,number|null>;apply:(path:string,payload:object)=>Promise<Workspace>}){
 const [status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const send=(path:string,convert:(data:FormData)=>object)=>async(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();if(busy)return;setBusy(true);try{const result=await apply(path,convert(new FormData(e.currentTarget)));setStatus(result.disposition?({created:'One case added.',existing:'Matched the existing case. No duplicate added.',not_due_or_disabled:'Not due or category disabled.',no_permission:'No permission for this purpose.'}[result.disposition]??result.disposition):'Saved. No messages sent.');}catch(e){setStatus(e instanceof Error?e.message:'Could not save.');}finally{setBusy(false);}};
 const customer=(id:string)=><DemoChoice id={id} label="Sample customer" name="customerId" options={[["sara","Sara Ahmadi"],["arman","Arman Karimi"],["nima","Nima Rezaei"]]}/>;
 return <section className="ru-page crm-demo-settings"><header className="fq-title"><h2>{t("Live demo controls")}</h2><p>{t("These controls update the local queue. No messages are sent.")}</p></header><div className="ru-grid"><section className="ru-card"><h2>{t("Reorder timing by category")}</h2><p>{t("Leave days blank to disable a category.")}</p>{Object.entries(schedule).map(([category,days])=><form key={category+String(days)} onSubmit={send('/api/category-rules',d=>({category,days:d.get('days')===''?null:Number(d.get('days'))}))}><DemoNumber id={'reorder-'+category} label={category} name="days" min={1} max={3650} value={days??''} unit="days"/><button className="primary" disabled={busy}>{t('Save '+category)}</button></form>)}</section><section className="ru-card"><h2>{t("Contact permission")}</h2><p>{t("Record an explicit sample consent or its withdrawal. Marketing and support are independent.")}</p><form onSubmit={send('/api/contact-permissions',d=>({customerId:d.get('customerId'),purpose:d.get('purpose'),channel:d.get('channel'),granted:d.get('permission')==='granted'}))}>{customer('permission-customer')}<DemoChoice id="demo-purpose" label="Purpose" name="purpose" options={[['marketing','Marketing'],['support','Support']]}/><DemoChoice id="demo-channel" label="Channel" name="channel" options={[['Email','Email'],['Phone','Phone']]}/><DemoChoice id="demo-permission" label="Permission" name="permission" options={[['revoked','Withdrawn / not allowed'],['granted','Explicit consent recorded']]}/><button className="primary" disabled={busy}>{t("Save permission")}</button></form></section><section className="ru-card"><h2>{t("Simulate a store event")}</h2><form onSubmit={send('/api/demo-events',d=>({customerId:d.get('customerId'),event:d.get('event'),category:d.get('category'),elapsedHours:Number(d.get('hours')),eventId:String(d.get('eventId')||crypto.randomUUID())}))}>{customer('event-customer')}<DemoChoice id="demo-event" label="Event" name="event" options={['Added to cart','Checkout started','Order delivered'].map(k=>[k,k])}/><DemoChoice id="demo-category" label="Category" name="category" options={Object.keys(schedule).map(k=>[k,k])}/><DemoNumber id="demo-hours" label="Time since event" name="hours" min={0} max={87600} value={72} unit="hours" required/><label>{t("Event ID (optional)")}<input name="eventId" maxLength={80}/></label><button className="primary" disabled={busy}>{t("Run demo event")}</button></form></section></div><p role="status">{t(status)}</p></section>;
}

async function fetchWorkspace(response:Response):Promise<Workspace>{
 const result=await response.json();
 if((!response.ok&&response.status!==409)||!Array.isArray(result.cases)||!Array.isArray(result.followUps))throw new Error(result.error||'The local API did not return a workspace.');
 return result;
}
function restore():FollowUp[]{
 try {const v=JSON.parse(localStorage.getItem(key)??'[]'); return Array.isArray(v)?v.filter(r=>r&&typeof r.id==='string'&&typeof r.note==='string'&&typeof r.channel==='string'):[];} catch{return [];}
}
function App(){
 const [lang,setLang]=useState(startingLanguage);
 const toggleLanguage=()=>{const next=lang==='fa'?'en':'fa';try{localStorage.setItem(languageKey,next);}catch{}applyLanguage(next);setLang(next);};
 const langButton=<button type="button" className="crm-language" aria-label={lang==='fa'?'Switch to English':'تغییر زبان به فارسی'} onClick={toggleLanguage}>{lang==='fa'?'English':'فارسی'}</button>;
 const [signed,sign]=useState(false),[page,go]=useState('Overview'),[preferred,select]=useState(seedCases[0]);
 const [schedule,setSchedule]=useState<Record<string,number|null>>({});
 const [leads,setLeads]=useState(seedCases),[busy,setBusy]=useState(false),[loadError,setLoadError]=useState('');
 async function enter(){
  if(!apiMode){sign(true);return;}
  setBusy(true);setLoadError('');
  try{
   const data=await fetchWorkspace(await fetch('/api/workspace',{cache:'no-store'}));
   setLeads(data.cases);setRows(data.followUps);setServerRules(data.rules);setSchedule(data.schedule??{});go('Overview');setFilter('Needs follow-up');sign(true);
  }catch{setLoadError('Could not reach the local CRM API. Restart it and try again.');}
  finally{setBusy(false);}
 }
 const [rows,setRows]=useState<FollowUp[]>(()=>apiMode?[]:restore()),[form,show]=useState(false),[note,setNote]=useState(''),[channel,setChannel]=useState('Email'),[error,setError]=useState('');
 const [outcomeError,setOutcomeError]=useState('');
 async function applyDemoChange(path:string,payload:object){const result=await fetchWorkspace(await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}));setLeads(result.cases);setRows(result.followUps);setSchedule(result.schedule??{});return result;}
 const [filter,setFilter]=useState('Needs follow-up');
 const [priorities,setPriorities]=useState<Record<string,string>>({}),[editing,setEditing]=useState(false);
 const visible=queueCases(leads,rows,filter,priorities),selected=visible.find(lead=>lead.id===preferred.id)??visible[0]??preferred;
 async function saveOutcome(id:string,outcome:string){
  setBusy(true);setOutcomeError('');
  try{
   const result=await fetchWorkspace(await fetch('/api/outcomes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,outcome})}));
   setLeads(result.cases);setRows(result.followUps);select(selected);if(outcome==='purchase'||outcome==='close'){const fresh=result.cases.find(c=>c.id===id);setFilter(caseState(fresh?.events,undefined,fresh?.closeMode).closed?'Closed':'Purchased');}
  }catch(e){setOutcomeError(e instanceof Error?e.message:'Could not save the outcome.');}
  finally{setBusy(false);}
 }
 async function save(e:React.FormEvent<HTMLDivElement>){e.preventDefault();if(busy||!(e.target instanceof HTMLFormElement))return;const data=new FormData(e.target);if(e.target.hasAttribute('data-outcome-form')){const choice=Object.entries(outcomeLabels).find(([,label])=>label===data.get('outcome'));if(!choice){setOutcomeError('Choose an outcome before saving.');return;}await saveOutcome(selected.id,choice[0]);return;}const n=String(data.get('note')??''),c=String(data.get('channel')??'Email');if(!n.trim()){setNote(n);setChannel(c);setError('Add a note before recording this follow-up.');return;}if(apiMode){
   setBusy(true);setError('');
   try{
    const result=await fetchWorkspace(await fetch('/api/follow-ups',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:selected.id,channel:c,note:n})}));
    setLeads(result.cases);setRows(result.followUps);show(false);setFilter('Followed up');
   }catch(e){setNote(n);setChannel(c);setError(e instanceof Error?e.message:'Could not save your note. Try again.');}
   finally{setBusy(false);}
   return;
  }
  const latest=restore(),next=record(latest,{id:selected.id,channel:c,note:n});if(next===latest){setRows(latest);show(false);setFilter('Followed up');return;}try{localStorage.setItem(key,JSON.stringify(next));setRows(next);show(false);setFilter('Followed up');setError('');}catch{setNote(n);setChannel(c);setError('Could not save your note. Try again.');}}
 function queueAction(e:React.MouseEvent<HTMLDivElement>){const t=e.target;if(!(t instanceof HTMLElement))return;const action=t.closest('button')?.dataset.action;if(!action||busy)return;
 setOutcomeError('');
 if(action.startsWith('filter:')){setFilter(action.slice(7));show(false);setEditing(false);}
 else if(action==='log'){setNote('');setChannel(selected.permittedChannels?.[0]??'Email');setError('');show(true);}
 else if(action==='cancel'){show(false);setError('');}
 else if(action==='priority'){setEditing(!editing);}
 else if(action.startsWith('rank:')){const value=action.slice(5);setPriorities(p=>({...p,[selected.id]:value}));setEditing(false);}
 else {const lead=leads.find(l=>l.id===action);if(lead){select(lead);show(false);setEditing(false);setError('');}}
 }
 const brand=<strong className="crm-brand"><span className="crm-logo" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M3 12h4l2.4-5 3.5 10 2.6-5H21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span>Smart CRM</strong>;
 if(!signed)return <main className="login demo-login"><section className="panel demo-login-card" aria-labelledby="demo-login-title">{brand}<h1 id="demo-login-title">{t("Manager workspace")}</h1><p>{t("Explore a local demo with sample customers. No credentials required.")}</p>{loadError&&<p role="alert">{t(loadError)}</p>}<button className="primary demo-enter" disabled={busy} onClick={enter}>{t(busy?'Loading workspace...':'Enter demo workspace')}</button><footer>{langButton}</footer></section></main>;
 return <div className="shell"><aside className="workspace-sidebar">{brand}<small>{t("WORKSPACE")}</small><nav>{['Overview','Follow-up queue','Customer activity','Follow-up rules'].map(s=><button key={s} aria-current={page===s?'page':undefined} onClick={()=>{go(s);show(false);setError('');}}>{t(s)}</button>)}</nav><div className="workspace-controls">{langButton}<button type="button" className="demo-exit" onClick={()=>sign(false)}>{t("Exit demo")}</button></div></aside><main>{page!=='Overview'&&<header><small>{t("WORKSPACE / LOCAL DEMO")}</small><h1>{t(page)}</h1></header>}
 {page==='Overview'&&<div onClick={e=>{const target=e.target;if(!(target instanceof HTMLElement))return;const action=target.closest('button')?.dataset.action;if(!action)return;const lead=leads.find(item=>item.id===action);if(lead)select(lead);setFilter('Needs follow-up');go('Follow-up queue');}} dangerouslySetInnerHTML={{__html:localizedMarkup(overview(rows.length,[...rows.map(row=>row.id),...leads.filter(l=>caseState(l.events,undefined,l.closeMode).closed).map(l=>l.id)],priorities,apiMode?lifecycleSummary(leads,rows):undefined,apiMode?queueCases(leads,rows,'Needs follow-up',priorities):undefined,apiMode?buildTrend(leads,rows):undefined),lang)}}/>}
 {page==='Follow-up queue'&&<>{busy&&<p role="status">{t('Saving changes...')}</p>}<div aria-busy={busy} inert={busy} onSubmit={save} onClick={queueAction} dangerouslySetInnerHTML={{__html:localizedMarkup(queueMarkup({leads,rows,selected,filter,logging:form,error,draft:note,channel,priorities,editing,apiMode,outcomeError}),lang)}}/></>}
 {page==='Customer activity'&&<div dangerouslySetInnerHTML={{__html:localizedMarkup(activityMarkup(apiMode?buildActivity(leads,rows):undefined),lang)}}/>}
 {page==='Follow-up rules'&&<><div dangerouslySetInnerHTML={{__html:localizedMarkup(rulesMarkup(apiMode),lang)}}/>{apiMode&&<DemoSettings schedule={schedule} apply={applyDemoChange}/>}</>}
 </main></div>;
}
bindChoiceMenus();
bindOverviewChart();
bindActivity();
bindRules();
const root=document.getElementById('root');
if(root)createRoot(root).render(<App/>);