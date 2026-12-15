import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
const python = process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python';
const services = [
  [process.execPath,['backend/server.js']],
  [process.execPath,['node_modules/vite/bin/vite.js']]
];
if (existsSync(python)) services.push([python,['-m','uvicorn','app:app','--app-dir','ml-service','--host','127.0.0.1','--port','8000']]);
else console.warn('ML environment missing. Rule-based monitoring remains available.');
const children=services.map(([command,args])=>spawn(command,args,{stdio:'inherit'}));
let closing=false;
function close(code) {
  if (closing) return;
  closing=true;
  for(const child of children) child.kill();
  process.exitCode=code;
}
children.forEach((child,index)=>{
  child.on('error',error=>{ console.error(error.message); if(index<2) close(1); });
  child.on('exit',code=>{ if(index<2) close(code??1); });
});
process.on('SIGINT',()=>close(0));
process.on('SIGTERM',()=>close(0));
