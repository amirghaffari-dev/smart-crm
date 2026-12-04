
import {t} from './i18n.mjs';
export const overview=(updates=0,recorded=[],priorities={},live,liveCases,trend)=> {
 const metric=[['Needs follow-up',18-updates,'6 high priority'],['Followed up',42+updates,'Customers contacted'],['Returned to site',11,'After follow-up'],['Orders after follow-up',5,'Last 7 days']];
 if(live){metric[0][1]=live.pending;metric[1][1]=live.followed;metric[2][1]=live.returned;metric[3][1]=live.purchased;metric[3][2]='After follow-up';}
 const stages=[['Product viewed',860],['Added to cart',260],['Checkout started',144],['Order completed',92]];
 const names=[['Sara Ahmadi','Checkout unfinished','2 days since checkout','High','Review checkout'],['Arman Karimi','Cart not purchased','3 days since last visit','Medium','Review cart'],['Nima Rezaei','Reorder window','14 days since delivery','Medium','Review last order']];
 const caseIds=['sara','arman','nima'],rankScore={High:0,Medium:1,Low:2};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pending=liveCases?liveCases.map(l=>({id:l.id,row:[l.name,l.reason,l.age,priorities[l.id]||l.priority,'Review case']})):names.map((row,i)=>({id:caseIds[i],row:row.map((value,j)=>j===3&&Object.hasOwn(rankScore,priorities[caseIds[i]])?priorities[caseIds[i]]:value)})).filter(({id})=>!recorded.includes(id)).sort((a,b)=>rankScore[a.row[3]]-rankScore[b.row[3]]);
 const highPriority=(live?0:5)+pending.filter(({row})=>row[3]==='High').length;
 metric[0][2]=highPriority+' high priority';
 const formatDay=iso=>new Intl.DateTimeFormat(globalThis.document?.documentElement.lang==='fa'?'fa-IR-u-ca-persian':'en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(iso+'T00:00:00Z'));
 const days=trend?trend.map(d=>formatDay(d.date)):['Nov 27','Nov 28','Nov 29','Nov 30','Dec 1','Dec 2','Dec 3'];
 const values=trend?trend.map(d=>d.followed):[4,5,7,4,9,6,7], returned=trend?trend.map(d=>d.returned):[0,1,1,2,1,3,3];
 const peak=trend?(values.some(Boolean)?values.indexOf(Math.max(...values)):6):4;
 const axisStep=trend?Math.max(1,Math.ceil(Math.max(...values,...returned)/5)):2;
 const x=i=>48+i*88,y=n=>162-140*n/(axisStep*5);
 const tipX=n=>n>410?n-165:n+15;
 const line=a=>a.reduce((d,n,i)=>i?d+' C'+(x(i-1)+29)+' '+y(a[i-1])+' '+(x(i)-29)+' '+y(n)+' '+x(i)+' '+y(n):'M'+x(i)+' '+y(n),'');
 return '<section class="fig-overview"><div class="fig-topline"><span>Workspace / Overview</span><div><span class="fig-badge">SAMPLE DATA</span><span class="fig-badge">'+days[0]+' &ndash; '+days[6]+'</span></div></div><div class="fig-title"><div><p class="fig-kicker">WEEKLY PERFORMANCE</p><h1>Customer overview</h1><p>See who needs attention and what happened after follow-up.</p></div><button class="primary" type="button" data-action="Follow-up queue">Open follow-up queue</button></div>'+
 '<div class="fig-metrics">'+metric.map(([k,n,foot],i)=>'<section class="fig-card"><div class="fig-card-top"><span>'+k+'</span><i aria-hidden="true">'+(live?['NOW','DEMO','DEMO','DEMO']:['NOW','7 DAYS','7 DAYS','7 DAYS'])[i]+'</i></div><strong>'+n+'</strong><small>'+foot+'</small></section>').join('')+'</div>'+
 '<div class="fig-analytics"><section class="fig-card"><div class="fig-card-top"><div><h2>Follow-up outcomes</h2><p>'+(trend?'Daily counts from saved demo activity (UTC).':'Illustrative demo data')+'</p></div><span class="fig-badge">Last 7 days</span></div><div class="fig-legend"><span>Followed up</span><span>Returned to site</span></div><svg class="fig-chart" viewBox="0 0 610 199" role="group" aria-label="Daily follow-ups and returns. Select a day for details."><defs><linearGradient id="trend-fill" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#1D4ED8" stop-opacity=".35"/><stop offset="1" stop-color="#1D4ED8" stop-opacity="0"/></linearGradient></defs>'+[0,1,2,3,4,5].map(i=>i*axisStep).map(n=>'<path d="M48 '+y(n)+' H589" stroke="#27272A" stroke-width="1" stroke-dasharray="3 4"/><text x="29" y="'+(y(n)+4)+'" text-anchor="end">'+n+'</text>').join('')+'<path d="'+line(values)+' L576 162 L48 162 Z" fill="url(#trend-fill)"/><path data-trend-guide d="M'+x(peak)+' 34V162" stroke="#71717a" stroke-dasharray="4 5"/><path class="fig-line" d="'+line(values)+'" fill="none" stroke="#1D4ED8" stroke-width="3.1" stroke-linejoin="round" stroke-linecap="round"/><path d="'+line(returned)+'" fill="none" stroke="#D4D4D8" stroke-width="2" stroke-dasharray="3 6" stroke-linecap="round"/>'+values.map((n,i)=>'<circle cx="'+x(i)+'" cy="'+y(n)+'" r="'+3+'" fill="'+'#6590ff'+'"/>').join('')+days.map((d,i)=>'<text x="'+x(i)+'" y="188" text-anchor="middle">'+d+'</text>').join('')+'<circle data-trend-dot cx="'+x(peak)+'" cy="'+y(values[peak])+'" r="5" fill="#e4e4e7"/><g data-trend-label transform="translate('+tipX(x(peak))+' 0)"><rect x="0" y="18" width="153" height="44" rx="6" fill="#18181b" stroke="#3f3f46"/><text data-trend-date x="12" y="34">'+days[peak]+'</text><text data-trend-count x="12" y="52">'+values[peak]+' followed up / '+returned[peak]+' returned</text></g>'+days.map((day,i)=>'<rect class="fig-trend-target" data-trend-day="'+day+'" data-x="'+x(i)+'" data-y="'+y(values[i])+'" data-followed="'+values[i]+'" data-returned="'+returned[i]+'" x="'+(x(i)-44)+'" y="18" width="88" height="175" rx="4" fill="transparent" role="button" tabindex="0" aria-pressed="'+(i===peak)+'" aria-label="'+day+': '+values[i]+' followed up, '+returned[i]+' returned"/>').join('')+'</svg><p class="fig-footnote">A return is observed after contact; the chart does not show causation.</p></section>'+
 '<section class="fig-card"><div class="fig-card-top"><div><h2>Purchase journey</h2><p>Illustrative demo data. This funnel is not measured.</p></div></div>'+stages.map(([k,n],i)=>'<div class="fig-stage"><span>'+k+'</span><strong>'+n+'</strong><div class="fig-track"><i style="width:'+Math.round(n/860*100)+'%;opacity:'+(1-i*.13)+'"></i></div></div>').join('')+'<p class="fig-drop"><b>36%</b><strong>CHECKOUT DROP-OFF</strong><span>52 of 144 did not complete</span></p></section></div>'+
 '<section class="fig-card fig-table"><div class="fig-card-top"><div><h2>Needs attention now</h2><p>Highest-priority items in the follow-up queue.</p></div><button data-action="Follow-up queue" type="button">View full queue</button></div><div class="fig-table-scroll"><table><thead><tr>'+['CUSTOMER','REASON FOR FOLLOW-UP','TIME SINCE LAST ACTION','PRIORITY',''].map(k=>'<th scope="col">'+k+'</th>').join('')+'</tr></thead><tbody>'+(pending.length?pending.map(({id,row})=>'<tr>'+row.map((v,j)=>'<td>'+(j===3?'<span class="pill">'+v+'</span>':j===4?'<button data-action="'+esc(id)+'" type="button">'+esc(v)+'</button>':esc(v))+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="5">No remaining cases in this demo list.</td></tr>')+'</tbody></table></div></section><p class="fig-preview-note">SMART CRM / BRAND PALETTE PREVIEW / SAMPLE DATA</p></section>';
};

export function bindOverviewChart(){
 const activate=event=>{
  if(!(event.target instanceof Element))return;
  const day=event.target.closest('[data-trend-day]');
  if(!day)return;
  if(event.type==='keydown'){
   if(event.key!=='Enter'&&event.key!==' ')return;
   event.preventDefault();
  }
  const chart=day.closest('.fig-chart');
  const x=Number(day.dataset.x),y=Number(day.dataset.y);
  chart.querySelector('[data-trend-guide]').setAttribute('d','M'+x+' 34V162');
  const dot=chart.querySelector('[data-trend-dot]');dot.setAttribute('cx',x);dot.setAttribute('cy',y);
  chart.querySelector('[data-trend-label]').setAttribute('transform','translate('+(x>410?x-165:x+15)+' 0)');
  chart.querySelector('[data-trend-date]').textContent=t(day.dataset.trendDay);
  chart.querySelector('[data-trend-count]').textContent=t(day.dataset.followed+' followed up / '+day.dataset.returned+' returned');
  chart.querySelectorAll('[data-trend-day]').forEach(el=>el.setAttribute('aria-pressed',String(el===day)));
 };
 document.addEventListener('pointerover',event=>{
  if(event.pointerType==='mouse'||event.pointerType==='pen')activate(event);
 });
 document.addEventListener('click',activate);
 document.addEventListener('keydown',activate);
}
