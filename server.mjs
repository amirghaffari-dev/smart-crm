import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createReadStream, existsSync, mkdirSync, readFileSync, statSync} from 'node:fs';
import {dirname, extname, resolve, sep} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {leads} from './src/domain.ts';
import {defaultRules,validateLiveRule} from './src/rules.mjs';
import {evaluateSample,evaluateCandidate,categoryDefaults,ruleIdFor,purposeFor} from './src/eligibility.mjs';
import {caseState,canRecordOutcome} from './src/lifecycle.mjs';

const channels=new Set(['Email','Phone','Audio','Other']);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.woff2':'font/woff2','.svg':'image/svg+xml','.ico':'image/x-icon'};
const project=dirname(fileURLToPath(import.meta.url));
const fail=(status,message)=>Object.assign(new Error(message),{status});
function json(res,status,body){
 res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 res.end(JSON.stringify(body));
}
async function body(req){
 if((req.headers['content-type']??'').split(';')[0].trim().toLowerCase()!=='application/json')throw fail(415,'Use application/json.');
 const chunks=[];let length=0;
 for await(const chunk of req.iterator({destroyOnReturn:false})){
  length+=chunk.length;if(length>8192){req.resume();throw fail(413,'The request is too large.');}chunks.push(chunk);
 }
 try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw fail(400,'Invalid JSON.');}
}
export function createCrmServer({dbPath=resolve(project,'data','demo.sqlite'),distDir=resolve(project,'dist')}={}){
 if(dbPath!==':memory:')mkdirSync(dirname(dbPath),{recursive:true});
 const db=new DatabaseSync(dbPath,{enableForeignKeyConstraints:true});
 db.exec('PRAGMA busy_timeout=5000');
 db.exec(`
  CREATE TABLE IF NOT EXISTS cases (
   id TEXT PRIMARY KEY, name TEXT NOT NULL, priority TEXT NOT NULL,
   reason TEXT NOT NULL, event TEXT NOT NULL, age TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS follow_ups(
   case_id TEXT PRIMARY KEY REFERENCES cases(id),
   channel TEXT NOT NULL CHECK(channel IN ('Email','Phone','Audio','Other')),
   note TEXT NOT NULL CHECK(length(trim(note)) BETWEEN 1 AND 1000),
   created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS case_outcomes (
   case_id TEXT NOT NULL REFERENCES cases(id),
   outcome TEXT NOT NULL CHECK(outcome IN ('reply','return','purchase','close')),
   happened_at TEXT NOT NULL,
   PRIMARY KEY(case_id,outcome)
  );

 
  CREATE TABLE IF NOT EXISTS crm_rule_settings(
   rule_id TEXT PRIMARY KEY, wait INTEGER NOT NULL CHECK(wait>=1), priority TEXT NOT NULL CHECK(priority IN ('High','Medium','Low')),
   closing TEXT NOT NULL CHECK(closing IN ('Purchase completed','New order placed','Closed manually')),
   enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
  );
  CREATE TABLE IF NOT EXISTS crm_case_policy(
   case_id TEXT PRIMARY KEY REFERENCES cases(id), close_mode TEXT NOT NULL CHECK(close_mode IN ('purchase','manual'))
  );
  CREATE TABLE IF NOT EXISTS crm_outreach_observation(
   case_id TEXT NOT NULL, outcome TEXT NOT NULL CHECK(outcome IN ('return','purchase')),
   after_follow_up INTEGER NOT NULL CHECK(after_follow_up IN (0,1)),
   PRIMARY KEY(case_id,outcome),
   FOREIGN KEY(case_id,outcome) REFERENCES case_outcomes(case_id,outcome)
  );
  CREATE TABLE IF NOT EXISTS crm_event_payloads(
   event_id TEXT PRIMARY KEY, customer_id TEXT NOT NULL, rule_id TEXT NOT NULL, category TEXT
  );
  CREATE TABLE IF NOT EXISTS crm_category_rules(category TEXT PRIMARY KEY, days INTEGER CHECK(days BETWEEN 1 AND 3650));
  CREATE TABLE IF NOT EXISTS crm_case_identity(
   case_id TEXT PRIMARY KEY REFERENCES cases(id), customer_id TEXT NOT NULL, rule_id TEXT NOT NULL, next_action TEXT NOT NULL,
   is_open INTEGER NOT NULL CHECK(is_open IN (0,1))
  );
  CREATE UNIQUE INDEX IF NOT EXISTS crm_one_open_case ON crm_case_identity(customer_id,rule_id) WHERE is_open=1;
  CREATE TABLE IF NOT EXISTS crm_incoming_events(event_id TEXT PRIMARY KEY, case_id TEXT REFERENCES cases(id), disposition TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS crm_contact_permissions(
   customer_id TEXT NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('support','marketing')),
   channel TEXT NOT NULL CHECK(channel IN ('Email','Phone')), granted INTEGER NOT NULL CHECK(granted IN (0,1)),
   PRIMARY KEY(customer_id,purpose,channel)
  );
 `);
 const seed=db.prepare('INSERT OR IGNORE INTO cases(id,name,priority,reason,event,age) VALUES(?,?,?,?,?,?)');
 for(const c of leads)seed.run(c.id,c.name,c.priority,c.reason,c.event,c.age);
 const cases=db.prepare('SELECT id,name,priority,reason,event,age FROM cases ORDER BY rowid');
 const followUps=db.prepare('SELECT case_id AS id,channel,note,created_at AS createdAt FROM follow_ups ORDER BY created_at,case_id');
 const lookupFollowUp=db.prepare('SELECT 1 FROM follow_ups WHERE case_id=?');
 const caseOutcomes=db.prepare('SELECT outcome,happened_at FROM case_outcomes WHERE case_id=?');
 const logOutcome=db.prepare('INSERT INTO case_outcomes(case_id,outcome,happened_at) VALUES(?,?,?)');
 const eventsFor=id=>Object.fromEntries(caseOutcomes.all(id).map(({outcome,happened_at})=>[outcome,happened_at]));
 const markObservation=db.prepare('INSERT INTO crm_outreach_observation VALUES(?,?,?)');
 const observationRows=db.prepare('SELECT outcome,after_follow_up FROM crm_outreach_observation WHERE case_id=?');
 const observationsFor=id=>Object.fromEntries(observationRows.all(id).map(x=>[x.outcome,!!x.after_follow_up]));
 const known=db.prepare('SELECT 1 FROM cases WHERE id=?');
 const insert=db.prepare('INSERT INTO follow_ups(case_id,channel,note,created_at) VALUES(?,?,?,?) ON CONFLICT(case_id) DO NOTHING');

 const transaction=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const getSchedule=()=>Object.fromEntries(db.prepare('SELECT category,days FROM crm_category_rules ORDER BY category').all().map(row=>[row.category,row.days]));
 const initCategory=db.prepare('INSERT OR IGNORE INTO crm_category_rules(category,days) VALUES(?,?)');
 const saveCategory=db.prepare('UPDATE crm_category_rules SET days=? WHERE category=?');
 const initRule=db.prepare('INSERT OR IGNORE INTO crm_rule_settings VALUES(?,?,?,?,?)');
 const ruleSettings=db.prepare('SELECT * FROM crm_rule_settings');
 const getRules=()=>{const overrides=new Map(ruleSettings.all().map(r=>[r.rule_id,r]));return defaultRules.map(rule=>{const r=overrides.get(rule.id);return r?{...rule,wait:r.wait,priority:r.priority,close:r.closing,enabled:!!r.enabled}:{...rule,enabled:true};});};
 const saveRule=db.prepare('UPDATE crm_rule_settings SET wait=?,priority=?,closing=?,enabled=? WHERE rule_id=?');
 const getPolicy=db.prepare('SELECT close_mode FROM crm_case_policy WHERE case_id=?');
 const addPolicy=db.prepare('INSERT OR IGNORE INTO crm_case_policy VALUES(?,?)');
 const policyFor=id=>getPolicy.get(id)?.close_mode??'purchase';
 const identifyNew=db.prepare('INSERT INTO crm_case_identity VALUES(?,?,?,?,?)');
 const storedPayload=db.prepare('SELECT customer_id,rule_id,category FROM crm_event_payloads WHERE event_id=?');
 const rememberPayload=db.prepare('INSERT INTO crm_event_payloads VALUES(?,?,?,?)');
 const identity=db.prepare('SELECT customer_id,rule_id,next_action FROM crm_case_identity WHERE case_id=?');
 const openCase=db.prepare('SELECT case_id FROM crm_case_identity WHERE customer_id=? AND rule_id=? AND is_open=1');
 const identify=db.prepare('INSERT OR IGNORE INTO crm_case_identity VALUES(?,?,?,?,?)');
 const closeIdentity=db.prepare('UPDATE crm_case_identity SET is_open=0 WHERE case_id=?');
 const initPermission=db.prepare('INSERT OR IGNORE INTO crm_contact_permissions VALUES(?,?,?,?)');
 const setPermission=db.prepare('INSERT INTO crm_contact_permissions VALUES(?,?,?,?) ON CONFLICT(customer_id,purpose,channel) DO UPDATE SET granted=excluded.granted');
 const allowedQuery=db.prepare('SELECT channel FROM crm_contact_permissions WHERE customer_id=? AND purpose=? AND granted=1 ORDER BY channel');
 const allowedFor=(customer,rule)=>allowedQuery.all(customer,purposeFor(rule)).map(r=>r.channel);
 const fixtureCustomer=id=>leads.find(c=>c.id===id);
 transaction(()=>{
  for(const rule of defaultRules)initRule.run(rule.id,rule.wait,rule.priority,rule.close,1);
  for(const c of cases.all())addPolicy.run(c.id,'purchase');
  for(const [category,days] of Object.entries(categoryDefaults))initCategory.run(category,days);
  for(const c of leads){
   const rule=ruleIdFor(c.event),decision=evaluateSample(c,defaultRules);
   if(!identity.get(c.id))identify.run(c.id,c.id,rule,decision.nextAction,caseState(eventsFor(c.id)).closed?0:1);
   // Explicit synthetic permissions for deterministic demo records, not inferred from identity or contact details.
   for(const channel of ['Email','Phone'])initPermission.run(c.id,purposeFor(rule),channel,1);
  }
 });
 const incoming=db.prepare('SELECT case_id AS caseId,disposition FROM crm_incoming_events WHERE event_id=?');
 const rememberEvent=db.prepare('INSERT INTO crm_incoming_events VALUES(?,?,?)');
 const addCase=db.prepare('INSERT INTO cases VALUES(?,?,?,?,?,?)');
 const snapshot=()=>{
  const schedule=getSchedule();
  const activeCases=cases.all().map(c=>{
   const info=identity.get(c.id), events=eventsFor(c.id), customerId=info?.customer_id??c.id;
   const rule=info?.rule_id??ruleIdFor(c.event), permittedChannels=allowedFor(customerId,rule);
   const current=fixtureCustomer(c.id)?evaluateSample(c,defaultRules,schedule):null;
   const caseEligible=(!fixtureCustomer(c.id)||!!current)&&permittedChannels.length>0;
   return {...c,...current,nextAction:info?.next_action??current?.nextAction,events,customerId,
    contactPurpose:purposeFor(rule),permittedChannels,caseEligible,closeMode:policyFor(c.id),afterFollowUp:observationsFor(c.id)};
  });
  return {cases:activeCases,followUps:followUps.all().map(row=>({...row,status:caseState(eventsFor(row.id),row,policyFor(row.id)).status})),schedule,rules:getRules()};
 };
 const workspace=snapshot;
 const root=resolve(distDir);
 const server=createServer(async(req,res)=>{
  try{
   const hostname=req.headers.host??'';
   if(!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(hostname))throw fail(403,'This demo is local only.');
   const url=new URL(req.url??'/', 'http://127.0.0.1');
   if(url.pathname==='/api/health'&&req.method==='GET')return json(res,200,{status:'ok',mode:'local-demo'});
   if(url.pathname==='/api/workspace'&&req.method==='GET')return json(res,200,workspace());
   if(url.pathname==='/api/rules'&&req.method==='GET')return json(res,200,{rules:getRules()});

   if(['/api/rules','/api/category-rules','/api/contact-permissions','/api/demo-events'].includes(url.pathname)&&req.method==='POST'){
    if(req.headers.origin&&req.headers.origin!=='http://'+hostname)throw fail(403,'Use the local workspace.');
    const d=await body(req);
    if(!d||typeof d!=='object'||Array.isArray(d))throw fail(422,'Provide a JSON object.');
    if(url.pathname==='/api/rules'){
     const rule=getRules().find(item=>item.id===d.id);
     if(!rule)throw fail(404,'Unknown follow-up rule.');
     const result=validateLiveRule(rule,d);
     if(result.error)throw fail(422,result.error);
     const next=result.value;
     saveRule.run(next.wait,next.priority,next.close,next.enabled?1:0,next.id);
     return json(res,200,{rules:getRules()});
    }
    if(url.pathname==='/api/category-rules'){
     if(typeof d?.category!=='string'||!Object.hasOwn(categoryDefaults,d.category)||(d.days!==null&&(!Number.isInteger(d.days)||d.days<1||d.days>3650)))throw fail(422,'Choose a category and 1 to 3650 days, or disable it.');
     saveCategory.run(d.days,d.category);return json(res,200,snapshot());
    }
    const customer=fixtureCustomer(d?.customerId);
    if(!customer)throw fail(404,'Choose a known sample customer.');
    if(url.pathname==='/api/contact-permissions'){
     if(!['support','marketing'].includes(d.purpose)||!['Email','Phone'].includes(d.channel)||typeof d.granted!=='boolean')throw fail(422,'Choose purpose, channel and permission.');
     setPermission.run(customer.id,d.purpose,d.channel,d.granted?1:0);return json(res,200,snapshot());
    }
    const rule=ruleIdFor(d.event);
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(typeof d.eventId==='string'?d.eventId:'')||!rule||typeof d.elapsedHours!=='number'||!Number.isFinite(d.elapsedHours)||d.elapsedHours<0||d.elapsedHours>87600)throw fail(422,'Provide a valid event ID, event type and elapsed hours.');
    if(rule==='reorder'&&(typeof d.category!=='string'||!Object.hasOwn(categoryDefaults,d.category)))throw fail(422,'Choose a valid product category for a reorder event.');
    const result=transaction(()=>{
     const category=rule==='reorder'?d.category:null;
     const fingerprint=storedPayload.get(d.eventId);
     if(fingerprint&&(fingerprint.customer_id!==customer.id||fingerprint.rule_id!==rule||fingerprint.category!==category))
      throw fail(409,'This event ID already identifies a different event.');
     const previous=incoming.get(d.eventId);
     if(previous){
      const prior=previous.caseId?identity.get(previous.caseId):null;
      if(prior&&(prior.customer_id!==customer.id||prior.rule_id!==rule))throw fail(409,'This event ID already identifies a different event.');
      return {...previous,replay:true};
     }
     if(!fingerprint)rememberPayload.run(d.eventId,customer.id,rule,category);
     const permitted=allowedFor(customer.id,rule);
     const rules=getRules(), applied=rules.find(x=>x.id===rule);
     const decision=evaluateCandidate({known:true,canContact:permitted.length>0,event:d.event,elapsedMs:d.elapsedHours*3600000,category},rules,getSchedule());
     const current=openCase.get(customer.id,rule);
     if(!decision)return {disposition:permitted.length?'not_due_or_disabled':'no_permission',caseId:null};
     if(current){rememberEvent.run(d.eventId,current.case_id,'existing');return {caseId:current.case_id,disposition:'existing'};}
     const id='case-'+randomUUID();
     addCase.run(id,customer.name,decision.priority,decision.reason,d.event,Math.floor(d.elapsedHours)+' hours ago');
     identifyNew.run(id,customer.id,rule,decision.nextAction,1);
     addPolicy.run(id,applied.close==='Closed manually'?'manual':'purchase');
     rememberEvent.run(d.eventId,id,'created');
     return {caseId:id,disposition:'created'};
    });
    return json(res,result.disposition==='created'&&!result.replay?201:200,{...snapshot(),...result});
   }
   if(url.pathname==='/api/follow-ups'&&req.method==='POST'){
    if(req.headers.origin&&req.headers.origin!=='http://'+hostname)throw fail(403,'Use the local workspace.');
    const data=await body(req);
    const id=typeof data?.id==='string'?data.id:'', channel=data?.channel, note=typeof data?.note==='string'?data.note.trim():'';
    if(!id||!channels.has(channel)||!note||note.length>1000)throw fail(422,'Choose a channel and enter a note of 1 to 1000 characters.');
    if(!known.get(id))throw fail(404,'That sample case does not exist.');
    const result=transaction(()=>{
     if(lookupFollowUp.get(id))return {changes:0};
     const state=caseState(eventsFor(id),undefined,policyFor(id));
     if(state.closed||state.purchased)throw fail(422,'This case is closed or already purchased.');
     const entry=snapshot().cases.find(c=>c.id===id);
     if(!entry?.caseEligible||!entry.permittedChannels.includes(channel))throw fail(403,'No current permission for this channel and purpose, or the case is not due.');
     return insert.run(id,channel,note,new Date().toISOString());
    });
    return json(res,result.changes===1?201:409,workspace());
   }
   if(url.pathname==='/api/outcomes'&&req.method==='POST'){
    if(req.headers.origin&&req.headers.origin!=='http://'+hostname)throw fail(403,'Use the local workspace.');
    const data=await body(req);
    const id=typeof data?.id==='string'?data.id:'', outcome=data?.outcome;
    if(!known.get(id))throw fail(404,'That sample case does not exist.');
    if(typeof outcome!=='string')throw fail(422,'Choose a valid outcome.');
    transaction(()=>{
     const events=eventsFor(id),mode=policyFor(id);
     const problem=canRecordOutcome(outcome,events,lookupFollowUp.get(id),mode);
     if(problem)throw fail(Object.hasOwn(events,outcome)?409:422,problem);
     logOutcome.run(id,outcome,new Date().toISOString());
     if(outcome==='return'||outcome==='purchase')markObservation.run(id,outcome,lookupFollowUp.get(id)?1:0);
     if(outcome==='close'||(outcome==='purchase'&&mode!=='manual'))closeIdentity.run(id);
    });
    return json(res,201,workspace());
   }
   if(['/api/rules','/api/health','/api/workspace','/api/category-rules','/api/contact-permissions','/api/demo-events','/api/follow-ups','/api/outcomes'].includes(url.pathname))throw fail(405,'Method not allowed.');
   if(url.pathname.startsWith('/api/'))throw fail(404,'Unknown API route.');
   if(req.method!=='GET'&&req.method!=='HEAD')throw fail(405,'Method not allowed.');
   const path=url.pathname==='/'?'/index.html':url.pathname;
   if(path!=='/index.html'&&path!=='/favicon.ico'&&!/^\/assets\/[a-zA-Z0-9_.-]+$/.test(path))throw fail(404,'Page not found.');
   const file=resolve(root,'.'+path);
   const type=mime[extname(file)];
   if(path==='/favicon.ico'&&!existsSync(file)){res.writeHead(204);return res.end();}
   if(!type||!file.startsWith(root+sep)||!existsSync(file)||!statSync(file).isFile())throw fail(404,'File not found.');
   res.writeHead(200,{'Content-Type':type,'Cache-Control':path==='/index.html'?'no-store':'public, max-age=3600','X-Content-Type-Options':'nosniff', 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"});
   if(req.method==='HEAD')return res.end();
   if(path==='/index.html')return res.end(readFileSync(file,'utf8').replace('</head>','<meta name="smart-crm-storage" content="api"></head>'));
   createReadStream(file).on('error',()=>res.destroy()).pipe(res);
  }catch(error){
   if(!res.headersSent)json(res,error.status||500,{error:error.status?error.message:'The local server could not process this request.'});
   else res.destroy();
  }
 });
 server.on('close',()=>db.close());
 return server;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const port=Number(process.env.PORT??4174);
 createCrmServer().listen(port,'127.0.0.1',()=>console.log('Smart CRM full-stack demo: http://127.0.0.1:'+port));
}
