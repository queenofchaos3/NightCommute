import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
const windows = process.platform === 'win32';
const python = windows ? '.venv/Scripts/python.exe' : '.venv/bin/python';
function run(program,args) {
  const result = spawnSync(program,args,{stdio:'inherit'});
  if (result.status !== 0) throw result.error || new Error(program+' failed');
}
if (process.argv[2] !== 'train') {
  if (!existsSync('.env')) writeFileSync('.env',readFileSync('.env.example','utf8')+'\nJWT_SECRET='+randomBytes(48).toString('hex')+'\n',{flag:'wx'});
  if (!existsSync(python)) run(windows?'py':'python3',['-m','venv','.venv']);
  run(python,['-m','pip','install','-r','ml-service/requirements.txt']);
  run(python,['scripts/icons.py']);
}
run(python,['ml-service/train.py']);
