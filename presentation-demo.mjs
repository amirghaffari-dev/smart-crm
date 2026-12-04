import {createConnection} from 'node:net';
import {DatabaseSync,backup} from 'node:sqlite';
import {existsSync,mkdirSync,lstatSync,realpathSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createCrmServer} from './server.mjs';

const home=dirname(fileURLToPath(import.meta.url));
export const demoFile=resolve(home,'data','presentation','daybreak-demo.sqlite');
const namespace='daybreak-coffee-presentation-v1';
const scopedPath=()=>{
 const parent=dirname(demoFile);
 mkdirSync(parent,{recursive:true});
 if(realpathSync(parent)!==parent||lstatSync(parent).isSymbolicLink()||(existsSync(demoFile)&&lstatSync(demoFile).isSymbolicLink()))throw Error('Refusing to use a redirected presentation database.');
 return demoFile;
};
const fixtureCases=[
 ['demo-leila','Leila Darvishi','High','Checkout unfinished for 48 hours','Checkout started','2 days ago','checkout','Check for checkout problems, then ask what blocked payment.'],
 ['demo-kian','Kian Mehrabi','Medium','Cart left open for 72 hours','Added to cart','3 days ago','cart','Review the cart, then check whether the customer needs help.'],
 ['demo-raha','Raha Ansari','High','Checkout unfinished for 48 hours','Checkout started','4 days ago','checkout','Check for checkout problems, then ask what blocked payment.'],
 ['demo-omid','Omid Kaveh','Medium','Cart left open for 72 hours','Added to cart','5 days ago','cart','Review the cart, then check whether the customer needs help.']
];
export async function preparePresentation({reset=false}={}){
 const path=scopedPath(), existed=existsSync(path);
 // Never write to an existing file unless it bears this dedicated demo marker.
 if(existed){
  const old=new DatabaseSync(path,{readOnly:true});
  try{
   const marker=old.prepare('SELECT namespace FROM presentation_meta').get();
   if(marker?.namespace!==namespace)throw Error('Refusing to reset an unmarked database.');
  }finally{old.close();}
  if(!reset)return {path,backupPath:null};
 }
 let backupPath=null;
 if(existed){
  backupPath=resolve(dirname(path),'daybreak-backup-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+process.pid+'.sqlite');
  const old=new DatabaseSync(path,{readOnly:true});
  try{await backup(old,backupPath);}finally{old.close();}
 }
 // Initialize the usual CRM schema via its actual server, on a random loopback port.
 const bootstrap=createCrmServer({dbPath:path});
 await new Promise((ok,fail)=>{bootstrap.once('error',fail);bootstrap.listen(0,'127.0.0.1',ok);});
 await new Promise((ok,fail)=>bootstrap.close(e=>e?fail(e):ok()));
 const db=new DatabaseSync(path,{enableForeignKeyConstraints:true});
 const at=(daysAgo,hour=11)=>{const d=new Date();d.setUTCHours(hour,0,0,0);d.setUTCDate(d.getUTCDate()-daysAgo);return d.toISOString();};
 try{
  db.exec("PRAGMA busy_timeout=5000; BEGIN IMMEDIATE");
  db.exec("CREATE TABLE IF NOT EXISTS presentation_meta(namespace TEXT PRIMARY KEY, seeded_at TEXT NOT NULL)");
  if(existed){
   db.exec('DELETE FROM crm_outreach_observation; DELETE FROM case_outcomes; DELETE FROM follow_ups; DELETE FROM crm_incoming_events; DELETE FROM crm_event_payloads; DELETE FROM crm_case_policy; DELETE FROM crm_case_identity; DELETE FROM crm_contact_permissions; DELETE FROM cases;');
   db.exec("UPDATE crm_rule_settings SET wait=CASE rule_id WHEN 'checkout' THEN 48 WHEN 'cart' THEN 72 ELSE 14 END, priority=CASE rule_id WHEN 'checkout' THEN 'High' ELSE 'Medium' END, closing=CASE rule_id WHEN 'reorder' THEN 'New order placed' ELSE 'Purchase completed' END, enabled=1; UPDATE crm_category_rules SET days=CASE category WHEN 'Coffee' THEN 14 ELSE NULL END;");
  }
  const initial=[
   ['sara','Sara Ahmadi','High','Checkout unfinished for 48 hours','Checkout started','2 days ago','checkout','Check for checkout problems, then ask what blocked payment.'],
   ['arman','Arman Karimi','Medium','Cart left open for 72 hours','Added to cart','3 days ago','cart','Review the cart, then check whether the customer needs help.'],
   ['nima','Nima Rezaei','Medium','14 days since delivery','Order delivered','14 days ago','reorder','Review the last order before suggesting a reorder.']
  ];
  const add=db.prepare('INSERT OR IGNORE INTO cases VALUES(?,?,?,?,?,?)');
  const identity=db.prepare('INSERT OR IGNORE INTO crm_case_identity VALUES(?,?,?,?,1)');
  const policy=db.prepare("INSERT OR IGNORE INTO crm_case_policy VALUES(?,'purchase')");
  const permission=db.prepare('INSERT OR IGNORE INTO crm_contact_permissions VALUES(?,?,?,1)');
  for(const [id,name,priority,reason,event,age,rule,action] of [...initial,...fixtureCases]){
   add.run(id,name,priority,reason,event,age);identity.run(id,id,rule,action);policy.run(id);
   for(const channel of ['Email','Phone'])permission.run(id,rule==='reorder'?'marketing':'support',channel);
  }
  const log=db.prepare('INSERT INTO follow_ups VALUES(?,?,?,?)');
  log.run('demo-leila','Email','Demo: offered help finishing checkout.',at(1));
  log.run('demo-kian','Phone','Demo: clarified product availability.',at(2));
  log.run('demo-raha','Email','Demo: confirmed delivery details.',at(3));
  const outcome=db.prepare('INSERT INTO case_outcomes VALUES(?,?,?)');
  const observation=db.prepare('INSERT INTO crm_outreach_observation VALUES(?,?,1)');
  outcome.run('demo-kian','return',at(1));observation.run('demo-kian','return');
  outcome.run('demo-raha','reply',at(2));outcome.run('demo-raha','return',at(2,12));observation.run('demo-raha','return');
  outcome.run('demo-raha','purchase',at(1,13));observation.run('demo-raha','purchase');
  outcome.run('demo-omid','close',at(1,14));
  db.exec("UPDATE crm_case_identity SET is_open=0 WHERE case_id IN ('demo-raha','demo-omid')");
  db.prepare('INSERT OR REPLACE INTO presentation_meta VALUES(?,?)').run(namespace,new Date().toISOString());
  db.exec('COMMIT');
 }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}finally{db.close();}
 return {path,backupPath};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const reset=process.argv.includes('--reset');
 if(reset&&!process.argv.includes('--confirm=daybreak'))throw Error('Pass --confirm=daybreak to reset only the isolated Daybreak demo.');
 if(reset){
  const running=await new Promise(resolve=>{const socket=createConnection({host:'127.0.0.1',port:4175});socket.once('connect',()=>{socket.destroy();resolve(true);});socket.once('error',()=>resolve(false));});
  if(running)throw Error('Stop the presentation server on 4175 before reset.');
 }
 const {path,backupPath}=await preparePresentation({reset});
 if(reset){console.log('Presentation reset. Backup: '+(backupPath??'first initialization'));}
 else{createCrmServer({dbPath:path}).listen(4175,'127.0.0.1',()=>console.log('Daybreak presentation: http://127.0.0.1:4175/'));}
}
