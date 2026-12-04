import {createConnection} from 'node:net';
import {createCrmServer} from './server.mjs';
import {preparePresentation} from './presentation-demo.mjs';
const port=4178, host='127.0.0.1';
const reset=process.argv.includes('--reset');
const busy=await new Promise(ok=>{const c=createConnection({host,port});c.once('connect',()=>{c.destroy();ok(true)});c.once('error',()=>ok(false));});
if(busy)throw Error('Close the frozen demo on port 4178 first. No data changed.');
if(reset&&!process.argv.includes('--confirm=daybreak'))throw Error('Explicit confirmation is required.');
const {path,backupPath}=await preparePresentation({reset});
if(reset){console.log('Synthetic demo reset. Backup: '+(backupPath??'initial setup'));}
else {createCrmServer({dbPath:path}).listen(port,host,()=>console.log('Daybreak Demo 1.0.2: http://127.0.0.1:4178/ (Ctrl+C to stop)'));}
