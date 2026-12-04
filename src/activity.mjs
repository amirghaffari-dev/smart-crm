import {activityDisplay} from './demo-view-data.mjs';
import {t} from './i18n.mjs';

const events=[
 ['Dec 3 · 17:20','Anonymous visitor','Viewed product page','No follow-up','Product views',true],
 ['Dec 3 · 11:10','Nima Rezaei','Reorder window reached','Queued','Reorder windows',true],
 ['Dec 1 · 16:42','Sara Ahmadi','Started checkout','Queued after 48h','Checkout events',false],
 ['Dec 1 · 16:39','Sara Ahmadi','Added to cart','Event only','Cart events',false],
 ['Dec 1 · 16:37','Sara Ahmadi','Viewed product page','Event only','Product views',false],
];
const activityMenu=(kind,label,options)=>'<details class="crm-choice ca-choice"><summary aria-label="'+label+'"><span class="crm-choice-value">'+options[0]+'</span></summary><div class="crm-choice-panel" role="group" aria-label="'+label+'">'+options.map((v,i)=>'<button type="button" aria-pressed="'+(i===0)+'" data-choice="'+v+'" data-activity-filter="'+kind+'">'+v+'</button>').join('')+'</div></details>';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const activityMarkup=(liveEvents)=>'<section class="ca-page"><div class="fig-topline"><span>Workspace / Customer activity</span><div><span class="fig-badge">'+(liveEvents?'DEMO WORKSPACE DATA':'SAMPLE DATA')+'</span></div></div><header class="fq-title"><h1>Customer activity</h1><p>'+(liveEvents?'Synthetic case triggers and actions saved in this workspace.':'Inspect store events, including activity that never enters the queue.')+'</p></header><section class="ca-card"><h2>Event log</h2><div class="ca-toolbar"><label class="ca-search"><span class="ca-sr">Search known customers</span><input type="search" autocomplete="off" placeholder="Search known customers…" data-activity-search></label>'+activityMenu('type','Filter by event type',(liveEvents?['All event types','Cart events','Checkout events','Reorder windows','Follow-up actions','Recorded outcomes']:['All event types','Product views','Cart events','Checkout events','Reorder windows']))+activityMenu('window','Filter by date',(liveEvents?['All dates','Last 7 days','Last 24 hours']:['Last 7 days','Last 24 hours']))+'</div><div class="ca-table-wrap"><table><thead><tr><th scope="col">TIME</th><th scope="col">CUSTOMER</th><th scope="col">EVENT</th><th scope="col">FOLLOW-UP STATUS</th></tr></thead><tbody>'+(liveEvents?liveEvents.map(x=>activityDisplay(x)):events).map(([time,customer,event,status,type,recent,week=true])=>'<tr data-log-type="'+esc(type)+'" data-log-known="'+(customer==='Anonymous visitor'?'':esc(customer))+'" data-log-recent="'+recent+'" data-log-week="'+week+'"><td>'+esc(time)+'</td><td><b>'+esc(customer)+'</b></td><td>'+esc(event)+'</td><td><span class="ca-badge">'+esc(status)+'</span></td></tr>').join('')+'</tbody></table></div><p data-activity-empty role="status"'+(liveEvents?.length===0?'':' hidden')+'>No events match these filters.</p><p class="ca-footnote">Anonymous visits are not attached to a person’s profile.</p></section></section>';
export function filterActivityRows(rows,query,type,window){
 const phrase=query.trim().toLocaleLowerCase();
 return rows.map(row=>(!phrase||(row.known.toLocaleLowerCase().includes(phrase)||t(row.known,'fa').includes(phrase)))&&(type==='All event types'||type===row.type)&&(window!=='Last 24 hours'||row.recent)&&(window!=='Last 7 days'||row.week!==false));
}
export function bindActivity(){
 const update=page=>{
  const rows=[...page.querySelectorAll('tr[data-log-type]')];
  const controls=[...page.querySelectorAll('[data-activity-filter][aria-pressed=true]')];
  const active=kind=>controls.find(x=>x.dataset.activityFilter===kind)?.dataset.choice;
  const visible=filterActivityRows(rows.map(row=>({known:row.dataset.logKnown,type:row.dataset.logType,recent:row.dataset.logRecent==='true',week:row.dataset.logWeek!=='false'})),page.querySelector('[data-activity-search]').value,active('type'),active('window'));
  rows.forEach((r,i)=>r.hidden=!visible[i]);
  page.querySelector('[data-activity-empty]').hidden=visible.some(Boolean);
 };
 document.addEventListener('input',e=>{const t=e.target;if(t instanceof Element&&t.matches('[data-activity-search]'))update(t.closest('.ca-page'));});
 document.addEventListener('click',e=>{const t=e.target;if(t instanceof Element&&t.closest('[data-activity-filter]'))update(t.closest('.ca-page'));});
}
